import { withSlug } from '@/lib/slug'
import type { ComponentProps } from 'react'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createSessionClient } from '@/lib/supabase/server'
import { getLocale, getTranslations } from 'next-intl/server'
import { WelcomeHero } from '@/components/student/welcome-hero'
import { StatsCards } from '@/components/student/stats-cards'
import { CourseProgressCard } from '@/components/student/course-progress-card'
import { UpcomingExams } from '@/components/student/upcoming-exams'
import { DueReviewsBanner } from '@/components/student/due-reviews-banner'
import { RecentActivity } from '@/components/student/recent-activity'
import { IconRocket, IconSparkles, IconCircleCheck, IconExternalLink } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { PageShell } from '@/components/dashboard/page-shell'
import Link from 'next/link'
import { getCurrentTenantId, getCurrentUserId, getSessionUser } from '@/lib/supabase/tenant'
import { OnboardingChecklist } from '@/components/shared/onboarding-checklist'
import { StudentDashboardTour } from '@/components/tours/student-dashboard-tour'
import { getUiState } from '@/lib/supabase/ui-state'
import { fetchAccessibleCourseIds } from '@/lib/services/course-access'
import { isTourCompleted, areToursEnabled, isChecklistDismissed, checklistStateKey } from '@/lib/ui-state-keys'
import { isHtsPrivatePreview } from '@/lib/themes/hts-preview'

interface DashboardEnrollmentRow {
  course: {
    course_id: number
    title: string
    description: string | null
    thumbnail_url: string | null
    status: string
    lessons?: { lesson_completions?: { user_id: string }[] | null }[] | null
  }
}

async function getData(userId: string, tenantId: string) {
  const supabase = createAdminClient()
  const preview = isHtsPrivatePreview()
  const allowedCourses = fetchAccessibleCourseIds(supabase, userId, tenantId)
  const upcoming = (client: ReturnType<typeof createAdminClient>) => client
    .from('exams')
    .select(preview ? 'exam_id, title, exam_date, course:courses!inner(course_id)' : 'exam_id, title, exam_date, course:courses(title)')
    .eq('tenant_id', tenantId)
    .gte('exam_date', new Date().toISOString())
    .order('exam_date', { ascending: true })
    .limit(preview ? 3 : 5)

  const [enrollments, examSubmissions, lessonCompletions, upcomingExams, activeSubscription, accessibleCourseIds] = await Promise.all([
    supabase
      .from('enrollments')
      .select(`
        enrollment_id,
        course:courses (
          course_id,
          title,
          description,
          thumbnail_url,
          status,
          lessons (id, lesson_completions(user_id))
        )
      `)
      .eq('user_id', userId)
      .eq('tenant_id', tenantId)
      .eq('status', 'active')
      .eq('course.status', 'published')
      .eq('course.lessons.lesson_completions.user_id', userId),

    supabase
      .from('exam_submissions')
      .select('submission_id, exam_id, score, submission_date')
      .eq('student_id', userId)
      .eq('tenant_id', tenantId)
      .order('submission_date', { ascending: false })
      .limit(5),

    preview
      ? supabase.from('lesson_completions').select('lesson_id, lessons!inner(tenant_id)', { count: 'exact', head: true })
        .eq('user_id', userId).eq('lessons.tenant_id', tenantId)
      : supabase.from('lesson_completions').select('lesson_id', { count: 'exact', head: true }).eq('user_id', userId),

    preview ? allowedCourses.then(async ids => ids.size
      ? upcoming(await createSessionClient()).eq('status', 'published').eq('course.status', 'published')
      : { data: [] }) : upcoming(supabase),

    supabase
      .from('subscriptions')
      .select('plan:plans!subscriptions_plan_id_fkey(plan_name)')
      .eq('user_id', userId)
      .eq('tenant_id', tenantId)
      .eq('subscription_status', 'active')
      .gte('end_date', new Date().toISOString())
      .order('end_date', { ascending: false })
      .limit(1),

    // Access is decided by entitlements; the enrollment row only carries progress.
    allowedCourses,
  ])

  if (enrollments.error) throw new Error(enrollments.error.message)

  const courses = (enrollments.data as unknown as DashboardEnrollmentRow[] | null)
    ?.filter((enrollment) => enrollment.course?.course_id != null && enrollment.course.status === 'published' && accessibleCourseIds.has(enrollment.course.course_id))
    .map((enrollment) => {
    const course = enrollment.course
    const lessons = course?.lessons || []
    const completedLessons = lessons.filter((l) =>
      l.lesson_completions?.some((lc) => lc.user_id === userId)
    ).length

    return {
      course_id: course?.course_id,
      title: course?.title,
      description: course?.description,
      thumbnail_url: course?.thumbnail_url,
      completedLessons,
      totalLessons: lessons.length,
      progress: lessons.length > 0 ? Math.round((completedLessons / lessons.length) * 100) : 0,
    }
  }) || []

  return {
    courses,
    examSubmissions: examSubmissions.data || [],
    completedLessonCount: lessonCompletions.count ?? 0,
    upcomingExams: (upcomingExams.data || []) as unknown as ComponentProps<typeof UpcomingExams>['exams'],
    hasActiveSubscription: (activeSubscription.data?.length ?? 0) > 0,
    planName: (activeSubscription.data?.[0]?.plan as { plan_name?: string } | null | undefined)?.plan_name || null,
  }
}

