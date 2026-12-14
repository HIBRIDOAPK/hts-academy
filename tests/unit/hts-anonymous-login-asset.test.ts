import { describe, expect, it } from 'vitest'
import { anonymousLoginAsset, signedOutDashboard } from '../../scripts/hts/anonymous-login-asset.mjs'

function select(path: string, init?: RequestInit) {
  const url = new URL(path, 'https://hts-academy-preview.megamarket-offcial.workers.dev')
  return anonymousLoginAsset(new Request(url, init), url)
}

describe('HTS public login assets', () => {
  it('selects complete documents for anonymous GET and HEAD only', () => {
    expect(select('/es/auth/login')).toBe('/_hts-public/login-es.html')
    expect(select('/en/auth/login', { method: 'HEAD' })).toBe('/_hts-public/login-en.html')
    expect(select('/es/auth/login', { method: 'POST' })).toBeNull()
    expect(select('/es/dashboard/student')).toBeNull()
    expect(select('/es/auth/login/')).toBeNull()
    expect(select('/es/auth/login?next=/es/catalogo')).toBeNull()
  })

  it.each(['cookie', 'authorization', 'rsc', 'next-router-state-tree', 'next-action', 'cf-access-jwt-assertion'])(
    'leaves %s requests to the existing app',
    header => expect(select('/es/auth/login', { headers: { [header]: 'value' } })).toBeNull(),
  )

  it('treats Access-only cookies on an isolated version as separate from HTS sessions', () => {
    const url = new URL('https://1234abcd-hts-academy-preview.megamarket-offcial.workers.dev/es/auth/login')
    const headers = { cookie: 'CF_Authorization=opaque', 'cf-access-jwt-assertion': 'opaque' }
    expect(anonymousLoginAsset(new Request(url, { headers }), url, true)).toBe('/_hts-public/login-es.html')
    expect(anonymousLoginAsset(new Request(url, { headers }), url)).toBeNull()
    expect(anonymousLoginAsset(new Request(url, { headers: { ...headers, rsc: '1' } }), url, true)).toBeNull()
    expect(anonymousLoginAsset(new Request(url, {
      headers: { ...headers, cookie: headers.cookie + '; sb-project-auth-token=opaque' },
    }), url, true)).toBeNull()
  })
})

describe('signed-out dashboard entry', () => {
  const base = 'https://hts-academy-preview.megamarket-offcial.workers.dev'
  function check(path: string, headers = {}, method = 'GET') {
    const url = new URL(path, base)
    return signedOutDashboard(new Request(url, { method, headers: {accept: 'text/html', ...headers} }), url)
  }
  it.each(['admin', 'teacher', 'student'])('returns a fixed local sign-in for %s', role => {
    const response = check('/es/dashboard/' + role)
    expect(response?.status).toBe(307)
    expect(response?.headers.get('cache-control')).toBe('private, no-store')
    const destination = new URL(response!.headers.get('location')!)
    expect(destination.origin + destination.pathname).toBe(base + '/es/auth/login')
    expect(destination.searchParams.get('redirectTo')).toBe('/dashboard/' + role)
  })
  it('keeps active or ambiguous requests on the normal path', () => {
    const path = '/es/dashboard/student'
    for (const name of ['cookie','authorization','rsc','next-action','next-router-state-tree','cf-access-jwt-assertion']) {
      expect(check(path, {[name]:'value'})).toBeNull()
    }
    expect(check(path + '?next=elsewhere')).toBeNull()
    expect(check(path + '/courses')).toBeNull()
    expect(check(path, {}, 'POST')).toBeNull()
    expect(check(path, {accept:'application/json'})).toBeNull()
  })
})
