import { createHash } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'

type Identity = { userId: string; userRole: 'teacher' | 'admin'; tokenId: number }

/** Service-role-only lookup. No role fallback; a token grants no access to a
 * tenant without a current active staff membership in that exact tenant. */
export async function resolveMcpCliIdentity(
  admin: SupabaseClient,
  token: string,
  tenantId: string | null,
): Promise<Identity | null> {
  if (!tenantId || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(tenantId) ||
      !/^[0-9a-f]{64}$/.test(token)) return null
  const hash = createHash('sha256').update(token).digest('hex')
  const { data: row, error } = await admin.from('mcp_api_tokens')
    .select('id,user_id,expires_at')
    .eq('token_hash', hash)
    .eq('is_active', true)
    .maybeSingle()
  if (error || !row || (row.expires_at && !(Date.parse(row.expires_at) > Date.now()))) return null
  const { data: membership, error: membershipError } = await admin.from('tenant_users')
    .select('role')
    .eq('tenant_id', tenantId)
    .eq('user_id', row.user_id)
    .eq('status', 'active')
    .maybeSingle()
  if (membershipError || !membership || (membership.role !== 'admin' && membership.role !== 'teacher')) return null
  return { userId: row.user_id, userRole: membership.role, tokenId: row.id }
}
