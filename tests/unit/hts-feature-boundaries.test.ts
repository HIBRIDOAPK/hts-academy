import { describe, expect, it } from 'vitest'
import { htsDisabledPath, institutionFeatureFlags } from '@/lib/hts/features'

describe('HTS institutional feature boundaries', () => {
  it('disables inherited teacher and student modules in the private deployment', () => {
    expect(institutionFeatureFlags(true)).toMatchObject({
      challenges: false,
      groups: false,
      community: false,
      advancedGamification: false,
      teacherRevenue: false,
      promptTemplates: false,
      teacherApiTokens: false,
      ai: false,
      stripe: false,
      crypto: false,
    })
  })

  it.each([
    '/es/dashboard/teacher/revenue',
    '/dashboard/teacher/templates/123',
    '/dashboard/teacher/api-tokens',
    '/dashboard/teacher/courses/1/community',
    '/dashboard/student/store',
    '/dashboard/student/challenges',
    '/dashboard/student/groups/abc',
    '/en/dashboard/student/community',
  ])('blocks direct page access to %s', (path) => {
    expect(htsDisabledPath(path)).toBe('page')
  })

  it.each([
    '/api/teacher/templates',
    '/api/challenges/manage',
    '/api/community/new-posts',
    '/api/reto/realtime/token',
    '/api/stripe/connect',
    '/api/chat/course-architect',
    '/api/payments/solana/verify',
  ])('blocks direct API access to %s', (path) => {
    expect(htsDisabledPath(path)).toBe('api')
  })

  it('does not classify legitimate academic or administrative paths', () => {
    expect(htsDisabledPath('/es/dashboard/teacher/courses/1')).toBeNull()
    expect(htsDisabledPath('/es/dashboard/student/certificates')).toBeNull()
    expect(htsDisabledPath('/es/dashboard/admin/revenue')).toBeNull()
    expect(htsDisabledPath('/api/certificates/issue')).toBeNull()
  })
})
