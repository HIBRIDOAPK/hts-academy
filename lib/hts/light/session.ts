export function sessionToken(r: Request, db: string): string {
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
