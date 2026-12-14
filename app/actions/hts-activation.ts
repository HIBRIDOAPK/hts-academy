'use server'

import { headers } from 'next/headers'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getActiveMemberRole } from '@/lib/supabase/get-user-role'
import { getCurrentTenantId, getCurrentUserId } from '@/lib/supabase/tenant'
import { issueInvitation } from '@/lib/tenant/invitations'
import { joinSchool, hasValidInvitation } from '@/lib/tenant/join-school'
import { activationEnabled, activationUrl, parseActivation, type ActivationKind } from '@/lib/hts/activation'
import { rateLimit } from '@/lib/rate-limit'
import { getMailerStatus } from '@/lib/email/status'
import { sendEmail } from '@/lib/email/send'
import { buildJoinUrl } from '@/lib/tenant/invitations'

const limiter = rateLimit({interval:60000,uniqueTokenPerInterval:2000})
const fail = {success:false as const,error:'No se pudo completar la activación. Contacta a administración.'}

// Only the confirmed recipient gets the recovery link. Never return the
// credential to the operator, accept an arbitrary address or use a Host header.
export async function requestHtsRecovery(id: string): Promise<string> {
  const denied = 'No se pudo solicitar la recuperación.'
  if (!activationEnabled() || typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id)) return denied
  const auth = await createClient()
  const { data: { user }, error } = await auth.auth.getUser()
  if (error || !user?.email_confirmed_at || user.id !== await getCurrentUserId() ||
    await getActiveMemberRole() !== 'admin') return denied
  if (!getMailerStatus().configured) return 'El correo institucional no está configurado. El titular debe usar «Olvidé mi contraseña».'
  try {
    await limiter.check(3, 'recovery:' + user.id)
    await limiter.check(1, 'recipient:' + id)
    const tenant = await getCurrentTenantId()
    const admin = createAdminClient()
    const request = await admin.from('hts_admission_requests').select('email,role')
      .eq('tenant_id', tenant).eq('id', id).eq('status', 'approved').maybeSingle()
    if (!request.data || !['student','teacher'].includes(request.data.role)) return denied
    const email = String(request.data.email).trim().toLowerCase()
    const accounts = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })
    if (accounts.error || accounts.data.users.length >= 1000) return denied
    const account = accounts.data.users.find(u => u.email?.toLowerCase() === email)
    if (!account?.email_confirmed_at) return denied
    const member = await admin.from('tenant_users').select('role').eq('user_id', account.id)
      .eq('tenant_id', tenant).eq('status', 'active').maybeSingle()
    if (member.data?.role !== request.data.role) return denied
    const link = new URL('/es/auth/confirm', await buildJoinUrl())
    const generated = await admin.auth.admin.generateLink({ type: 'recovery', email })
    if (generated.error || generated.data.user.id !== account.id || !generated.data.properties.hashed_token) return denied
    link.searchParams.set('type', 'recovery')
    link.searchParams.set('token_hash', generated.data.properties.hashed_token)
    const sent = await sendEmail({ to: email, subject: 'Recuperación de HTS Academy',
      html: '<p>Administración inició la recuperación de tu cuenta. Si no la solicitaste, ignora este mensaje.</p><a href="' +
        link.href.replaceAll('&', '&amp;') + '">Establecer otra contraseña</a>' })
    return sent ? 'El proveedor aceptó la solicitud. La entrega todavía no está confirmada.' : denied
  } catch { return denied }
}

