// Read-only pilot. Mount only on a fixed HTS host, never on a tenant-selected domain.
// No SDK, Next, database credentials or privileged actions in the browser.
const tenant = '00000000-0000-0000-0000-000000000001'
export type Bindings = {
  ORIGIN: string
  SUPABASE_URL: string
  PUBLIC_KEY: string
  SERVER_KEY: string
}
type User = { id: string }
type Member = { role: string }
type Profile = { id: string; full_name: string | null }
type Course = {
  course_id: number; title: string; status: string
  lessons: { count: number }[]; enrolled: { count: number }[]
}
type Activity = { user_id: string; course_id: number; enrollment_date: string }
type Read = typeof fetch
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const safe = {
  'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex', 'Cross-Origin-Resource-Policy': 'same-origin',
  Vary: 'Cookie, Authorization',
}
const fail = (status: number) => new Response(null, {status, headers: safe})
function sessionToken(r: Request, db: string): string {
  const auth = r.headers.get('authorization')
  if (auth) return /^Bearer [\w.-]{16,8192}$/.test(auth) ? auth.slice(7) : ''
  const name = 'sb-' + new URL(db).hostname.split('.')[0] + '-auth-token'
  const pieces = new Map<string,string>()
  for (const item of (r.headers.get('cookie') ?? '').split(';')) {
    const i = item.indexOf('=')
    const key = item.slice(0,i).trim()
    if (key === name || key.startsWith(name + '.')) {
      if (pieces.has(key)) return ''
      pieces.set(key, item.slice(i+1))
    }
  }
  if (!pieces.size || pieces.size > 8) return ''
  let raw = pieces.get(name) || ''
  if (pieces.has(name) && pieces.size > 1) return ''
  if (!pieces.has(name)) for (let n=0;n<pieces.size;n++) {
    const part = pieces.get(name+'.'+n)
    if (!part) return ''
    raw += part
  }
  if (!raw.startsWith('base64-') || raw.length > 24576) return ''
  try {
    const token = JSON.parse(atob(raw.slice(7).replaceAll('-','+').replaceAll('_','/'))).access_token
    return typeof token === 'string' && /^[\w.-]{16,8192}$/.test(token) ? token : ''
  } catch { return '' }
}

async function teacher(r: Request, env: Bindings, read: Read = (url, init) => fetch(url, init)): Promise<Response> {
  const u = new URL(r.url)
  if (u.origin !== env.ORIGIN || u.pathname !== '/api/hts/teacher-summary' || u.search ||
      r.method !== 'GET' || (r.headers.has('sec-fetch-site') && r.headers.get('sec-fetch-site') !== 'same-origin')) return fail(404)
  const token = sessionToken(r, env.SUPABASE_URL)
  if (!token) return fail(401)
  const headers = { apikey: env.PUBLIC_KEY, Authorization: 'Bearer '+token }
  const request = (path: string, admin=false, count=false) => read(env.SUPABASE_URL + path,{
    headers: { ...(admin ? {apikey:env.SERVER_KEY, Authorization:'Bearer '+env.SERVER_KEY} : headers),
      ...(count ? {Prefer:'count=exact'} : {}), 'Cache-Control':'no-store' },
    method: count?'HEAD':'GET', redirect:'manual', signal:AbortSignal.timeout(5000),
  })
  async function rows<T>(path: string, admin=false): Promise<T[]> {
    const result=await request('/rest/v1/'+path,admin)
    if (!result.ok) throw Error('read')
    const range=result.headers.get('content-range')
    const data: T[]=await result.json()
    if (!Array.isArray(data) || (range && /\/\d+$/.test(range) && Number(range.split('/')[1])>data.length)) throw Error('partial')
    return data
  }
  try {
    const validation = await request('/auth/v1/user')
    if (!validation.ok) return fail(validation.status>=500 || validation.status===429 ? 503 : 401)
    const user: User = await validation.json()
    if (!uuid.test(user.id)) return fail(401)
    const me = 'user_id=eq.'+user.id
    const scope = 'tenant_id=eq.'+tenant
    const membership = await rows<Member>('tenant_users?select=role&'+me+'&'+scope+'&status=eq.active')
    if (membership.length!==1 || membership[0].role!=='teacher') return fail(403)
    // The authenticated identity and live membership above are mandatory for every service read.
    const [profiles, prefs, courses] = await Promise.all([
      rows<Profile>('profiles?select=full_name&id=eq.'+user.id,true),
      rows<{key:string;value:unknown}>('user_ui_state?select=key,value&'+me+'&key=in.(tours_enabled,tour:teacher-dashboard,checklist:teacher)'),
      rows<Course>('courses?select=course_id,title,status,assigned:course_teacher_assignments!course_teacher_assignments_course_id_fkey(),lessons(count),enrolled:enrollments(count)&'+scope+
        '&assigned.'+scope+'&assigned.teacher_id=eq.'+user.id+'&assigned.status=eq.active&enrolled.'+scope+
        '&or=(author_id.eq.'+user.id+',assigned.not.is.null)&order=created_at.desc',true)
    ])
    const ids = courses.map(c=>c.course_id)
    if (ids.length>500 || ids.some(id=>!Number.isSafeInteger(id))) return fail(503)
    const subset='course_id=in.('+ids.join(',')+')'
    const [activity, submissions] = await Promise.all([
      courses.some(c=>c.enrolled[0]?.count>0)
        ? rows<Activity>('enrollments?select=user_id,course_id,enrollment_date&'+scope+'&'+subset+'&order=enrollment_date.desc&limit=5',true) : [],
      ids.length ? request('/rest/v1/exam_submissions?select=submission_id,exams!inner(course_id)&'+scope+'&exams.'+subset,true,true) : null
    ])
    const count = submissions?.headers.get('content-range')?.split('/')[1]
    if (submissions && (!submissions.ok || !count || !/^\d+$/.test(count))) return fail(503)
    if (activity.some(a=>!ids.includes(a.course_id)||!uuid.test(a.user_id))) return fail(503)
    const people=activity.length ? await rows<Profile>('profiles?select=id,full_name&id=in.('+activity.map(a=>a.user_id).join(',')+')',true) : []
    const state = Object.fromEntries(prefs.map(p=>[p.key,p.value]))
    return Response.json({
      role:'teacher', name:profiles[0]?.full_name ?? '',
      checklist:state['checklist:teacher']!=='dismissed',
      tour:state.tours_enabled!==false && state['tour:teacher-dashboard']!=='completed',
      courses:courses.map(c=>({id:c.course_id,title:c.title,status:c.status,lessons:c.lessons[0].count,enrolled:c.enrolled[0].count})),
      activity:activity.map(a=>({course:a.course_id,at:a.enrollment_date,student:people.find(p=>p.id===a.user_id)?.full_name ?? ''})),
      submissions:Number(count??0)
    },{headers:safe})
  } catch { return fail(503) }
}
export default { fetch: (request:Request,env:Bindings) => teacher(request,env) }
