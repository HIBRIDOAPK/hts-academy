import { afterEach, describe, expect, it, vi } from 'vitest'
import { cookieDomainForHost } from '@/lib/tenant/cookie-domain'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('cookieDomainForHost', () => {
  it('keeps the private Worker cookie bound to its exact host', () => {
    const worker = 'hts-academy-preview.megamarket-offcial.workers.dev'
    vi.stubEnv('NEXT_PUBLIC_PLATFORM_DOMAIN', worker)
    expect(cookieDomainForHost(worker)).toBeUndefined()
    expect(cookieDomainForHost(undefined)).toBeUndefined()
  })

  it('shares sessions across ordinary academy subdomains', () => {
    vi.stubEnv('NEXT_PUBLIC_PLATFORM_DOMAIN', 'example.com')
    expect(cookieDomainForHost('course.example.com')).toBe('.example.com')
    expect(cookieDomainForHost('academy.example.net')).toBeUndefined()
  })
})
