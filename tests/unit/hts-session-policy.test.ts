import { afterEach, describe, expect, it, vi } from 'vitest'
import { rememberSeconds, sessionOptions } from '@/lib/hts/session-policy'
import { htsLoginTarget } from '@/lib/hts/login-target'

afterEach(() => vi.unstubAllEnvs())

describe('HTS session storage', () => {
  const original = { maxAge: 40000000, expires: new Date(), path: '/', sameSite: 'lax' as const }
  it('preserves other deployments', () => {
    vi.stubEnv('HTS_PRIVATE_PREVIEW', 'false')
    expect(sessionOptions(original)).toBe(original)
  })
  it('defaults to browser session and preserves deletion', () => {
    vi.stubEnv('HTS_PRIVATE_PREVIEW', 'true')
    for (const marker of [undefined, 'invalid', '0', '99999999999999']) {
      expect(sessionOptions(original, marker)).toEqual({ path: '/', sameSite: 'lax' })
    }
    expect(sessionOptions({maxAge:0}, '30000', 1000)).toEqual({ maxAge: 0 })
  })
  it('does not slide a 30-day window on refresh', () => {
    vi.stubEnv('HTS_PRIVATE_PREVIEW', 'true')
    const until = String(rememberSeconds * 1000)
    expect(sessionOptions(original, until, 0).maxAge).toBe(rememberSeconds)
    expect(sessionOptions(original, until, 9000).maxAge).toBe(rememberSeconds - 9)
  })
})
describe('HTS dashboard destinations', () => {
  it('avoids Access for regular users and login loops', () => {
    for (const target of ['/es/dashboard/admin','/dashboard/admin','/dashboard/student/../admin','//a.test','/es/auth/login','/dashboard/student/%252fadmin']) {
      expect(htsLoginTarget(target,'student','es')).toBe('/es/dashboard/student')
    }
    expect(htsLoginTarget('/dashboard/teacher/courses?tab=a','teacher','es')).toBe('/es/dashboard/teacher/courses?tab=a')
    expect(htsLoginTarget('/dashboard/admin','admin','es')).toBe('/es/dashboard/admin')
    expect(htsLoginTarget('/dashboard/admin',null,'es')).toBe('/es/dashboard')
  })
})
