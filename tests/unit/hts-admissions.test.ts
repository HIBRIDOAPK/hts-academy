import { afterEach, describe, expect, it, vi } from 'vitest'
import { admissionsEnabled, parseAdmission, parseDecision } from '@/lib/hts/admissions'

function form() {
  const data = new FormData()
  data.set('name', 'Sample Student')
  data.set('email', ' TEST@EXAMPLE.test ')
  data.set('interest', 'CCTV')
  data.set('consent', 'yes')
  return data
}
afterEach(() => vi.unstubAllEnvs())

describe('HTS admissions', () => {
  it('fails closed without explicit enablement', () => {
    vi.stubEnv('HTS_PRIVATE_PREVIEW', 'true')
    vi.stubEnv('HTS_ADMISSIONS_ENABLED', 'false')
    expect(admissionsEnabled()).toBe(false)
    vi.stubEnv('HTS_ADMISSIONS_ENABLED', 'true')
    expect(admissionsEnabled()).toBe(true)
    vi.stubEnv('HTS_PRIVATE_PREVIEW', 'false')
    expect(admissionsEnabled()).toBe(false)
  })
  it('normalizes email and uses the server role, not submitted roles', () => {
    const data = form()
    data.set('role', 'admin')
    expect(parseAdmission(data, 'teacher')).toMatchObject({ role: 'teacher', email: 'test@example.test' })
  })
  it.each(['name','email','interest','consent'])('rejects missing %s', (key) => {
    const data = form()
    data.delete(key)
    expect(parseAdmission(data, 'student')).toBeNull()
  })
  it('rejects a honeypot submission', () => {
    const data = form()
    data.set('website','spam')
    expect(parseAdmission(data, 'student')).toBeNull()
  })
  it('rejects oversized values and invalid email', () => {
    const data = form()
    data.set('experience', 'x'.repeat(2001))
    expect(parseAdmission(data, 'student')).toBeNull()
    data.set('experience','')
    data.set('email','invalid')
    expect(parseAdmission(data,'student')).toBeNull()
  })
  it('only accepts valid IDs and administrative decisions', () => {
    const data = new FormData()
    data.set('id','00000000-0000-0000-0000-000000000001')
    data.set('decision','approved')
    expect(parseDecision(data)).toEqual({ id:'00000000-0000-0000-0000-000000000001', decision:'approved' })
    data.set('decision','admin')
    expect(parseDecision(data)).toBeNull()
    data.set('id','invalid')
    data.set('decision','rejected')
    expect(parseDecision(data)).toBeNull()
  })
})
