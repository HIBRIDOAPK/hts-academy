import { test, expect } from '@playwright/test'

const base = process.env.E2E_TENANT_BASE_URL || 'http://code-academy.lvh.me:3000'
const db = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://invalid.invalid')
if (!['127.0.0.1', 'localhost', '[::1]'].includes(db.hostname) ||
    !['code-academy.lvh.me', 'localhost', '127.0.0.1'].includes(new URL(base).hostname)) {
  throw new Error('Visual review requires disposable local test fixtures')
}

test('capture Spanish application screens with synthetic accounts', async ({ browser }, info) => {
  const guest = await browser.newContext({ locale: 'es-PE' })
  const signIn = await guest.newPage()
  await signIn.goto(base + '/es/auth/login')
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
