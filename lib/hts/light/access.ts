import {isChecklistDismissed,isTourCompleted,areToursEnabled} from '../../ui-state-keys'
import {sessionToken} from './session'
import {accessGranted} from './cloudflare'

export type Bindings={
  HTS_ADMISSIONS_ENABLED?:string
  HTS_PRIVATE_PREVIEW?:string
  LIGHT_ENABLED:string
  ORIGIN:string
  SUPABASE_URL:string
  TENANT_ID:string
  PUBLIC_KEY:string
  ACCESS_ISSUER:string
  ACCESS_AUD:string
}
type Identity={id:string;institution:string;role:Role;email:string;name:string;verified:boolean;needs_full_panel:boolean;unread:number}
export const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
export const safe = {
  'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex', 'Cross-Origin-Resource-Policy': 'same-origin',
  Vary: 'Cookie, Authorization',
}
export const fail = (status: number) => new Response(null, {status, headers: safe})

export type Role='teacher'|'student'|'admin'
type Projection={kind:'dashboard'}|{kind:'courses',id:number|null}
export async function readSnapshot(r:Request,env:Bindings,role:Role,view:Projection){
  const u=new URL(r.url)
  if(view.kind==='courses'&&(role==='admin'||(view.id!==null&&
    (!Number.isSafeInteger(view.id)||view.id<1||view.id>2147483647))))return fail(404)
  const suffix=view.kind==='dashboard'?'-summary':'-courses'+(view.id===null?'':'/'+view.id)
  if(env.LIGHT_ENABLED!=='true'||!uuid.test(env.TENANT_ID)||u.origin!==env.ORIGIN||
     u.pathname!=='/api/hts/'+role+suffix||u.search||r.method!=='GET'||
     (r.headers.has('sec-fetch-site')&&r.headers.get('sec-fetch-site')!=='same-origin'))return fail(404)
  if(role==='admin'&&!await accessGranted(r,env.ACCESS_ISSUER,env.ACCESS_AUD))return fail(403)
  const token=sessionToken(r,env.SUPABASE_URL)
  if(!token)return fail(401)

  try{
    // Supabase checks the JWT. Session, membership and RLS projections share one statement.
    const rpc=view.kind==='dashboard'?'hts_dashboard_snapshot':'hts_course_snapshot'
    const url=env.SUPABASE_URL+'/rest/v1/rpc/'+rpc+'?p_tenant='+env.TENANT_ID+'&p_role='+role+
      (view.kind==='courses'&&view.id!==null?'&p_course='+view.id:'')
    const res=await fetch(url,{headers:{apikey:env.PUBLIC_KEY,Authorization:'Bearer '+token,'Cache-Control':'no-store'},
      redirect:'manual',signal:AbortSignal.timeout(5000)})
    if(!res.ok)return fail(res.status===401?401:503)
    const rows=await res.json() as {viewer:Identity,payload:Record<string,unknown>|null}[]
    if(!Array.isArray(rows)||rows.length!==1)return fail(403)
    const {viewer:user,payload}=rows[0]
    if(!uuid.test(user.id)||user.institution!==env.TENANT_ID||user.role!==role)return fail(403)
    if(user.needs_full_panel||!user.verified)return fail(409)
    if(!payload)return fail(503)
    return {user,payload}
  }catch{return fail(503)}
}

export async function authorize(r:Request,env:Bindings,role:Role){
  const session=await readSnapshot(r,env,role,{kind:'dashboard'})
  if(session instanceof Response)return session
  const {user,payload}=session
  const {prefs,...data}=payload
  if(role==='admin')return {user,data,options:{}}
  if(!prefs||typeof prefs!=='object'||Array.isArray(prefs)||!Array.isArray(data.courses))return fail(503)
  const state=prefs as Record<string,unknown>
  const tips=areToursEnabled(state)
  return {user,data,options:{tips,checklist:!isChecklistDismissed(state,role),tour:tips&&!isTourCompleted(state,role+'-dashboard')}}
}
