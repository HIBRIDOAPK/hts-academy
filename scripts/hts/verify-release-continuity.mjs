import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { chromium } from 'playwright'
import { createClient } from '@supabase/supabase-js'

const origin = 'https://hts-academy-preview.megamarket-offcial.workers.dev'
const worker = 'hts-academy-preview'
const tenant = '00000000-0000-0000-0000-000000000001'
const [previous, next] = process.argv.slice(2)
const service = process.env.HTS_MEASURE_SERVICE_KEY
const access = process.env.HTS_MEASURE_ACCESS_TOKEN
assert(previous && next && previous !== next && [previous, next].every(id => /^[a-f0-9-]{36}$/i.test(id)))
assert(service && access, 'An authorized test session is required')

const db = createClient('https://yaygrlfqfkjamlvbdhjq.supabase.co', service, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const run = randomUUID().slice(0, 8)
const adminEmail = `hts-perf-${run}-admin@example.invalid`
const studentEmail = `hts-perf-${run}-activation@example.invalid`
const password = `${randomUUID()}A!a9`
const incidents = []
const browser = await chromium.launch()

function checked(result) {
  if (result.error) throw new Error(result.error.code ?? 'Supabase error')
  return result.data
}

async function session(isAdmin) {
  const context = await browser.newContext()
  if (isAdmin) await context.addCookies([{ name: 'CF_Authorization', value: access, url: origin, httpOnly: true, secure: true, sameSite: 'Lax' }])
  let version = previous
  await context.route(url => url.origin === origin, route => route.continue({ headers: {
    ...route.request().headers(),
    'Cloudflare-Workers-Version-Overrides': `${worker}="${version}"`,
  } }))
  const page = await context.newPage()
  page.setDefaultTimeout(18000)
  page.on('response', response => {
    const url = new URL(response.url())
    if (url.origin !== origin) return
    if (response.request().method() === 'POST') {
      console.log(JSON.stringify({ event: 'form-response', path: url.pathname, status: response.status(), version: version.slice(0, 8) }))
    }
    if (response.status() >= 500 || (response.status() === 404 && url.pathname.startsWith('/_next/static/'))) {
      incidents.push({ path: url.pathname, status: response.status() })
    }
  })
  return { page, select(id) { version = id } }
}

let phase = 'fixtures'
let adminId
try {
  const { user } = checked(await db.auth.admin.createUser({
    email: adminEmail, password, email_confirm: true, app_metadata: { tenant_id: tenant },
  }))
  adminId = user.id
  checked(await db.from('tenant_users').upsert({ tenant_id: tenant, user_id: adminId, role: 'admin', status: 'active' }, { onConflict: 'tenant_id,user_id' }))
  checked(await db.from('user_roles').delete().eq('user_id', adminId))
  checked(await db.from('user_roles').insert({ user_id: adminId, role: 'admin' }))

  phase = 'V12 admin session'
  const admin = await session(true)
  await admin.page.goto(`${origin}/es/auth/login`, { waitUntil: 'domcontentloaded' })
  const showPassword = admin.page.getByRole('button', { name: 'Show password' })
  const hidePassword = admin.page.getByRole('button', { name: 'Hide password' })
  for (let attempt = 0; attempt < 4 && !(await hidePassword.isVisible()); attempt++) {
    await showPassword.click()
    await hidePassword.waitFor({ timeout: 1500 }).catch(() => {})
  }
  await hidePassword.click()
  await admin.page.getByTestId('login-email').fill(adminEmail)
  await admin.page.getByTestId('login-password').fill(password)
  await admin.page.getByTestId('login-submit').click()
  await admin.page.getByTestId('admin-dashboard').waitFor()

  phase = 'open V12 student admission submitted after cutover'
  const applicant = await session(false)
  await applicant.page.goto(`${origin}/es/solicitud-estudiante`, { waitUntil: 'domcontentloaded' })
  const form = applicant.page.locator('main form')
  await form.locator('[name=name]').fill('HTS Synthetic Release QA')
  await form.locator('[name=email]').fill(studentEmail)
  await form.locator('[name=interest]').fill('Prueba técnica sintética')
  await form.locator('[name=consent]').check()
  applicant.select(next)
  await form.getByRole('button', { name: 'Enviar solicitud' }).click()
  await applicant.page.getByText(/solicitud ha quedado registrada/).waitFor()

  phase = 'open V12 admin session on candidate'
  admin.select(next)
  await admin.page.getByRole('link', { name: 'Solicitudes de admisión' }).click()
  const request = admin.page.locator('article', { hasText: studentEmail })
  await request.getByRole('button', { name: 'Aprobar', exact: true }).click()
  await request.locator('[name=verified_recipient]').check()
  await request.getByRole('button', { name: /Crear cuenta y enlace/ }).click()
  const activation = new URL(await request.getByRole('textbox', { name: 'Enlace privado de activación' }).inputValue())
  assert.equal(activation.origin, origin)
  assert.equal(activation.pathname, '/es/auth/activar-cuenta')
  assert(activation.hash.length > 0)

  phase = 'V12 activation form redeemed on candidate'
  applicant.select(previous)
  await applicant.page.goto(activation.href, { waitUntil: 'domcontentloaded' })
  await applicant.page.locator('input[name=password]').fill(password)
  await applicant.page.locator('input[name=confirmation]').fill(password)
  applicant.select(next)
  await applicant.page.getByRole('button', { name: 'Activar cuenta', exact: true }).click()
  await applicant.page.getByTestId('student-dashboard').waitFor()
  const [verified] = checked(await db.from('tenant_invitations').select('status').eq('tenant_id', tenant).eq('email', studentEmail))
  assert.equal(verified.status, 'accepted')

  phase = 'same activated session after rollback'
  applicant.select(previous)
  await applicant.page.getByRole('link', { name: /cursos/i }).filter({ visible: true }).first().click()
  await applicant.page.getByTestId('student-courses-page').waitFor()
  assert.equal(incidents.length, 0)
  console.log(JSON.stringify({ passed: true, candidate: next, admission: true, administratorSession: true, activation: true, rollbackSession: true }))
} catch (error) {
  console.log(JSON.stringify({ passed: false, phase, kind: error.name, incidents }))
  process.exitCode = 1
} finally {
  await browser.close()
  const errors = []
  const remove = async action => {
    const { error } = await action
    if (error) errors.push(error.code ?? 'unknown')
  }
  await remove(db.from('hts_admission_requests').delete().eq('tenant_id', tenant).eq('email', studentEmail))
  await remove(db.from('tenant_invitations').delete().eq('tenant_id', tenant).eq('email', studentEmail))
  const users = await db.auth.admin.listUsers({ page: 1, perPage: 1000 })
  if (users.error || users.data.users.length >= 1000) errors.push('lookup')
  else {
    const student = users.data.users.find(user => user.email === studentEmail)
    if (student) await remove(db.auth.admin.deleteUser(student.id))
  }
  if (adminId) await remove(db.auth.admin.deleteUser(adminId))
  console.log(JSON.stringify({ cleanup: errors.length === 0, errors }))
  if (errors.length) process.exitCode = 1
}