export async function issueHtsActivation(form:FormData):Promise<{success:true;url:string}|{success:false;error:string}> {
  if(!activationEnabled()) return fail
  const id=form.get('id')
  if(typeof id !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id) || form.get('verified_recipient')!=='yes') return fail
  const auth=await createClient()
  const {data:{user},error}=await auth.auth.getUser()
  if(error || !user?.email_confirmed_at || user.id!==await getCurrentUserId() || await getActiveMemberRole()!=='admin') return fail
  try {
    await limiter.check(5,'admin:'+user.id)
    const tenantId=await getCurrentTenantId()
    const admin=createAdminClient()
    const {data:request,error:readError}=await admin.from('hts_admission_requests').select('email,role,name').eq('id',id).eq('tenant_id',tenantId).eq('status','approved').maybeSingle()
    if(readError || !request || !['student','teacher'].includes(request.role)) return fail
    const email=String(request.email).trim().toLowerCase()
    // The pilot is intentionally small. Fail closed if the complete scan cannot
    // fit, but allow a verified administrator to rotate an activation link for
    // an identity that was created by an earlier attempt.
    // Public Supabase signups must be disabled before this feature is enabled.
    const {data:users,error:listError}=await admin.auth.admin.listUsers({page:1,perPage:1000})
    if(listError || !users || users.users.length>=1000) return fail
    const existingUser=users.users.find(u=>u.email?.trim().toLowerCase()===email)
    if(existingUser) {
      const {data:membership,error:membershipError}=await admin.from('tenant_users').select('status').eq('tenant_id',tenantId).eq('user_id',existingUser.id).maybeSingle()
      if(membershipError) return fail
      if(membership?.status==='active') return {success:false,error:'La cuenta ya está activa en HTS Academy. Utiliza recuperación de contraseña si la persona no puede ingresar.'}
    }
    const invitation=await issueInvitation({admin,tenantId,email,role:request.role,invitedBy:user.id,sendEmailInvite:false})
    if(!invitation.ok) return fail
    const kind:ActivationKind=!existingUser?'invite':existingUser.email_confirmed_at?'recovery':'magiclink'
    const options={data:{full_name:request.name}}
    const generated=kind==='invite'
      ?await admin.auth.admin.generateLink({type:'invite',email,options})
      :kind==='magiclink'
        ?await admin.auth.admin.generateLink({type:'magiclink',email,options})
        :await admin.auth.admin.generateLink({type:'recovery',email})
    if(generated.error || !generated.data?.properties?.hashed_token || generated.data.user?.email?.toLowerCase()!==email) return fail
    return {success:true,url:activationUrl(invitation.joinUrl,generated.data.properties.hashed_token,kind)}
  } catch {return fail}
}

export async function redeemHtsActivation(form:FormData):Promise<{success:true;destination:string}|{success:false;error:string}> {
  if(!activationEnabled()) return fail
  const input=parseActivation(form)
  if(!input) return fail
  try {
    const h=await headers()
    await limiter.check(8,'redeem:'+ (h.get('cf-connecting-ip') || 'unknown'))
    const tenantId=await getCurrentTenantId()
    const admin=createAdminClient()
    const {data:invitation,error:readError}=await admin.from('tenant_invitations').select('email,role').eq('tenant_id',tenantId).eq('token',input.invite).eq('status','pending').gt('expires_at',new Date().toISOString()).maybeSingle()
    if(readError || !invitation || !['student','teacher'].includes(invitation.role)) return fail
    const auth=await createClient()
    // Do not silently replace another account's browser session. Retry is
    // possible after the OTP was spent if password setup previously failed.
    const existing=await auth.auth.getUser()
    let user=existing.data.user
    if(user && user.email?.trim().toLowerCase()!==invitation.email) return fail
    if(!user) {
      const verified=await auth.auth.verifyOtp({type:input.kind,token_hash:input.hash})
      if(verified.error || !verified.data.user) return fail
      user=verified.data.user
    }
    if(!user.email_confirmed_at || user.email?.trim().toLowerCase()!==invitation.email ||
      !(await hasValidInvitation({admin,user,tenantId,inviteToken:input.invite}))) {
      await auth.auth.signOut({scope:'local'})
      return fail
    }
    const password=await auth.auth.updateUser({password:input.password})
    if(password.error) return {success:false,error:'No se pudo establecer la contraseña. Usa otra contraseña de al menos 12 caracteres e inténtalo de nuevo.'}
    const joined=await joinSchool({admin,user,tenantId,inviteToken:input.invite})
    if(!joined.ok) return {success:false,error:'La cuenta se activó, pero la matrícula de usuario requiere revisión administrativa.'}
    const refreshed=await auth.auth.refreshSession()
    if(refreshed.error) return {success:true,destination:'/es/auth/login'}
    return {success:true,destination:'/es/dashboard/'+joined.role}
  } catch {return fail}
}
