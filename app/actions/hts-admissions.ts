'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { admissionsEnabled, parseAdmission, parseDecision, type AdmissionRole } from '@/lib/hts/admissions'
import { rateLimit } from '@/lib/rate-limit'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getCurrentTenantId, getCurrentUserId } from '@/lib/supabase/tenant'
import { getActiveMemberRole } from '@/lib/supabase/get-user-role'

const limiter = rateLimit({ interval: 60 * 60 * 1000, uniqueTokenPerInterval: 1000 })

async function submit(form: FormData, role: AdmissionRole): Promise<void> {
  const path = role === 'student' ? '/es/solicitud-estudiante' : '/es/solicitud-docente'
  if (!admissionsEnabled()) redirect(path + '?estado=no-disponible')
  const input = parseAdmission(form, role)
  if (!input) redirect(path + '?estado=invalidos')

  // Per-isolate brake, plus an atomic daily tenant cap and deduplication in SQL.
  // Cloudflare supplies CF-Connecting-IP; never store an applicant's IP.
  const h = await headers()
  const ip = h.get('cf-connecting-ip') || 'unknown'
  try {
    await limiter.check(5, ip)
  } catch {
    redirect(path + '?estado=limite')
  }

  const tenantId = await getCurrentTenantId()
  const admin = createAdminClient()
  const { error } = await admin.rpc('hts_submit_admission', {
    p_tenant_id: tenantId, p_role: role, p_name: input.name, p_email: input.email,
    p_phone: input.phone, p_location: input.location, p_interest: input.interest,
    p_experience: input.experience,
  })
  if (error) redirect(path + '?estado=no-disponible')
  // Identical response for new and duplicate submissions: no email enumeration.
  redirect(path + '?estado=recibido')
}

export async function submitStudentAdmission(form: FormData) { await submit(form, 'student') }
export async function submitTeacherAdmission(form: FormData) { await submit(form, 'teacher') }

export async function reviewAdmission(form: FormData): Promise<void> {
  if (!admissionsEnabled()) return
  const decision = parseDecision(form)
  if (!decision) return
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user || user.id !== await getCurrentUserId() ||
      (await getActiveMemberRole()) !== 'admin') return
  const tenantId = await getCurrentTenantId()
  const admin = createAdminClient()
  const { error } = await admin.from('hts_admission_requests')
    .update({ status: decision.decision, reviewed_by: user.id, reviewed_at: new Date().toISOString() })
    .eq('id', decision.id).eq('tenant_id', tenantId).eq('status', 'pending')
  if (error) redirect('/es/dashboard/admin/solicitudes?estado=error')
  revalidatePath('/es/dashboard/admin/solicitudes')
  redirect('/es/dashboard/admin/solicitudes')
}
