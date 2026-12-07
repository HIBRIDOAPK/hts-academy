const profiles = new Map([
  ['/es/auth/login', '/_hts-public/login-es.html'],
  ['/en/auth/login', '/_hts-public/login-en.html'],
])

export function anonymousLoginAsset(request, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null
  if (url.search || request.headers.has('cookie') || request.headers.has('authorization')
    || request.headers.has('rsc') || request.headers.has('next-router-state-tree')
    || request.headers.has('next-action') || request.headers.has('cf-access-jwt-assertion')) return null
  return profiles.get(url.pathname) ?? null
}
