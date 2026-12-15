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
export async function authorize(r:Request,env:Bindings,role:Role){
  const u=new URL(r.url)
  if(env.LIGHT_ENABLED!=='true'||!uuid.test(env.TENANT_ID)||u.origin!==env.ORIGIN||
     u.pathname!=='/api/hts/'+role+'-summary'||u.search||r.method!=='GET'||
     (r.headers.has('sec-fetch-site')&&r.headers.get('sec-fetch-site')!=='same-origin'))return fail(404)
  if(role==='admin'&&!await accessGranted(r,env.ACCESS_ISSUER,env.ACCESS_AUD))return fail(403)
  const token=sessionToken(r,env.SUPABASE_URL)
  if(!token)return fail(401)
  const request=(path:string,count=false)=>fetch(env.SUPABASE_URL+'/rest/v1/'+path,{
    method:count?'HEAD':'GET',redirect:'manual',signal:AbortSignal.timeout(5000),
    headers:{apikey:env.PUBLIC_KEY,Authorization:'Bearer '+token,'Cache-Control':'no-store',...(count?{Prefer:'count=exact'}:{})}
  })
  async function rows<T>(path:string):Promise<T[]>{
    const result=await request(path)
    if(!result.ok)throw Error('read')
    const data=await result.json()
    if(!Array.isArray(data))throw Error('shape')
    return data as T[]
  }
  async function count(path:string){
    const res=await request(path,true)
    const n=res.headers.get('content-range')?.split('/')[1]
    if(!res.ok||!n||!/^\d+$/.test(n))throw Error('count')
    return Number(n)
  }
  try{
    // PostgREST verifies the bearer. The RPC joins the JWT session to the live Auth record.
    const result=await request('rpc/hts_current_session')
    if(!result.ok)return fail(result.status===401?401:503)
    const identities=await result.json() as Identity[]
    if(!Array.isArray(identities)||identities.length!==1)return fail(403)
    const user=identities[0]
    if(!uuid.test(user.id)||user.institution!==env.TENANT_ID||user.role!==role)return fail(403)
    if(user.needs_full_panel||!user.verified)return fail(409)
    const me='user_id=eq.'+user.id,scope='tenant_id=eq.'+env.TENANT_ID
    return {user,me,scope,rows,count}
  }catch{return fail(503)}
}
