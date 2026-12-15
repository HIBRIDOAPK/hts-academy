// Read-only pilot. Mount only on a fixed HTS host, never on a tenant-selected domain.
// No SDK, Next, database credentials or privileged actions in the browser.
const tenant = '00000000-0000-0000-0000-000000000001'
export type Bindings = {
  ORIGIN: string
  SUPABASE_URL: string
  PUBLIC_KEY: string
  SERVER_KEY: string
}
type User = { id: string; user_metadata?: {full_name?:unknown} }
type Member = { role: string }
export type Read = typeof fetch
export const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
export const safe = {
  'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex', 'Cross-Origin-Resource-Policy': 'same-origin',
  Vary: 'Cookie, Authorization',
}
export const fail = (status: number) => new Response(null, {status, headers: safe})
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

type Role = 'teacher' | 'student' | 'admin'
export async function authorize(r: Request, env: Bindings, role: Role, read: Read = (url, init) => fetch(url, init)) {
  const u = new URL(r.url)
  if (u.origin !== env.ORIGIN || u.pathname !== '/api/hts/'+role+'-summary' || u.search ||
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
    if (membership.length!==1 || membership[0].role!==role) return fail(403)
    const selfRows = <T>(path:string) => rows<T>(path)
    async function selfCount(path:string){
      const result=await request('/rest/v1/'+path,false,true)
      const n=result.headers.get('content-range')?.split('/')[1]
      if (!result.ok || !n || !/^\d+$/.test(n)) throw Error('count')
      return Number(n)
    }
    const access={user, me, scope, selfRows, selfCount}
    // Only the teacher module may perform server reads after checking membership.
    if(role==='teacher') return {...access,role,rows,request} as const
    return {...access,role} as const
  } catch { return fail(503) }
}
