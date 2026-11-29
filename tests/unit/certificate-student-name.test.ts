import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const state = vi.hoisted(() => ({
  name: 'Ada Student',
  authenticated: true,
  access: true,
  rpcError: false,
  eligible: true,
  readError: false,
  existing: false,
  issued: false,
  calls: [] as Array<{ name: string; args: unknown }>,
  filters: [] as Array<[string, string, unknown]>,
  inserts: 0,
}))

vi.mock('@/lib/supabase/tenant', () => ({ getCurrentTenantId: async () => 'tenant-1' }))
vi.mock('@/lib/services/course-access', () => ({ hasCourseAccess: async () => state.access }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({
      data: { user: state.authenticated ? { id: 'student-1', email: 'student@example.com' } : null },
      error: null,
    }) },
    rpc: async (name: string, args: unknown) => {
      state.calls.push({ name, args })
      if (state.rpcError) return { data: null, error: { message: 'Database issuance failed' } }
      if (!state.eligible) return { data: { success: false, reason: 'Not eligible for certificate' }, error: null }
      state.issued = true
      return { data: { success: true, certificateId: 'cert-1', verificationCode: 'code-1' }, error: null }
    },
    from: (table: string) => {
      const certificate = () => ({
        certificate_id: 'cert-1',
        user_id: 'student-1',
        tenant_id: 'tenant-1',
        course_id: 7,
        credential_json: { credentialSubject: { name: state.name } },
      })
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => { state.filters.push([table, column, value]); return query },
        is: (column: string, value: unknown) => { state.filters.push([table, column, value]); return query },
        maybeSingle: async () => ({ data: table === 'certificates' && state.existing ? certificate() : null, error: null }),
        single: async () => {
          if (table === 'courses') return { data: { course_id: 7 }, error: null }
          if (table === 'certificates' && state.issued && !state.readError) return { data: certificate(), error: null }
          return { data: null, error: { message: 'Read failed' } }
        },
        insert: () => { state.inserts++; throw new Error('Direct certificate insertion is forbidden') },
      }
      return query
    },
  }),
}))

import { POST } from '@/app/api/certificates/generate/route'

beforeEach(() => {
  Object.assign(state, {
    name: 'Ada Student', authenticated: true, access: true, rpcError: false,
    eligible: true, readError: false, existing: false, issued: false,
    calls: [], filters: [], inserts: 0,
  })
})

async function generate(courseId: unknown = 7) {
  return POST(new NextRequest('http://localhost/api/certificates/generate', {
    method: 'POST', body: JSON.stringify({ courseId }), headers: { 'Content-Type': 'application/json' },
  }))
}

// These unit tests verify the API boundary, not the SQL name-selection logic.
// Database integration must separately verify full_name, missing/blank profile,
// eligibility, active enrollment and concurrent issuance against real fixtures.
describe('guarded certificate issuance API', () => {
  it('returns the name persisted by the database and reads back within user, course and tenant', async () => {
    const response = await generate()
    expect(response.status).toBe(200)
    expect((await response.json()).certificate.credential_json.credentialSubject.name).toBe('Ada Student')
    expect(state.calls).toEqual([{ name: 'issue_certificate_if_eligible', args: { p_user_id: 'student-1', p_course_id: 7 } }])
    expect(state.filters).toEqual(expect.arrayContaining([
      ['certificates', 'certificate_id', 'cert-1'],
      ['certificates', 'user_id', 'student-1'],
      ['certificates', 'course_id', 7],
      ['certificates', 'tenant_id', 'tenant-1'],
      ['certificates', 'revoked_at', null],
    ]))
    expect(state.inserts).toBe(0)
  })
  it('does not substitute the authenticated email for the persisted recipient name', async () => {
    state.name = 'ada-student'
    const response = await generate()
    expect(response.status).toBe(200)
    expect((await response.json()).certificate.credential_json.credentialSubject.name).toBe('ada-student')
  })
  it('fails closed when database issuance fails, including profile read errors', async () => {
    state.rpcError = true
    expect((await generate()).status).toBe(500)
    expect(state.issued).toBe(false)
    expect(state.inserts).toBe(0)
  })
  it('denies a student without course access before invoking issuance', async () => {
    state.access = false
    expect((await generate()).status).toBe(403)
    expect(state.calls).toHaveLength(0)
  })
  it('does not issue when the database denies academic eligibility', async () => {
    state.eligible = false
    expect((await generate()).status).toBe(400)
    expect(state.issued).toBe(false)
    expect(state.inserts).toBe(0)
  })
  it('requires authentication', async () => {
    state.authenticated = false
    expect((await generate()).status).toBe(401)
    expect(state.calls).toHaveLength(0)
  })
  it('rejects invalid course identifiers', async () => {
    expect((await generate(-1)).status).toBe(400)
    expect(state.calls).toHaveLength(0)
  })
  it('does not return a certificate when the protected readback fails', async () => {
    state.readError = true
    expect((await generate()).status).toBe(404)
    expect(state.inserts).toBe(0)
  })
  it('returns an existing valid certificate without issuing another', async () => {
    state.existing = true
    expect((await generate()).status).toBe(200)
    expect(state.calls).toHaveLength(0)
  })
})
