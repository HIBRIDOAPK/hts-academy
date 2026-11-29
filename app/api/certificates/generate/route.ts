import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getCurrentTenantId } from '@/lib/supabase/tenant'
import { hasCourseAccess } from '@/lib/services/course-access'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const tenantId = await getCurrentTenantId()

    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { courseId } = await request.json() as { courseId: number }
    if (!Number.isSafeInteger(courseId) || courseId <= 0) {
      return NextResponse.json({ error: 'courseId is required' }, { status: 400 })
    }

    // Validate course belongs to tenant
    const { data: course } = await supabase
      .from('courses')
      .select('course_id')
      .eq('course_id', courseId)
      .eq('tenant_id', tenantId)
      .single()

    if (!course) {
      return NextResponse.json({ error: 'Course not found' }, { status: 404 })
    }

    // Check if certificate already exists for this user + course
    const { data: existingCert } = await supabase
      .from('certificates')
      .select('*')
      .eq('user_id', user.id)
      .eq('course_id', courseId)
      .is('revoked_at', null)
      .maybeSingle()

    if (existingCert) {
      return NextResponse.json({ certificate: existingCert })
    }

    // Both web issuance endpoints use the same guarded database function.
    if (!(await hasCourseAccess(supabase, user.id, courseId))) {
      return NextResponse.json({ error: 'Not enrolled in this course' }, { status: 403 })
    }
    const { data, error } = await supabase.rpc('issue_certificate_if_eligible', {
      p_user_id: user.id,
      p_course_id: courseId,
    })
    if (error) {
      console.error('Certificate issuance failed:', error)
      return NextResponse.json({ error: 'Failed to generate certificate' }, { status: 500 })
    }
    const result = data as { success?: boolean; certificateId?: string; reason?: string } | null
    if (!result?.certificateId) {
      return NextResponse.json({ error: result?.reason || 'Not eligible for certificate' }, { status: 400 })
    }
    // Read back under RLS, constrained to the current student and tenant.
    const { data: certificate, error: readError } = await supabase
      .from('certificates')
      .select('*')
      .eq('certificate_id', result.certificateId)
      .eq('user_id', user.id)
      .eq('course_id', courseId)
      .eq('tenant_id', tenantId)
      .is('revoked_at', null)
      .single()
    if (readError || !certificate) {
      return NextResponse.json({ error: 'Certificate not available' }, { status: 404 })
    }
    return NextResponse.json({ certificate })
  } catch (error) {
    console.error('Certificate generation error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
