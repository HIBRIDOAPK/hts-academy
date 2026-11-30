import type { SupabaseClient } from '@supabase/supabase-js'
import { sendEmail } from '@/lib/email/send'
import { invitationTemplate } from '@/lib/email/templates/invitation'
import { getSchoolBrand } from '@/lib/themes/school-brand'
import { getTenantSiteUrl } from '@/lib/platform/tenant-site-url'
import { isHtsPrivatePreview } from '@/lib/themes/hts-preview'
import { generateInviteToken, withInviteToken } from '@/lib/tenant/invitation-token'

/** How long an invitation link stays valid (`tenant_invitations.expires_at`). */
export const INVITATION_TTL_DAYS = 14

export type InvitationRole = 'student' | 'teacher' | 'admin'

export interface IssueInvitationResult {
  ok: boolean
  error?: string
  /**
   * Whether an email actually left the server. `false` when the caller did not
   * ask for one, when Mailgun is not configured (`sendEmail()` returns false),
   * or when the send threw. The invitation row exists either way.
   */
  emailSent: boolean
  /**
   * This invitation's join link (`/join-school?invite=<token>`). The token is
   * the invitation's secret and the only way to consume it, so the link is
   * what the UI must hand over, not the bare join page.
   */
  joinUrl: string
}

/**
 * `https://<slug>.<platform domain>/join-school` in production, or the school's
 * own domain when it has one; scheme and port from the current request
 * otherwise (#673).
 */
export async function buildJoinUrl(slug?: string | null, domain?: string | null): Promise<string> {
  if (isHtsPrivatePreview()) {
    // HTS runs on a single configured origin, not <tenant>.<platform>.
    // Never construct a secret-bearing invitation from a request Host header.
    const configured = process.env.NEXT_PUBLIC_APP_URL
    if (!configured) throw new Error('HTS Academy: application URL is not configured.')
    const url = new URL(configured)
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
    if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
        url.username || url.password || url.search || url.hash) {
      throw new Error('HTS Academy: invalid application URL.')
    }
    return new URL('/es/join-school', url.origin).toString()
  }
  return `${await getTenantSiteUrl(slug || 'app', domain)}/join-school`
}

/**
 * Insert a pending invitation and optionally email it. Every invitation carries
 * a fresh secret token and a 14-day expiry; `joinSchool` consumes it only when
 * the token AND the account email match (email alone is never enough, because
 * sign-up does not verify the address). Re-inviting an address that already has
 * a pending invitation ROTATES it (new token, new expiry, possibly a new role,
 * the old link dies) instead of refusing, which is also how an expired or
 * pre-token invitation gets resent. Authorisation is the
 * caller's: `createInvitation` (school admin) and `createSchoolOnBehalf`
 * (super admin) each verify who is asking before they get here.
 */
export async function issueInvitation({
  admin,
  tenantId,
  email,
  role,
  invitedBy,
  sendEmailInvite,
  inviterName,
}: {
  admin: SupabaseClient
  tenantId: string
  email: string
  role: InvitationRole
  invitedBy: string
  sendEmailInvite: boolean
  inviterName?: string
}): Promise<IssueInvitationResult> {
  const normalizedEmail = email.trim().toLowerCase()
  const { data: tenant } = await admin.from('tenants').select('name, slug, domain').eq('id', tenantId).single()

  const token = generateInviteToken()
  const expiresAt = new Date(Date.now() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const joinUrl = withInviteToken(await buildJoinUrl(tenant?.slug, tenant?.domain), token)

  const { data: existingInvite } = await admin
    .from('tenant_invitations')
    .select('id')
    .eq('tenant_id', tenantId)
    .eq('email', normalizedEmail)
    .eq('status', 'pending')
    .maybeSingle()

  // The partial unique index (tenant_id, email) WHERE pending still guards a
  // concurrent insert.
  const { error: writeError } = existingInvite
    ? await admin
        .from('tenant_invitations')
        .update({ role, token, expires_at: expiresAt, invited_by: invitedBy })
        .eq('id', existingInvite.id)
        .eq('tenant_id', tenantId)
        .eq('status', 'pending')
    : await admin.from('tenant_invitations').insert({
        tenant_id: tenantId,
        email: normalizedEmail,
        role,
        invited_by: invitedBy,
        token,
        expires_at: expiresAt,
      })

  if (writeError) {
    console.error('Failed to create invitation:', writeError)
    return { ok: false, error: 'Failed to create invitation', emailSent: false, joinUrl: '' }
  }

  // The invitation row exists either way; what the caller learns is whether
  // the email really went out, never a guess.
  let emailSent = false
  if (sendEmailInvite) {
    try {
      const [inviterProfile, brand] = await Promise.all([
        inviterName
          ? Promise.resolve(null)
          : admin.from('profiles').select('full_name').eq('id', invitedBy).single(),
        getSchoolBrand(tenantId),
      ])

      const template = invitationTemplate({
        schoolName: brand.name || tenant?.name || 'the school',
        inviterName: inviterName || inviterProfile?.data?.full_name || 'An administrator',
        role,
        joinUrl,
        brand,
      })

      emailSent = await sendEmail({ to: email, ...template })
    } catch (emailErr) {
      console.error('Failed to send invitation email:', emailErr)
      // Invitation was created, email just failed — don't report an error
    }
  }

  return { ok: true, emailSent, joinUrl }
}
