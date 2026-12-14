import { isHtsPrivatePreview } from '@/lib/themes/hts-preview'
import { getLocale } from 'next-intl/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { MyCoursesExplorer } from '@/components/student/my-courses-explorer'
import { Button } from '@/components/ui/button'
import { PageShell, PageHeader } from '@/components/dashboard/page-shell'
import { IconBook2, IconSparkles, IconCertificate, IconArrowRight } from '@tabler/icons-react'
import Link from 'next/link'
import {getCurrentTenantId, getCurrentUserId } from '@/lib/supabase/tenant'
import { fetchCourseAccessMap } from '@/lib/services/course-access'
import type { CourseAccess } from '@/lib/services/enrollment-service'
const NO_ACCESS: CourseAccess = {
  hasAccess: false,
  accessType: null,
  accessTypes: [],
  isPerpetual: false,
  isExpired: false,
}

export default async function MyCoursesPage() {
  const preview = isHtsPrivatePreview()
  const [tenantId, locale, userId] = await Promise.all([getCurrentTenantId(), getLocale(), getCurrentUserId()])
  const browse = `/${locale}/dashboard/student/browse`
  const supabase = createAdminClient()

  if (!userId) {
    redirect('/auth/login')
  }

  // A single scoped read avoids downloading unrelated attempts and completions.
  // The embedded filters preserve courses with no progress yet (left joins).
  type Enrollment = {
    enrollment_id: number
    enrollment_date: string | null
    course_id: number
    course: {
      course_id: number
      title: string
      description: string | null
      thumbnail_url: string | null
      lessons: { id: number; title: string; sequence: number; lesson_completions: { user_id: string }[] }[]
      exams: { exam_id: number; title: string; sequence: number; exam_submissions: {
        submission_id: number; student_id: string; score: number | null; submission_date: string | null
      }[] }[]
    }
  }
  const [{ data: enrollments, error }, { count: certificateCount }] = await Promise.all([
    supabase.from('enrollments').select(`
      enrollment_id, enrollment_date, course_id,
      course:courses!inner(course_id,title,description,thumbnail_url,
        lessons(id,title,sequence,lesson_completions(user_id)),
        exams(exam_id,title,sequence,exam_submissions(submission_id,student_id,score,submission_date))
      )`)
      .eq('user_id', userId).eq('tenant_id', tenantId)
      .eq('course.tenant_id', tenantId).eq('course.status', 'published')
      .eq('course.lessons.tenant_id', tenantId)
      .eq('course.lessons.lesson_completions.user_id', userId)
      .eq('course.exams.tenant_id', tenantId)
      .eq('course.exams.exam_submissions.student_id', userId)
      .eq('course.exams.exam_submissions.tenant_id', tenantId)
      .order('enrollment_date', { ascending: false }).returns<Enrollment[]>(),
    supabase.from('certificates').select('user_id', { count: 'exact', head: true })
      .eq('user_id', userId).eq('tenant_id', tenantId).is('revoked_at', null),
  ])

  const rows = enrollments ?? []
  const accessMap = rows.length
    ? await fetchCourseAccessMap(supabase, userId, rows.map(row => row.course_id))
    : new Map<number, CourseAccess>()
  const enrichedEnrollments = rows.map(row => ({
    ...row,
    access: accessMap.get(row.course_id) ?? NO_ACCESS,
  }))

  const t = await getTranslations('dashboard.student.courses')

  if (error) {
    return (
      <PageShell variant="wide">
        <div className="text-center py-16">
          <p className="text-muted-foreground">{t('errorLoading')}</p>
        </div>
      </PageShell>
    )
  }

  // Calculate progress and apply filters
  const processedEnrollments = enrichedEnrollments.map(enrollment => {
    const totalItems = enrollment.course.lessons.length
    const completedItems = enrollment.course.lessons.filter((l) => l.lesson_completions.length > 0).length
    const progress = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0

    return {
      ...enrollment,
      course: {
        ...enrollment.course,
        progress
      }
    }
  })

  const hasEnrollments = enrichedEnrollments.length > 0

  return (
    <PageShell variant="wide" data-testid="student-courses-page">
      <PageHeader
        title={<span data-testid="my-courses-title">{t('title')}</span>}
        description={
          hasEnrollments
            ? t('enrolledMessage', { count: enrichedEnrollments.length, s: enrichedEnrollments.length === 1 ? '' : 's' })
            : t('startJourney')
        }
        actions={
          <Link href={browse} prefetch={preview ? false : undefined}>
            <Button variant="outline" size="sm" className="gap-1.5 h-9 text-xs font-bold">
              <IconSparkles size={14} />
              {t('browseCatalog')}
            </Button>
          </Link>
        }
      />

      {!hasEnrollments ? (
        /* Empty State */
        <div className="rounded-2xl border-2 border-dashed border-muted-foreground/15 p-8 sm:p-16 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-brand-tint flex items-center justify-center mb-5">
            <IconBook2 className="w-7 h-7 text-brand-text" />
          </div>
          <h2 className="text-xl font-bold mb-2">{t('noCoursesTitle')}</h2>
          <p className="text-muted-foreground text-sm mb-8 max-w-sm mx-auto leading-relaxed">
            {t('noCoursesDesc')}
          </p>
          <div className="flex gap-3 justify-center">
            <Link href={preview ? browse : "/courses"} prefetch={preview ? false : undefined}>
              <Button>{t('browseCatalog')}</Button>
            </Link>
            {!preview && <Link href="/pricing">
              <Button variant="outline">{t('viewPlans')}</Button>
            </Link>}
          </div>
        </div>
      ) : (
        <>
          <MyCoursesExplorer enrollments={processedEnrollments} userId={userId} />
        </>
      )}
      {/* Certificates Banner */}
      {(certificateCount ?? 0) > 0 && (
        <Link prefetch={preview ? false : undefined} href={`/${locale}/dashboard/student/certificates`} className="block group">
          <div className="relative overflow-hidden rounded-2xl border-2 border-primary/25 bg-brand-tint p-4 sm:px-6 hover:border-primary/40 transition-colors">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-brand-tint text-brand-text shrink-0">
                  <IconCertificate size={20} />
                </div>
                <div>
                  <p className="text-sm font-bold">
                    {certificateCount} {certificateCount === 1 ? 'Certificate' : 'Certificates'} Earned
                  </p>
                  <p className="text-xs text-muted-foreground">View, download and share your achievements</p>
                </div>
              </div>
              <IconArrowRight size={16} className="text-muted-foreground group-hover:text-brand-text group-hover:translate-x-0.5 transition-all shrink-0" />
            </div>
          </div>
        </Link>
      )}
    </PageShell>
  )
}
