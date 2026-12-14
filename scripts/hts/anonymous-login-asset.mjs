const profiles = new Map([
  ['/es/auth/login', '/_hts-public/login-es.html'],
  ['/en/auth/login', '/_hts-public/login-en.html'],
])

function anonymousRead(request, url, protectedVersionHost) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null
  const cookies = request.headers.get('cookie')
  const onlyAccessCookies = protectedVersionHost && cookies?.split(';')
    .every(cookie => /^\s*CF_Authorization=/.test(cookie))
  if (url.search || (request.headers.has('cookie') && !onlyAccessCookies) || request.headers.has('authorization')
    || request.headers.has('rsc') || request.headers.has('next-router-state-tree')
    || request.headers.has('next-action')
    || (!protectedVersionHost && request.headers.has('cf-access-jwt-assertion'))) return null
  return true
}

export function anonymousLoginAsset(request, url, protectedVersionHost = false) {
  return anonymousRead(request, url, protectedVersionHost) ? profiles.get(url.pathname) ?? null : null
}

// Mirrors the proxy's signed-out response for exact dashboard entry points.
// No session, alternate host, API, mutation or RSC response is handled here.
export function signedOutDashboard(request, url) {
  if (!anonymousRead(request, url, false) || !request.headers.get('accept')?.includes('text/html')) return null
  const route = /^\/(es|en)(\/dashboard\/(?:admin|teacher|student))$/.exec(url.pathname)
  if (!route) return null
  const login = new URL('/' + route[1] + '/auth/login', url)
  login.searchParams.set('redirectTo', route[2])
  return new Response(null, { status: 307, headers: {
    Location: login.href, 'Cache-Control': 'private, no-store',
  } })
}
