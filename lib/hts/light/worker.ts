import teacher from './teacher'
import student from './student'
import admin from './admin'
import {accessGranted} from './cloudflare'
import {fail,safe,type Bindings,type Role} from './access'

const modules={teacher,student,admin}
export function dashboardHandler(pages:Record<Role,{html:string,scriptHash:string,styleHash:string}>,database:string){
  return async function handle(request:Request,env:Bindings):Promise<Response|null>{
    const url=new URL(request.url)
    if(env.LIGHT_ENABLED!=='true'||url.origin!==env.ORIGIN)return null
    const api=/^\/api\/hts\/(student|admin|teacher)-summary$/.exec(url.pathname)
    const document=/^\/(es|en)\/dashboard\/(student|admin|teacher)$/.exec(url.pathname)
    if(!api&&!document)return null
    if(database!==env.SUPABASE_URL)return fail(503)
    if(api)return modules[api[1] as Role].fetch(request,env)
    const role=document![2] as Role
    if(role==='admin'&&!await accessGranted(request,env.ACCESS_ISSUER,env.ACCESS_AUD))return fail(403)
    // Preserve server actions, full-panel fallbacks and React Server Component transitions.
    if(request.method!=='GET'||url.search||request.headers.has('RSC')||request.headers.has('Next-Action')||
      !request.headers.get('accept')?.includes('text/html'))return null
    const page=pages[role]
    return new Response(page.html,{headers:{...safe,'Content-Type':'text/html; charset=utf-8',
      'Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
      'Content-Security-Policy':"default-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'sha256-"+page.scriptHash+"'; style-src 'sha256-"+page.styleHash+"'; img-src 'self'; connect-src 'self' "+database}})
  }
}