export default async function StudentDashboard() {
  const [tenantId, user, verifiedId] = await Promise.all([getCurrentTenantId(), getSessionUser(), getCurrentUserId()])
  if (!user || (isHtsPrivatePreview() && verifiedId !== user.id)) {
    redirect('/auth/login')
  }

  const [data, uiState, t, tCommon, locale] = await Promise.all([
    getData(user.id, tenantId),
    getUiState(user.id),
    getTranslations('dashboard.student'),
    getTranslations('common'),
    getLocale(),
  ])
  const preview = isHtsPrivatePreview()
  const isSpanishPreview = preview && locale === 'es'

  const coursesInProgress = data.courses.filter(c => c.progress < 100)
  const coursesCompleted = data.courses.filter(c => c.progress === 100)
  const totalLessonsCompleted = data.completedLessonCount

  // Find the best "continue" course — the one with most progress that isn't done
  const nextCourse = coursesInProgress
    .sort((a, b) => b.progress - a.progress)[0] || null

  return (
    <PageShell variant="default" data-testid="student-dashboard">
      {/* Guided Tour */}
      <StudentDashboardTour
        userId={user.id}
        completed={isTourCompleted(uiState, 'student-dashboard')}
        toursEnabled={areToursEnabled(uiState)}
      />

        {/* Welcome + Continue CTA */}
        <div data-tour="student-welcome">
        <WelcomeHero
          prefetch={preview ? false : undefined}
          userName={user?.user_metadata?.full_name || user.email?.split('@')[0] || 'Student'}
          coursesInProgress={coursesInProgress.length}
          lessonsCompleted={totalLessonsCompleted}
          nextCourse={nextCourse}
        />
        </div>

        {/* Flashcards due for review (#849) — hidden when none are */}
        <DueReviewsBanner userId={user.id} tenantId={tenantId} />

        {/* Inline stats — compact, not card-based */}
        {data.courses.length > 0 && (
          <div data-tour="student-stats">
          <StatsCards
            totalLessonsCompleted={totalLessonsCompleted}
            coursesInProgress={coursesInProgress.length}
            coursesCompleted={coursesCompleted.length}
          />
          </div>
        )}

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
          {/* Left Column - Courses */}
          <div className="lg:col-span-2 space-y-6 sm:space-y-8" data-tour="student-courses">
            {/* In Progress Courses */}
            {coursesInProgress.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold">{t('inProgressCourses')}</h2>
                  <Link prefetch={preview ? false : undefined} href={`/${locale}/dashboard/student/courses`} className="text-sm text-brand-text hover:underline font-medium">
                    {tCommon('viewAll')}
                  </Link>
                </div>
                <div className="flex flex-col gap-4">
                  {coursesInProgress.slice(0, 4).map((course) => (
                    <CourseProgressCard key={course.course_id} course={course} />
                  ))}
                </div>
              </section>
            )}

            {/* Completed Courses */}
            {coursesCompleted.length > 0 && (
              <section className="space-y-4">
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <IconCircleCheck size={20} className="text-success" />
                  {tCommon('completed')}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {coursesCompleted.slice(0, 4).map((course) => (
                    <Link prefetch={preview ? false : undefined} key={course.course_id} href={`/${locale}/dashboard/student/courses/${withSlug(course.course_id, course.title)}`}>
                      <div className="bg-card border border-border rounded-xl p-3.5 sm:p-4 hover:border-success/30 active:border-success/30 transition-colors group">
                        <h3 className="text-sm font-bold truncate group-hover:text-brand-text transition-colors">{course.title}</h3>
                        <p className="text-xs text-success font-medium mt-1">
                          {course.totalLessons} {tCommon('lessonsCompleted')}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* Empty State — no courses at all */}
            {data.courses.length === 0 && (
              data.hasActiveSubscription ? (
                <div className="bg-card border border-primary/20 rounded-2xl p-6 sm:p-10 text-center">
                  <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-brand-tint text-brand-text">
                    <IconSparkles className="h-7 w-7" />
                  </div>
                  <h2 className="text-xl font-bold mb-2">
                    {t('activeSubscriptionTitle', { planName: data.planName || 'subscription' })}
                  </h2>
                  <p className="text-muted-foreground mb-6 max-w-sm mx-auto text-sm">
                    {t('activeSubscriptionDesc')}
                  </p>
                  <Link href={`/${locale}/dashboard/student/browse`} prefetch={preview ? false : undefined}>
                    <Button>{t('browseAndEnroll')}</Button>
                  </Link>
                </div>
              ) : (
                <div className="bg-card border border-border rounded-2xl p-6 sm:p-10 text-center">
                  <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <IconRocket className="h-7 w-7" />
                  </div>
                  <h2 className="text-xl font-bold mb-2">{t('noCoursesYet')}</h2>
                  <p className="text-muted-foreground mb-6 max-w-sm mx-auto text-sm">
                    {t('startJourneyDesc')}
                  </p>
                  <Link href={preview ? `/${locale}/dashboard/student/browse` : "/pricing"} prefetch={preview ? false : undefined}>
                    <Button>{tCommon('browseCourses')}</Button>
                  </Link>
                </div>
              )
            )}
          </div>

          {/* Right Column - Sidebar */}
          <div className="space-y-6" data-tour="student-sidebar">
            <UpcomingExams exams={data.upcomingExams} />
            <RecentActivity submissions={data.examSubmissions} />
            {preview && (
              <section className="space-y-3 rounded-card border border-border bg-card p-4">
                <h2 className="text-sm font-semibold">
                  {isSpanishPreview ? 'Recursos externos' : 'External resources'}
                </h2>
                <a
                  href={isSpanishPreview ? 'https://elearning.hikvision.com/americas/?language=es' : 'https://elearning.hikvision.com/americas/'}
                  className="inline-flex items-center gap-2 text-sm font-medium text-brand-text underline underline-offset-4"
                >
                  Hikvision eLearning
                  <IconExternalLink size={16} aria-hidden="true" />
                </a>
              </section>
            )}
          </div>
        </div>

        {/* Getting Started Checklist */}
        <div data-tour="student-checklist">
        <OnboardingChecklist
          prefetch={preview ? false : undefined}
          storageKey={`student-${user.id}`}
          stateKey={checklistStateKey('student')}
          dismissed={isChecklistDismissed(uiState, 'student')}
          title={t('onboarding.title')}
          subtitle={t('onboarding.subtitle')}
          steps={[
            {
              id: 'browse-courses',
              label: t('onboarding.browseCourses'),
              description: t('onboarding.browseCoursesDesc'),
              href: '/dashboard/student/browse',
              completed: data.courses.length > 0,
            },
            {
              id: 'complete-lesson',
              label: t('onboarding.completeLesson'),
              description: t('onboarding.completeLessonDesc'),
              href: data.courses[0] ? `/dashboard/student/courses/${withSlug(data.courses[0].course_id, data.courses[0].title)}` : '/dashboard/student/browse',
              completed: totalLessonsCompleted > 0,
            },
            {
              id: 'finish-course',
              label: t('onboarding.finishCourse'),
              description: t('onboarding.finishCourseDesc'),
              href: data.courses[0] ? `/dashboard/student/courses/${withSlug(data.courses[0].course_id, data.courses[0].title)}` : '/dashboard/student/browse',
              completed: coursesCompleted.length > 0,
            },
          ]}
        />
        </div>
    </PageShell>
  )
}
