import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'

// Empty PostgREST embed supports an authored-or-assigned filter without
// returning assignment rows or making a separate request for course IDs.
export const TEACHER_ASSIGNMENT_EMBED = 'assigned:course_teacher_assignments!course_teacher_assignments_course_id_fkey()'

export async function assignedTeacherCourseIds(
  userId: string,
  tenantId: string,
  client: SupabaseClient = createAdminClient(),
): Promise<number[]> {
  const { data, error } = await client
    .from('course_teacher_assignments')
    .select('course_id')
    .eq('tenant_id', tenantId)
    .eq('teacher_id', userId)
    .eq('status', 'active')

  if (error) throw new Error(`Could not read teacher course assignments: ${error.message}`)
  return (data ?? []).map((row) => Number(row.course_id)).filter(Number.isFinite)
}

export async function canManageCourse(input: {
  courseId: number
  tenantId: string
  userId: string
  role: 'student' | 'teacher' | 'admin' | null
  authorId?: string | null
  client?: SupabaseClient
}): Promise<boolean> {
  if (input.role === 'admin') return true
  if (input.role !== 'teacher') return false
  if (input.authorId === input.userId) return true

  const client = input.client ?? createAdminClient()
  const { data, error } = await client
    .from('course_teacher_assignments')
    .select('course_id')
    .eq('tenant_id', input.tenantId)
    .eq('course_id', input.courseId)
    .eq('teacher_id', input.userId)
    .eq('status', 'active')
    .maybeSingle()

  if (error) throw new Error(`Could not verify teacher course assignment: ${error.message}`)
  return Boolean(data)
}

export function teacherCourseFilter(userId: string, assignedCourseIds: number[]): string {
  const owned = `author_id.eq.${userId}`
  return assignedCourseIds.length > 0
    ? `${owned},course_id.in.(${assignedCourseIds.join(',')})`
    : owned
}
