'use server'

import { revalidatePath } from 'next/cache'
import { verifyAdminAccess, createAdminClient, type ActionResult } from '@/lib/supabase/admin'
import { getCurrentTenantId, getCurrentUserId } from '@/lib/supabase/tenant'
import { isSuperAdmin } from '@/lib/supabase/get-user-role'
import { reconcileAccessCutoffSafely } from '@/lib/billing/access-cutoff'
import { normalizeBanReason } from '@/lib/tenant/ban'
import { notifyMember } from '@/lib/notifications/member-notice'
import { isHtsPrivatePreview } from '@/lib/themes/hts-preview'

/**
 * Drop this school's `tenant_id` stamp from a user who just left it (removed
 * or banned). Their JWT carries this school's `tenant_id`/role claim until it
 * expires and `custom_access_token_hook` re-mints it from `app_metadata` on
 * every refresh, so without this a removed member kept the claim forever.
 * RLS on the community also checks `tenant_users` now (#896), but other
 * claim-trusting policies do not. Best-effort: the removal itself already holds
 * on every app path via `tenant_users`.
 */
async function clearTenantClaim(
  adminClient: ReturnType<typeof createAdminClient>,
  userId: string,
  tenantId: string,
  label: string
): Promise<void> {
  try {
    const { data: authUser } = await adminClient.auth.admin.getUserById(userId)
    if (authUser?.user?.app_metadata?.tenant_id === tenantId) {
      await adminClient.auth.admin.updateUserById(userId, {
        app_metadata: { tenant_id: null },
      })
    }
  } catch (claimErr) {
    console.error(`${label}: failed to clear tenant claim:`, claimErr)
  }
}

/**
 * Set the single active role for this school only.
 */
export async function updateUserRoles(
  userId: string,
  roles: ('admin' | 'teacher' | 'student')[]
): Promise<ActionResult> {
  try {
    await verifyAdminAccess()

    const tenantId = await getCurrentTenantId()
    const actorId = await getCurrentUserId()
    if (!actorId || !userId || actorId === userId) {
      throw new Error('No puedes modificar tu propio rol.')
    }
    if (!Array.isArray(roles) || roles.length !== 1 || !['admin', 'teacher', 'student'].includes(roles[0])) {
      throw new Error('Selecciona un único rol válido para esta institución.')
    }
    const adminClient = createAdminClient()
    const { data: members, error } = await adminClient
      .from('tenant_users')
      .select('user_id,role')
      .eq('tenant_id', tenantId)
      .eq('status', 'active')
      .in('user_id', [actorId, userId])
    const current = members?.find(row => row.user_id === userId)
    if (error || !current || !members?.some(row => row.user_id === actorId && row.role === 'admin')) {
      throw new Error('No se encontró la membresía activa o no tienes permiso.')
    }
    if (current.role === roles[0]) return { success: true }

    // A second active administrator (the caller) is required to demote an admin.
    // Never write global user_roles. The scoped membership has exactly one role.
    const { data: changed, error: updateError } = await adminClient
      .from('tenant_users')
      .update({ role: roles[0] })
      .eq('tenant_id', tenantId)
      .eq('user_id', userId)
      .eq('status', 'active')
      .eq('role', current.role)
      .select('role')
      .single()
    if (updateError || changed?.role !== roles[0]) {
      throw new Error('No se pudo guardar el rol. Actualiza la ficha e inténtalo de nuevo.')
    }

    // Create notification for user
    await notifyMember({
      admin: adminClient,
      tenantId,
      userId,
      actorId,
      kind: 'roleChanged',
      link: '/dashboard',
    })

    revalidatePath('/dashboard/admin/users')
    revalidatePath(`/dashboard/admin/users/${userId}`)

    return { success: true }
  } catch (error) {
    console.error('Update user roles failed:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update user roles'
    }
  }
}

/**
 * Remove a user from the current school (issue #550).
 *
 * The cutoff email tells an over-limit school to remove members, and
 * `countTenantUsage` counts `tenant_users` rows with `role = 'student'` and
 * `status = 'active'`. Removal releases a seat and reconciles the cutoff.
 *
 * The row is kept with `status = 'removed'` rather than deleted: it preserves
 * `joined_at` history, keeps the FK-owned rows (gamification profile, roles)
 * from cascading away, and lets `joinCurrentSchool` reinstate the member
 * through the same student-limit pre-check a first-time join runs.
 */
