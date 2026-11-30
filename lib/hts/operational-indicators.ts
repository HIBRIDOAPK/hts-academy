import type { SupabaseClient } from '@supabase/supabase-js'
import { loadQuickDashboardCounts } from './quick-dashboard'

export async function loadOperationalIndicators(db: SupabaseClient, tenantId: string) {
  const [basic,enrollments,lessons,exams,review] = await Promise.all([
    loadQuickDashboardCounts(db,tenantId),
    db.from('enrollments').select('*',{ count: 'exact', head: true }).eq('tenant_id',tenantId),
    db.from('lessons').select('id',{ count: 'exact', head: true }).eq('tenant_id',tenantId).eq('status','published'),
    db.from('exams').select('exam_id',{ count: 'exact', head: true }).eq('tenant_id',tenantId).eq('status','published'),
    db.from('exam_submissions').select('submission_id',{ count: 'exact', head: true }).eq('tenant_id',tenantId).eq('review_status','pending_teacher_review'),
  ])
  const count = (r:{error:unknown;count:number|null}) => r.error ? null : r.count
  return {...basic,enrollments:count(enrollments),lessons:count(lessons),exams:count(exams),review:count(review)}
}
