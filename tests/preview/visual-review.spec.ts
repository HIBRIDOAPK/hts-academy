import { test, expect, devices } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'

const base = process.env.E2E_TENANT_BASE_URL || 'http://code-academy.lvh.me:3000'
const db = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://invalid.invalid')
if (!['127.0.0.1', 'localhost', '[::1]'].includes(db.hostname) ||
    !['code-academy.lvh.me', 'localhost', '127.0.0.1'].includes(new URL(base).hostname)) {
  throw new Error('Visual review requires disposable local test fixtures')
}

test('capture Spanish application screens with synthetic accounts', async ({ browser }, info) => {
  const guest = await browser.newContext({ locale: 'es-PE' })
  const signIn = await guest.newPage()
  await signIn.goto(base + '/es')
  await expect(signIn.locator('input[type=email]')).toBeVisible()
  await expect(signIn.getByTestId('login-signup-link')).toHaveCount(0)
  await signIn.goto(base + '/es/auth/sign-up')
  await expect(signIn).toHaveURL(/\/es\/auth\/login$/)
  await expect(signIn.locator('input[type=email]')).toBeVisible()
  await signIn.screenshot({ path: info.outputPath('01-login.png'), fullPage: true })
  await guest.close()

  for (const role of [
    { email: 'creator@codeacademy.com', routes: [
      ['02-admin-panel', '/es/dashboard/admin'],
      ['03-admin-courses', '/es/dashboard/admin/courses'],
    ] },
    { email: 'alice@student.com', routes: [
      ['04-student-panel', '/es/dashboard/student'],
      ['05-student-courses', '/es/dashboard/student/courses'],
      ['06-student-certificates', '/es/dashboard/student/certificates'],
    ] },
  ]) {
    const ctx = await browser.newContext({ locale: 'es-PE' })
    try {
      const page = await ctx.newPage()
      await page.goto(base + '/es/auth/login')
      await page.locator('input[type=email]').fill(role.email)
      await page.locator('input[type=password]').fill('password123')
      await page.locator('button[type=submit]').click()
      await page.waitForURL(/dashboard/, { timeout: 20000 })
      for (const [name, route] of role.routes) {
        const response = await page.goto(base + route)
        expect(response?.status()).toBe(200)
        await expect(page).toHaveURL(new RegExp(route + '(?:[/?]|$)'))
        await expect(page.locator('body')).not.toContainText('Application error')
        if (name.endsWith('-courses')) {
          await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        }
        await page.screenshot({ path: info.outputPath(name + '.png'), fullPage: true })
      }
    } finally {
      await ctx.close()
    }
  }
})


test('private preview: mobile student and teacher role boundaries', async ({ browser }, info) => {
  test.setTimeout(120_000)
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceKey || !['127.0.0.1', 'localhost', '[::1]'].includes(db.hostname)) {
    throw new Error('Disposable local database is required')
  }
  // Existing synthetic student from the disposable seed gets a teacher membership
  // in the second school. No production accounts are involved.
  const fixture = createClient(db.toString(), serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { error } = await fixture.from('tenant_users').insert({
    tenant_id: '00000000-0000-0000-0000-000000000002',
    user_id: 'a1000000-0000-0000-0000-000000000001',
    role: 'teacher',
    status: 'active',
  })
  expect(error).toBeNull()

  const teacherContext = await browser.newContext({ locale: 'es-PE' })
  try {
    const page = await teacherContext.newPage()
    await page.goto(base + '/es/auth/login')
    await page.locator('input[type=email]').fill('student@e2etest.com')
    await page.locator('input[type=password]').fill('password123')
    await page.locator('button[type=submit]').click()
    await expect(page).toHaveURL(/\/dashboard\/teacher\/?$/, { timeout: 30000 })
    await expect(page.getByTestId('teacher-dashboard').filter({ visible: true })).toBeVisible()
    await page.screenshot({ path: info.outputPath('07-teacher-dashboard.png'), fullPage: true })
    await page.goto(base + '/es/dashboard/teacher/courses')
    await expect(page).toHaveURL(/\/dashboard\/teacher\/courses\/?$/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.screenshot({ path: info.outputPath('08-teacher-courses.png'), fullPage: true })
    await page.goto(base + '/es/dashboard/admin')
    await expect(page).toHaveURL(/\/dashboard\/teacher\/?$/)
  } finally {
    await teacherContext.close()
  }

  const studentContext = await browser.newContext({ ...devices['Pixel 5'], locale: 'es-PE' })
  try {
    const page = await studentContext.newPage()
    await page.goto(base + '/es/auth/login')
    await expect(page.locator('input[type=email]')).toBeVisible()
    await page.screenshot({ path: info.outputPath('09-mobile-login.png'), fullPage: true })
    await page.locator('input[type=email]').fill('alice@student.com')
    await page.locator('input[type=password]').fill('password123')
    await page.locator('button[type=submit]').click()
    await expect(page).toHaveURL(/\/dashboard\/student\/?$/, { timeout: 30000 })
    await page.screenshot({ path: info.outputPath('10-mobile-student.png'), fullPage: true })
    for (const route of ['/es/dashboard/admin', '/es/dashboard/teacher']) {
      await page.goto(base + route)
      await expect(page).toHaveURL(/\/dashboard\/student\/?$/)
    }
  } finally {
    await studentContext.close()
  }
})