export async function removeTenantMember(userId: string): Promise<ActionResult> {
  try {
    await verifyAdminAccess()

    const tenantId = await getCurrentTenantId()

    if (!userId) {
      throw new Error('User ID is required')
    }

    const adminClient = createAdminClient()

    // Tenant-scoped by construction: an admin of school A can only ever read
    // and write the membership row that pairs the target with school A. No
    // super-admin bypass here — removal is a per-school action, and a super
    // admin acting on a school does so through that school's context.
    const { data: membership } = await adminClient
      .from('tenant_users')
      .select('role, status')
      .eq('user_id', userId)
      .eq('tenant_id', tenantId)
      .maybeSingle()

    if (!membership) {
      throw new Error('User not found or access denied')
    }

    if (membership.status !== 'active') {
      // Already removed — idempotent, and reconciling anyway is free.
      await reconcileAccessCutoffSafely(adminClient, tenantId)
      return { success: true }
    }

    // Same guard as `updateUserRoles`: a school with no admin left can neither
    // manage billing nor undo this, and the cutoff banner would have nobody to
    // warn.
    if (membership.role === 'admin') {
      const { count: adminCount } = await adminClient
        .from('tenant_users')
        .select('*', { count: 'exact', head: true })
        .eq('tenant_id', tenantId)
        .eq('role', 'admin')
        .eq('status', 'active')

      if ((adminCount ?? 0) <= 1) {
        throw new Error('Cannot remove the last admin. Promote another user to admin first.')
      }
    }

    const { error: updateError } = await adminClient
      .from('tenant_users')
      .update({ status: 'removed' })
      .eq('user_id', userId)
      .eq('tenant_id', tenantId)

    if (updateError) throw updateError

    await clearTenantClaim(adminClient, userId, tenantId, 'Remove')

    await notifyMember({
      admin: adminClient,
      tenantId,
      userId,
      actorId: await getCurrentUserId(),
      kind: 'removed',
      link: '/join-school',
    })

    // The whole point of the removal, from billing's side: usage just dropped,
    // so a cutoff scheduled against the student limit may now be liftable.
    await reconcileAccessCutoffSafely(adminClient, tenantId)

    revalidatePath('/dashboard/admin/users')
    revalidatePath(`/dashboard/admin/users/${userId}`)
    revalidatePath('/dashboard/admin/billing')

    return { success: true }
  } catch (error) {
    console.error('Remove tenant member failed:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to remove member',
    }
  }
}

/**
 * Ban a user from the current school (#892).
 *
 * A removal can be undone by the member themselves (they re-join through the
 * join link); a ban cannot — every join path refuses a `banned` row and the
 * `guard_tenant_ban` trigger backs that up at the database. The admin lifts it
 * with `liftTenantBan`, which puts the person back to "removed", not "active".
 *
 * Tenant-scoped by construction (no super-admin bypass, same as
 * `removeTenantMember`): the RPC is keyed by the current tenant id and the
 * caller was verified as an admin of it by `verifyAdminAccess()`. The RPC
 * itself refuses banning yourself or the last active admin.
 */
export async function banTenantMember(
  userId: string,
  reason?: string
): Promise<ActionResult> {
  try {
    await verifyAdminAccess()

    const tenantId = await getCurrentTenantId()
    const actorId = await getCurrentUserId()

    if (!userId) throw new Error('User ID is required')
    if (!actorId) throw new Error('Not authenticated')

    const adminClient = createAdminClient()

    const { error } = await adminClient.rpc('ban_tenant_member', {
      _tenant_id: tenantId,
      _user_id: userId,
      _actor_id: actorId,
      _reason: normalizeBanReason(reason) ?? undefined,
    })

    if (error) {
      const message = error.message ?? ''
      if (message.includes('cannot_ban_self')) throw new Error('You cannot ban yourself.')
      if (message.includes('last_admin')) {
        throw new Error('Cannot ban the last admin. Promote another user to admin first.')
      }
      if (message.includes('member_not_found')) throw new Error('User not found or access denied')
      throw error
    }

    await clearTenantClaim(adminClient, userId, tenantId, 'Ban')

    await notifyMember({
      admin: adminClient,
      tenantId,
      userId,
      actorId,
      kind: 'banned',
      link: '/join-school',
    })

    // Usage dropped exactly as for a removal — see `removeTenantMember`.
    await reconcileAccessCutoffSafely(adminClient, tenantId)

    revalidatePath('/dashboard/admin/users')
    revalidatePath(`/dashboard/admin/users/${userId}`)
    revalidatePath('/dashboard/admin/billing')

    return { success: true }
  } catch (error) {
    console.error('Ban tenant member failed:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to ban member',
    }
  }
}

