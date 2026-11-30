import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  memberRole: 'admin' as string | null,
  verified: true,
  issue: vi.fn(async (_args: unknown) => ({ ok: true, emailSent: false, joinUrl: 'https://example.test/es/join-school?invite=test' })),
}))
vi.mock('@/lib/themes/hts-preview', () => ({ isHtsPrivatePreview: () => true }))
vi.mock('@/lib/supabase/get-user-role', () => ({
  getActiveMemberRole: async () => state.memberRole,
  getUserRole: async () => 'admin',
}))
vi.mock('@/lib/auth/require-verified-email', () => ({
  isEmailVerified: async () => state.verified, EMAIL_NOT_VERIFIED_ERROR: 'verify-email',
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }))
vi.mock('@/lib/supabase/tenant', () => ({
  getCurrentTenantId: async () => 't1', getCurrentUserId: async () => 'u1',
}))
vi.mock('@/lib/tenant/invitations', () => ({ issueInvitation: state.issue, buildJoinUrl: async () => 'https://example.test' }))
vi.mock('@/lib/analytics/server', () => ({ track: async () => undefined }))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }))

import { createInvitation } from '@/app/actions/admin/invitations'

const invite = { email: 'student@example.test', role: 'student' as const, sendEmailInvite: false }

beforeEach(() => {
  vi.clearAllMocks()
  state.memberRole = 'admin'
  state.verified = true
})

describe('HTS private invitation authorization', () => {
  it.each([null, 'student', 'teacher'])('rejects membership %s despite an admin claim', async (role) => {
    state.memberRole = role
    expect((await createInvitation(invite)).success).toBe(false)
    expect(state.issue).not.toHaveBeenCalled()
  })
  it('rejects forged admin role at runtime', async () => {
    expect((await createInvitation({ ...invite, role: 'admin' as 'teacher' })).success).toBe(false)
    expect(state.issue).not.toHaveBeenCalled()
  })
  it('rejects invalid email and unverified admin', async () => {
    expect((await createInvitation({ ...invite, email: 'invalid' })).success).toBe(false)
    state.verified = false
    expect((await createInvitation(invite)).success).toBe(false)
    expect(state.issue).not.toHaveBeenCalled()
  })
  it('allows an active verified admin to invite a teacher with normalized email', async () => {
    const result = await createInvitation({ ...invite, email: ' Teacher@EXAMPLE.test ', role: 'teacher' })
    expect(result.success).toBe(true)
    expect(state.issue).toHaveBeenCalledWith(expect.objectContaining({ email: 'teacher@example.test', role: 'teacher', tenantId: 't1', invitedBy: 'u1' }))
  })
})
