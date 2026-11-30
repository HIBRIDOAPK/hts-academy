'use server'
import { getActiveMemberRole } from '@/lib/supabase/get-user-role'
import { getCurrentTenantId, getCurrentUserId } from '@/lib/supabase/tenant'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isHtsPrivatePreview } from '@/lib/themes/hts-preview'
import { parseHtsPaymentForm, readHtsPaymentSettings } from '@/lib/hts/manual-payments'
import { revalidatePath } from 'next/cache'

export async function saveHtsManualPayments(form: FormData): Promise<{success:boolean;error?:string}> {
  if (!isHtsPrivatePreview() || !(form instanceof FormData)) return {success:false,error:'Operación no disponible.'}
  const auth = await createClient()
  const {data:{user},error:authError} = await auth.auth.getUser()
  if (authError || !user || user.id !== await getCurrentUserId() || (await getActiveMemberRole()) !== 'admin') return {success:false,error:'No autorizado.'}
  try {
    const tenantId = await getCurrentTenantId()
    const db = createAdminClient()
    const previous = await readHtsPaymentSettings(db,tenantId)
    const parsed = parseHtsPaymentForm(form,previous.accounts)
    if (!parsed) return {success:false,error:'Revisa los números, los campos obligatorios y la confirmación.'}
    const {error} = await db.from('tenant_settings').upsert([
      {tenant_id:tenantId,setting_key:'manual_payment_accounts',setting_value:{accounts:parsed.accounts}},
      {tenant_id:tenantId,setting_key:'manual_payment_instructions',setting_value:{value:parsed.instructions}},
      {tenant_id:tenantId,setting_key:'require_payment_approval',setting_value:{enabled:true}},
    ],{onConflict:'tenant_id,setting_key'})
    if(error) return {success:false,error:'No se pudieron guardar los datos.'}
    revalidatePath('/es/dashboard/admin/settings')
    revalidatePath('/es/dashboard/admin/monetization')
    return {success:true}
  } catch { return {success:false,error:'No se pudo completar la operación.'} }
}