/**
 * Lift a ban (#892). The member lands on `removed`: they are not reinstated,
 * they may re-join through the join link like any removed member — through the
 * student-limit check, so lifting a ban never spends a seat by itself.
 */
export async function liftTenantBan(userId: string): Promise<ActionResult> {
  try {
    await verifyAdminAccess()

    const tenantId = await getCurrentTenantId()

    if (!userId) throw new Error('User ID is required')

    const adminClient = createAdminClient()

    // Ownership: the pair (tenant, user) must be a banned row of THIS school.
    const { data: membership } = await adminClient
      .from('tenant_users')
      .select('status')
      .eq('user_id', userId)
      .eq('tenant_id', tenantId)
      .maybeSingle()

    if (!membership) throw new Error('User not found or access denied')

    if (membership.status === 'banned') {
      const { error } = await adminClient.rpc('lift_tenant_ban', {
        _tenant_id: tenantId,
        _user_id: userId,
      })
      if (error) throw error

      await notifyMember({
        admin: adminClient,
        tenantId,
        userId,
        actorId: await getCurrentUserId(),
        kind: 'banLifted',
        link: '/join-school',
      })
    }

    revalidatePath('/dashboard/admin/users')
    revalidatePath(`/dashboard/admin/users/${userId}`)

    return { success: true }
  } catch (error) {
    console.error('Lift tenant ban failed:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to lift ban',
    }
  }
}

/** HTS access follows the membership, including for an already signed-in user. */
async function setUserActivation(
  userId: string,
  kind: 'deactivated' | 'reactivated',
  reason?: string
): Promise<ActionResult> {
  try {
    await verifyAdminAccess()
    const tenantId = await getCurrentTenantId()
    const actorId = await getCurrentUserId()
    if (!userId) throw new Error('User ID is required')

    const adminClient = createAdminClient()
    const deactivate = kind === 'deactivated'
    if (isHtsPrivatePreview()) {
      if (!actorId || actorId === userId) throw new Error('No puedes cambiar tu propio acceso.')
      const { data: actor, error: actorError } = await adminClient
        .from('tenant_users')
        .select('user_id')
        .eq('tenant_id', tenantId)
        .eq('user_id', actorId)
        .eq('role', 'admin')
        .eq('status', 'active')
        .single()
      if (actorError || !actor) throw new Error('No tienes permiso para cambiar el acceso.')

      // Compare the previous status in the write. Never reinstate removed or banned users.
      const { data: changed, error } = await adminClient
        .from('tenant_users')
        .update({ status: deactivate ? 'deactivated' : 'active' })
        .eq('tenant_id', tenantId)
        .eq('user_id', userId)
        .neq('user_id', actorId)
        .eq('status', deactivate ? 'active' : 'deactivated')
        .select('user_id')
        .single()
      if (error || !changed) throw new Error('No se pudo cambiar el acceso. Actualiza la ficha e inténtalo de nuevo.')
    } else {
      // Preserve the existing account-level behavior outside the private HTS deployment.
      if (!(await isSuperAdmin())) {
        const { data: tenantUser, error } = await adminClient
          .from('tenant_users')
          .select('tenant_id')
          .eq('user_id', userId)
          .eq('tenant_id', tenantId)
          .single()
        if (error || !tenantUser) throw new Error('User not found or access denied')
      }
      const { error } = await adminClient
        .from('profiles')
        .update({ deactivated_at: deactivate ? new Date().toISOString() : null })
        .eq('id', userId)
      if (error) throw error
    }

    await notifyMember({
      admin: adminClient,
      tenantId,
      userId,
      actorId,
      kind,
      reason,
      link: '/dashboard',
    })
    revalidatePath('/dashboard/admin/users')
    revalidatePath(`/dashboard/admin/users/${userId}`)
    return { success: true }
  } catch (error) {
    console.error('User activation change failed:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to change user access'
    }
  }
}

export async function deactivateUser(userId: string, reason?: string): Promise<ActionResult> {
  return setUserActivation(userId, 'deactivated', reason)
}

export async function reactivateUser(userId: string): Promise<ActionResult> {
  return setUserActivation(userId, 'reactivated')
}
