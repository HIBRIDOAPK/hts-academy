const profiles = new Map([
  ['/es/auth/login', '/_hts-public/login-es.html'],
  ['/en/auth/login', '/_hts-public/login-en.html'],
])

export function anonymousLoginAsset(request, url, protectedVersionHost = false) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null
  const cookies = request.headers.get('cookie')
  const onlyAccessCookies = protectedVersionHost && cookies?.split(';')
    .every(cookie => /^\s*CF_Authorization=/.test(cookie))
  if (url.search || (request.headers.has('cookie') && !onlyAccessCookies) || request.headers.has('authorization')
    || request.headers.has('rsc') || request.headers.has('next-router-state-tree')
    || request.headers.has('next-action')
    || (!protectedVersionHost && request.headers.has('cf-access-jwt-assertion'))) return null
  return profiles.get(url.pathname) ?? null
}
