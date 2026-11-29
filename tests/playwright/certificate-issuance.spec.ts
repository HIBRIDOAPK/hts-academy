import { test, expect } from './utils/test'
import { createClient } from '@supabase/supabase-js'
import { writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { TENANT_BASE as BASE_URL } from './utils/constants'

const STUDENT_EMAIL = 'alice@student.com'
const STUDENT_PASSWORD = 'password123'
const COURSE_ID = 2001
const LAST_LESSON_ID = 2008
const COURSE_TITLE = 'Python for Beginners'
const STUDENT_ID = 'a1000000-0000-0000-0000-000000000004'
const TENANT_ID = '00000000-0000-0000-0000-000000000002'

function requireLocalFixtures() {
  // This scenario mutates seeded lesson completion. Never run against production.
  const db = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://invalid.invalid')
  const app = new URL(BASE_URL)
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(db.hostname) ||
      !(app.hostname === 'localhost' || app.hostname === '127.0.0.1' ||
        app.hostname === 'lvh.me' || app.hostname.endsWith('.lvh.me'))) {
    throw new Error('Certificate E2E requires the local seeded Supabase and application')
  }
}

test.describe('Certificate Issuance E2E', () => {
  test('eligible student receives a verifiable certificate and PDF', async ({ page, browser }, testInfo) => {
    test.setTimeout(90_000)
    requireLocalFixtures()

    // Prepare the prerequisite academic records in the disposable local database.
    // This is not a test of exam grading; that requires its own E2E scenario.
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!key) throw new Error('Missing local service role key')
    const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false, autoRefreshToken: false } })
    const checked = <T,>(result: { data: T; error: { message: string } | null }): T => {
      if (result.error) throw new Error(result.error.message)
      return result.data
    }
    const existingTemplate = checked(await admin.from('certificate_templates').select('template_id').eq('course_id', COURSE_ID).eq('tenant_id', TENANT_ID).eq('is_active', true).limit(1).maybeSingle())
    if (!existingTemplate) checked(await admin.from('certificate_templates').insert({ course_id: COURSE_ID, tenant_id: TENANT_ID, template_name: 'E2E certificate', issuer_name: 'Code Academy', min_lesson_completion_pct: 100, min_exam_pass_score: 70, requires_all_exams: true }))
    const submission = checked(await admin.from('exam_submissions').select('submission_id').eq('exam_id', 2001).eq('student_id', STUDENT_ID).limit(1).maybeSingle())
      || checked(await admin.from('exam_submissions').insert({ exam_id: 2001, student_id: STUDENT_ID, tenant_id: TENANT_ID, score: 95 }).select('submission_id').single())
    if (!submission) throw new Error('Missing exam fixture')
    const score = checked(await admin.from('exam_scores').select('score_id').eq('submission_id', submission.submission_id).limit(1).maybeSingle())
    if (score) checked(await admin.from('exam_scores').update({ score: 95 }).eq('score_id', score.score_id))
    else checked(await admin.from('exam_scores').insert({ submission_id: submission.submission_id, student_id: STUDENT_ID, exam_id: 2001, score: 95 }))
    const lessons = checked(await admin.from('lessons').select('id').eq('course_id', COURSE_ID).eq('status', 'published')) || []
    for (const lesson of lessons.filter(l => l.id !== LAST_LESSON_ID)) {
      const done = checked(await admin.from('lesson_completions').select('id').eq('lesson_id', lesson.id).eq('user_id', STUDENT_ID).limit(1).maybeSingle())
      if (!done) checked(await admin.from('lesson_completions').insert({ lesson_id: lesson.id, user_id: STUDENT_ID }))
    }

    await page.goto(`${BASE_URL}/en/auth/login`)
    await page.fill('input[type="email"]', STUDENT_EMAIL)
    await page.fill('input[type="password"]', STUDENT_PASSWORD)
    await page.click('button[type="submit"]')
    await page.waitForURL(/dashboard/, { timeout: 15_000 })

    await page.goto(`${BASE_URL}/en/dashboard/student/courses/${COURSE_ID}/lessons/${LAST_LESSON_ID}`)
    await expect(page.locator('body')).toContainText('Modules and Project Structure')
    const complete = page.getByTestId('lesson-complete-toggle')
    await expect(complete).toBeVisible()
    const text = (await complete.textContent())?.toLowerCase() || ''
    if (!text.includes('completed') && !text.includes('done')) {
      await complete.click()
    }

    // An eligible fixture must return the persisted certificate, whether the
    // completion trigger already issued it or the guarded API issues it now.
    let certificate: { certificate_id: string; verification_code: string; course_id: number;
      credential_json: { credentialSubject: { name: string } } } | undefined
    await expect.poll(async () => {
      const result = await page.request.post(`${BASE_URL}/api/certificates/generate`, { data: { courseId: COURSE_ID } })
      if (result.ok()) certificate = (await result.json()).certificate
      return result.status()
    }, { timeout: 15_000 }).toBe(200)
    expect(certificate).toBeDefined()
    const cert = certificate!
    expect(cert.course_id).toBe(COURSE_ID)
    expect(cert.certificate_id).toBeTruthy()
    expect(cert.verification_code).toBeTruthy()
    expect(cert.credential_json.credentialSubject.name).toBe('Alice Student')
    expect(cert.credential_json.credentialSubject.name).not.toContain('@')

    // Repeated issuance must return the same certificate.
    const repeat = await page.request.post(`${BASE_URL}/api/certificates/generate`, { data: { courseId: COURSE_ID } })
    expect(repeat.status()).toBe(200)
    expect((await repeat.json()).certificate.certificate_id).toBe(cert.certificate_id)

    await page.goto(`${BASE_URL}/en/dashboard/student/certificates`)
    await expect(page.locator('body')).toContainText(COURSE_TITLE)
    await page.screenshot({ path: testInfo.outputPath('certificates-page.png') })

    const pdf = await page.request.get(`${BASE_URL}/api/certificates/${cert.certificate_id}?format=pdf`)
    expect(pdf.status()).toBe(200)
    expect(pdf.headers()['content-type']).toContain('application/pdf')
    const pdfBytes = await pdf.body()
    expect(pdfBytes.subarray(0, 5).toString()).toBe('%PDF-')
    const pdfPath = testInfo.outputPath('certificate.pdf')
    await writeFile(pdfPath, pdfBytes)
    // Read the physical QR from the rendered PDF; do not merely inspect an image marker.
    const pngPrefix = testInfo.outputPath('certificate-render')
    execFileSync('pdftoppm', ['-f', '1', '-l', '1', '-r', '250', '-png', '-singlefile', pdfPath, pngPrefix])
    const qr = execFileSync('zbarimg', ['--quiet', '--raw', `${pngPrefix}.png`], { encoding: 'utf8' }).trim()
    const expectedOrigin = (process.env.NEXT_PUBLIC_APP_URL || BASE_URL).replace(/\/$/, '')
    expect(qr).toBe(`${expectedOrigin}/verify/${encodeURIComponent(cert.verification_code)}`)

    const guest = await browser.newContext()
    try {
      const publicPage = await guest.newPage()
      await publicPage.goto(`${BASE_URL}/en/verify/${encodeURIComponent(cert.verification_code)}`)
      await expect(publicPage.locator('body')).toContainText(cert.credential_json.credentialSubject.name)
      await expect(publicPage.locator('body')).toContainText(COURSE_TITLE)
      await publicPage.screenshot({ path: testInfo.outputPath('certificate-verify.png') })
      const denied = await guest.request.post(`${BASE_URL}/api/certificates/generate`, { data: { courseId: COURSE_ID } })
      expect(denied.status()).toBe(401)
      const apiUrl = `${BASE_URL}/api/certificates/verify/${encodeURIComponent(cert.verification_code)}`
      const viewUrl = `${BASE_URL}/api/certificates/view/${encodeURIComponent(cert.verification_code)}`
      const valid = await guest.request.get(apiUrl)
      expect(valid.status()).toBe(200)
      expect(await valid.json()).toMatchObject({ found: true, valid: true, certificate: { user_name: 'Alice Student' } })
      expect((await guest.request.get(viewUrl)).status()).toBe(200)
      const invalid = await guest.request.get(`${BASE_URL}/api/certificates/verify/INVALID-HTS-NOT-FOUND`)
      expect(invalid.status()).toBe(404)
      await publicPage.goto(qr)
      await expect(publicPage.locator('body')).toContainText('Alice Student')

      // Exercise actual state changes only in the disposable database.
      checked(await admin.from('certificates').update({ expires_at: '2000-01-01T00:00:00Z' }).eq('certificate_id', cert.certificate_id))
      const expired = await guest.request.get(apiUrl)
      expect(await expired.json()).toMatchObject({ found: true, valid: false, expired: true })
      expect((await guest.request.get(viewUrl)).status()).toBe(410)
      expect((await page.request.get(`${BASE_URL}/api/certificates/${cert.certificate_id}?format=pdf`)).status()).toBe(410)
      await publicPage.goto(`${BASE_URL}/en/verify/${encodeURIComponent(cert.verification_code)}`)
      await expect(publicPage.getByText('Certificate Expired', { exact: true })).toBeVisible()

      checked(await admin.from('certificates').update({ expires_at: null }).eq('certificate_id', cert.certificate_id))
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY!
      const localUser = async (email: string) => {
        const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
        const login = await client.auth.signInWithPassword({ email, password: 'password123' })
        if (login.error) throw login.error
        return { client, id: login.data.user!.id }
      }
      const student = await localUser(STUDENT_EMAIL)
      const owner = await localUser('creator@codeacademy.com')
      const other = await localUser('owner@e2etest.com')
      const revoke = (actor: { client: typeof student.client; id: string }) =>
        actor.client.from('certificates').update({ revoked_at: new Date().toISOString(), revoked_by: actor.id, revoke_reason: 'E2E revocation' }).eq('certificate_id', cert.certificate_id).select('certificate_id')
      for (const actor of [student, other]) {
        const result = await revoke(actor)
        expect(result.error || result.data?.length === 0).toBeTruthy()
      }
      // A teacher in the same tenant is not an administrator.
      checked(await admin.from('tenant_users').update({ role: 'teacher' }).eq('user_id', owner.id).eq('tenant_id', TENANT_ID))
      try {
        const result = await revoke(owner)
        expect(result.error || result.data?.length === 0).toBeTruthy()
      } finally {
        checked(await admin.from('tenant_users').update({ role: 'admin' }).eq('user_id', owner.id).eq('tenant_id', TENANT_ID))
      }
      const immutable = await owner.client.from('certificates').update({ verification_code: 'invalid-change' }).eq('certificate_id', cert.certificate_id)
      expect(immutable.error).toBeTruthy()
      const changed = await revoke(owner)
      expect(changed.error).toBeNull()
      expect(changed.data).toHaveLength(1)
      const cannotUndo = await owner.client.from('certificates').update({ revoked_at: null }).eq('certificate_id', cert.certificate_id).select('certificate_id')
      expect(cannotUndo.error || cannotUndo.data?.length === 0).toBeTruthy()
      const revoked = await guest.request.get(apiUrl)
      expect(await revoked.json()).toMatchObject({ found: true, valid: false, revoked: true })
      expect((await guest.request.get(viewUrl)).status()).toBe(410)
      expect((await page.request.get(`${BASE_URL}/api/certificates/${cert.certificate_id}?format=pdf`)).status()).toBe(410)
      await publicPage.goto(`${BASE_URL}/en/verify/${encodeURIComponent(cert.verification_code)}`)
      await expect(publicPage.getByText('Certificate Revoked', { exact: true })).toBeVisible()
    } finally {
      await guest.close()
    }
  })
})
