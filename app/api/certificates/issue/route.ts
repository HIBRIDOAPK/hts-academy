/**
 * Certificate Issuance API
 * POST /api/certificates/issue - Issue certificate (teacher-initiated or student self-serve)
 * GET /api/certificates/issue?courseId=X - Check eligibility
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getCurrentTenantId } from '@/lib/supabase/tenant'
import { resolveCourseAccessState } from '@/lib/services/course-access'
import { sendEmail } from '@/lib/email/send'
import { certificateIssuedTemplate } from '@/lib/email/templates/certificate-issued'
import { getSchoolBrand } from '@/lib/themes/school-brand'
import { track } from '@/lib/analytics/server'
import { ANALYTICS_EVENTS } from '@/lib/analytics/events'
import { canManageCourse } from '@/lib/courses/teacher-access'

export const dynamic = 'force-dynamic'

/** Shape of `check_and_issue_certificate`'s jsonb return (it is typed `Json`). */
type CertificateCompletion = {
  totalLessons?: number | null
  completedLessons?: number | null
  completionPercentage?: number | null
}
type CertificateEligibility = {
  success?: boolean
  eligible?: boolean
  certificateId?: string
  reason?: string
  completion?: CertificateCompletion
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const tenantId = await getCurrentTenantId()

    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { courseId, userId: targetUserId } = body

    if (!Number.isSafeInteger(Number(courseId)) || Number(courseId) <= 0 || (targetUserId !== undefined && typeof targetUserId !== 'string')) {
      return NextResponse.json({ error: 'Invalid course or student' }, { status: 400 })
    }

    // Validate course belongs to tenant
    const { data: course } = await supabase
      .from('courses')
      .select('course_id, author_id')
      .eq('course_id', courseId)
      .eq('tenant_id', tenantId)
      .single()

    if (!course) {
      return NextResponse.json({ error: 'Course not found' }, { status: 404 })
    }

    // If userId is provided, this is a teacher-initiated issuance
    const isTeacherIssue = !!targetUserId && targetUserId !== user.id
    const studentId = targetUserId || user.id

    if (isTeacherIssue) {
      // Verify teacher/admin role via tenant_users (authoritative)
      const { data: tenantUser } = await supabase
        .from('tenant_users')
        .select('role')
        .eq('user_id', user.id)
        .eq('tenant_id', tenantId)
        .eq('status', 'active')
        .maybeSingle()

      const isTeacherOrAdmin = tenantUser?.role === 'teacher' || tenantUser?.role === 'admin'
      if (!isTeacherOrAdmin) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }

      // Verify teacher owns this course (unless admin)
      if (!(await canManageCourse({
        courseId: Number(courseId),
        tenantId,
        userId: user.id,
        role: tenantUser?.role ?? null,
        authorId: course.author_id,
      }))) {
        return NextResponse.json({ error: 'Not authorized for this course' }, { status: 403 })
      }
    } else {
      // Self-serve issuance (#543). Eligibility below falls through to a raw
      // `lesson_completions` count, so without this the school's credential is
      // mintable by anyone who can write completions — and until this change
      // that was any authenticated user, for any lesson id. `entitlements` is
      // the source of truth; an `enrollments` row is not an access grant.
      const accessState = await resolveCourseAccessState(supabase, user.id, Number(courseId))
      if (accessState !== 'granted') {
        return NextResponse.json(
          {
            error:
              accessState === 'suspended'
                ? "Your school's access is currently suspended"
                : 'You do not have access to this course',
            accessDenied: true,
            accessSuspended: accessState === 'suspended',
          },
          { status: 403 }
        )
      }
    }

    // Check if certificate already exists
    const { data: existingCert } = await supabase
      .from('certificates')
      .select('certificate_id')
      .eq('user_id', studentId)
      .eq('course_id', courseId)
      .is('revoked_at', null)
      .maybeSingle()

    if (existingCert) {
      return NextResponse.json({
        success: false,
        reason: 'Certificate already issued',
        certificateId: existingCert.certificate_id,
      })
    }

    // The database is the sole issuer. No client-provided certificate row,
    // no fallback to lesson counts when exam eligibility cannot be verified.
    // Teacher issuance uses the service client only after the explicit role and
    // course-assignment check above. Self-service remains under the student's RLS.
    const issuanceClient = isTeacherIssue ? createAdminClient() : supabase
    const { data, error: issuanceError } = await issuanceClient.rpc('issue_certificate_if_eligible', {
      p_user_id: studentId,
      p_course_id: Number(courseId),
    })
    if (issuanceError) {
      console.error('Certificate issuance failed:', issuanceError)
      return NextResponse.json({ error: 'Failed to issue certificate' }, { status: 500 })
    }
    const result = data as { success?: boolean; certificateId?: string; verificationCode?: string; reason?: string } | null
    if (!result?.success || !result.certificateId || !result.verificationCode) {
      return NextResponse.json({ success: false, reason: result?.reason || 'Student is not yet eligible' }, { status: 400 })
    }
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin
    const verifyUrl = `${appUrl}/verify/${encodeURIComponent(result.verificationCode)}`
    let emailSent = false
    try {
      await track(
        ANALYTICS_EVENTS.CERTIFICATE_ISSUED,
        { certificate_id: result.certificateId, course_id: Number(courseId), issued_by: isTeacherIssue ? 'teacher' : 'self', issuance_path: 'database' },
        { userId: studentId, tenantId }
      )
      const adminClient = createAdminClient()
      const [{ data: authUser }, { data: courseRow }, brand] = await Promise.all([
        adminClient.auth.admin.getUserById(studentId),
        supabase.from('courses').select('title').eq('course_id', courseId).single(),
        getSchoolBrand(tenantId),
      ])
      if (authUser?.user?.email) {
        const template = certificateIssuedTemplate({
          studentName: authUser.user.user_metadata?.full_name || 'Student',
          courseTitle: courseRow?.title || 'the course',
          schoolName: brand.name || 'HTS Academy',
          verifyUrl,
          downloadUrl: `${appUrl}/api/certificates/${result.certificateId}?format=pdf`,
          brand,
        })
        emailSent = await sendEmail({ to: authUser.user.email, ...template })
      }
    } catch (notificationError) {
      console.error('Certificate issued; notification unavailable:', notificationError)
    }
    return NextResponse.json({ success: true, certificateId: result.certificateId, emailSent, verifyUrl })
  } catch (error) {
    console.error('Certificate issuance error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const tenantId = await getCurrentTenantId()

    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const courseId = searchParams.get('courseId')

    if (!courseId) {
      return NextResponse.json({ error: 'Missing courseId' }, { status: 400 })
    }

    // Validate course belongs to tenant
    const { data: course } = await supabase
      .from('courses')
      .select('course_id')
      .eq('course_id', parseInt(courseId))
      .eq('tenant_id', tenantId)
      .single()

    if (!course) {
      return NextResponse.json({ error: 'Course not found' }, { status: 404 })
    }

    const access = await resolveCourseAccessState(supabase, user.id, Number(courseId))
    if (access !== 'granted') {
      return NextResponse.json({ eligible: false, reason: 'No active course access' }, { status: 403 })
    }
    const { data, error } = await supabase.rpc('check_and_issue_certificate', {
      p_user_id: user.id,
      p_course_id: Number(courseId),
    })
    if (error) throw error
    const eligibility = data as CertificateEligibility | null
    return NextResponse.json({
      eligible: eligibility?.success === true && eligibility?.eligible === true,
      completion: eligibility?.completion,
      reason: eligibility?.reason,
    })
  } catch (error) {
    console.error('Eligibility check error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
