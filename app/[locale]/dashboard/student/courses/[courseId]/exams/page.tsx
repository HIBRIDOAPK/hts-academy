import { createAdminClient } from '@/lib/supabase/admin'
import { redirect, notFound } from 'next/navigation'
import { PageShell, PageHeader } from '@/components/dashboard/page-shell'
import { ExamsExplorer } from '@/components/student/exams-explorer'
import { IconCertificate, IconProgress } from '@tabler/icons-react'
import { Progress } from '@/components/ui/progress'
import { getTranslations } from 'next-intl/server'
import {getCurrentTenantId, getCurrentUserId } from '@/lib/supabase/tenant'
import { requireCourseAccess } from '@/lib/services/course-access-guard'
import { isHtsPrivatePreview } from '@/lib/themes/hts-preview'

interface PageProps {
  params: Promise<{ courseId: string; locale: string }>
}

export default async function ExamsPage({ params }: PageProps) {
  const supabase = createAdminClient()
  const [{ courseId, locale }, t, tenantId, userId] = await Promise.all([
    params, getTranslations('exams.list'), getCurrentTenantId(), getCurrentUserId(),
  ])
  if (!userId) redirect('/auth/login')

  // Preserve the entitlement gate before reading any exam or score.
  await requireCourseAccess(supabase, userId, parseInt(courseId))

  // Answers and feedback belong to the result screen, not the list payload.
  const { data: exams, error } = await supabase
    .from('exams')
    .select(`
        exam_id, title, description, duration, sequence,
        courses(title),
        exam_submissions (
            score,
            review_status,
            exam_scores (score)
        )
    `)
    .eq('course_id', parseInt(courseId))
    .eq('status', 'published')
    .eq('tenant_id', tenantId)
    .eq('exam_submissions.student_id', userId)
    .order('sequence')

  if (error) {
    console.error('Error fetching exams:', error)
    throw new Error('Unable to load your exams')
  }

  if (!exams || exams.length === 0) {
    // Check if course exists
    const { data: course } = await supabase
      .from('courses')
      .select('title')
      .eq('course_id', parseInt(courseId))
      .eq('tenant_id', tenantId)
      .single()
    if (!course) notFound()

    return (
      <PageShell variant="wide">
        <PageHeader
          back={{ href: `/${locale}/dashboard/student/courses/${courseId}`, prefetch: isHtsPrivatePreview() ? false : undefined, label: course.title }}
          title={t('title')}
          description={t('subtitle')}
        />
        <div className="flex flex-col items-center justify-center py-20 bg-muted/20 border border-dashed rounded-3xl">
          <IconCertificate className="h-16 w-16 text-muted-foreground/30 mb-4" />
          <h3 className="text-xl font-semibold text-muted-foreground">{t('empty.title')}</h3>
          <p className="text-muted-foreground text-center max-w-xs mt-2">
            {t('empty.description')}
          </p>
        </div>
      </PageShell>
    )
  }

  const firstExam = exams[0]
  const courseData = firstExam?.courses
  const courseTitle = (Array.isArray(courseData) ? courseData[0]?.title : (courseData as { title?: string | null } | null | undefined)?.title) || 'Course'

  const examCards = exams.map(({ exam_id, title, description, duration, sequence, exam_submissions }) => ({
    exam_id, title, description, duration, sequence,
    exam_submissions: exam_submissions.map(({ score, review_status, exam_scores }) => ({
      score: score ?? (Array.isArray(exam_scores) ? exam_scores[0]?.score : (exam_scores as { score?: number } | null)?.score) ?? null,
      review_status,
    })),
  }))
  const completedExams = examCards.filter(exam => exam.exam_submissions[0]?.score != null).length
  const totalExams = exams.length
  const progressPercent = (completedExams / totalExams) * 100

  return (
    <PageShell variant="wide">
      <PageHeader
        back={{ href: `/${locale}/dashboard/student/courses/${courseId}`, prefetch: isHtsPrivatePreview() ? false : undefined, label: courseTitle }}
        title={t('title')}
        description={t('subtitle')}
      />

      <div className="bg-card border rounded-2xl p-4 shadow-sm w-full sm:max-w-xs">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-muted-foreground flex items-center gap-2">
            <IconProgress size={16} />
            {t('progress')}
          </span>
          <span className="text-sm font-bold">{completedExams}/{totalExams}</span>
        </div>
        <Progress value={progressPercent} className="h-2" />
      </div>

      <ExamsExplorer
        exams={examCards}
        courseId={courseId}
        prefetch={isHtsPrivatePreview() ? false : undefined}
      />
    </PageShell>
  )
}
