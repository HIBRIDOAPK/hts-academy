import teacher from './teacher'
import student from './student'
import admin from './admin'
import {accessGranted} from './cloudflare'
import {fail,safe,type Bindings,type Role} from './access'
import {courseSnapshot,type CourseRole} from './courses'

const modules={teacher,student,admin}
type Page={html:string,scriptHash:string,styleHash:string}
type Pages=Record<Role,Page>&Partial<Record<'teacher-courses'|'student-courses',Page>>
export function dashboardHandler(pages:Pages,database:string){
  return async function handle(request:Request,env:Bindings):Promise<Response|null>{
    const url=new URL(request.url)
    if(env.LIGHT_ENABLED!=='true'||url.origin!==env.ORIGIN)return null
    const api=/^\/api\/hts\/(student|admin|teacher)-summary$/.exec(url.pathname)
    const document=/^\/(es|en)\/dashboard\/(student|admin|teacher)$/.exec(url.pathname)
    const courseApi=/^\/api\/hts\/(student|teacher)-courses(?:\/([1-9]\d{0,9}))?$/.exec(url.pathname)
    const courseDoc=/^\/(es|en)\/dashboard\/(student|teacher)\/courses(?:\/([1-9]\d{0,9})(?:-[a-z0-9-]{1,60})?)?$/.exec(url.pathname)
    if(!api&&!document&&!courseApi&&!courseDoc)return null
    if(database!==env.SUPABASE_URL)return fail(503)
    if(api)return modules[api[1] as Role].fetch(request,env)
    if(courseApi)return courseSnapshot(request,env,courseApi[1] as CourseRole,courseApi[2]?Number(courseApi[2]):null)
    const role=(courseDoc??document)![2] as Role
    if(role==='admin'&&!await accessGranted(request,env.ACCESS_ISSUER,env.ACCESS_AUD))return fail(403)
    // Preserve server actions, full-panel fallbacks and React Server Component transitions.
    const completed=courseDoc&&role==='student'&&!courseDoc[3]&&url.search==='?status=completed'
    if(request.method!=='GET'||(url.search&&!completed)||request.headers.has('RSC')||request.headers.has('Next-Action')||
      !request.headers.get('accept')?.includes('text/html'))return null
    const page=courseDoc?pages[role==='student'?'student-courses':'teacher-courses']:pages[role]
    if(!page)return null
    return new Response(page.html,{headers:{...safe,'Content-Type':'text/html; charset=utf-8',
      'Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
      'Content-Security-Policy':"default-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'sha256-"+page.scriptHash+"'; style-src 'sha256-"+page.styleHash+"'; img-src 'self'; connect-src 'self' "+database}})
  }
}
