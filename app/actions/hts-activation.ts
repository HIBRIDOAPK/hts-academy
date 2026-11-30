'use server'

import { headers } from 'next/headers'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getActiveMemberRole } from '@/lib/supabase/get-user-role'
import { getCurrentTenantId, getCurrentUserId } from '@/lib/supabase/tenant'
import { issueInvitation } from '@/lib/tenant/invitations'
import { joinSchool, hasValidInvitation } from '@/lib/tenant/join-school'
import { activationEnabled, activationUrl, parseActivation } from '@/lib/hts/activation'
import { rateLimit } from '@/lib/rate-limit'

const limiter = rateLimit({interval:60000,uniqueTokenPerInterval:2000})
const fail = {success:false as const,error:'No se pudo completar la activación. Contacta a administración.'}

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
    // The pilot is intentionally small. Refuse existing identities, including
    // unconfirmed accounts, and fail closed if the complete scan cannot fit.
    // Public Supabase signups must be disabled before this feature is enabled.
    const {data:users,error:listError}=await admin.auth.admin.listUsers({page:1,perPage:1000})
    if(listError || !users || users.users.length>=1000) return fail
    if(users.users.some(u=>u.email?.trim().toLowerCase()===email)) return {success:false,error:'Ya existe una cuenta con ese correo. Utiliza una invitación normal o solicita recuperación; no se emitirá otra credencial.'}
    const invitation=await issueInvitation({admin,tenantId,email,role:request.role,invitedBy:user.id,sendEmailInvite:false})
    if(!invitation.ok) return fail
    const generated=await admin.auth.admin.generateLink({type:'invite',email,options:{data:{full_name:request.name}}})
    if(generated.error || !generated.data?.properties?.hashed_token || generated.data.user?.email?.toLowerCase()!==email) return fail
    return {success:true,url:activationUrl(invitation.joinUrl,generated.data.properties.hashed_token)}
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
      const verified=await auth.auth.verifyOtp({type:'invite',token_hash:input.hash})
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
