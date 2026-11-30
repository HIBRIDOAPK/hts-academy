import type { SupabaseClient } from '@supabase/supabase-js'

/** Read only essential counts for the private pilot. Never cache across tenants. */
export async function loadQuickDashboardCounts(db: SupabaseClient, tenantId: string) {
  const [students, teachers, published, drafts, payments] = await Promise.all([
    db.from('tenant_users').select('user_id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('status', 'active').eq('role', 'student'),
    db.from('tenant_users').select('user_id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('status', 'active').eq('role', 'teacher'),
    db.from('courses').select('course_id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('status', 'published').is('deleted_at', null),
    db.from('courses').select('course_id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('status', 'draft').is('deleted_at', null),
    db.from('payment_requests').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).in('status', ['pending', 'contacted', 'payment_received']),
  ])
  const count = (r: { error: unknown; count: number | null }) => r.error ? null : (r.count ?? 0)
  return { students: count(students), teachers: count(teachers), published: count(published), drafts: count(drafts), payments: count(payments) }
}
