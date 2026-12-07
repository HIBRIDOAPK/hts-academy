import { randomUUID } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright'

const base = new URL(process.env.HTS_MEASURE_URL ?? 'https://hts-academy-preview.megamarket-offcial.workers.dev')
const tenant = '00000000-0000-0000-0000-000000000001'
const url = 'https://yaygrlfqfkjamlvbdhjq.supabase.co'
const serviceKey = process.env.HTS_MEASURE_SERVICE_KEY
const accessToken = process.env.HTS_MEASURE_ACCESS_TOKEN
const fixtureIds = []
const loadTargets = []
let failed = false
const versions = process.env.HTS_MEASURE_VERSIONS?.split(',').filter(Boolean) ?? ['']
const viewports = process.env.HTS_MEASURE_VIEWPORTS?.split(',') ?? ['desktop', 'mobile']
const worker = 'hts-academy-preview'
const productionHost = 'hts-academy-preview.megamarket-offcial.workers.dev'
const isVersionHost = /^[a-z0-9-]+-hts-academy-preview\.megamarket-offcial\.workers\.dev$/.test(base.hostname)
const checked = ({ data, error }, label) => {
  if (error) throw new Error(label + ': ' + error.code)
  return data
}
if (!serviceKey || !(base.hostname === productionHost || isVersionHost || base.hostname === '127.0.0.1')) {
  throw new Error('Requires the authorized HTS project and its private preview')
}
if (isVersionHost && (base.protocol !== 'https:' || !accessToken)) throw new Error('A protected version URL requires a scoped Access session')
if (versions.some(id => id && !/^[0-9a-f-]{36}$/i.test(id))) throw new Error('Invalid Worker version ID')
if (viewports.some(viewport => !['desktop', 'mobile'].includes(viewport))) throw new Error('Invalid test viewport')
const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
const password = randomUUID() + 'Aa!9'
const runId = randomUUID().slice(0, 8)
async function account(role) {
  const email = 'hts-perf-' + runId + '-' + role + '@example.invalid'
  const { user } = checked(await db.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { full_name: 'HTS Performance QA' },
    app_metadata: { tenant_id: tenant }
  }), 'create ' + role)
  fixtureIds.push(user.id)
  checked(await db.from('tenant_users').upsert({ tenant_id: tenant, user_id: user.id, role, status: 'active' }, { onConflict: 'tenant_id,user_id' }), 'membership')
  if (role !== 'student') {
    checked(await db.from('user_roles').delete().eq('user_id', user.id), 'remove synthetic default role')
    checked(await db.from('user_roles').insert({ user_id: user.id, role }), 'set synthetic role')
  }
  return { id: user.id, email }
}

async function measure(page, label, action, ready) {
  const requests = []
  const httpErrors = []
  const pageErrors = []
  const addRequest = request => requests.push(request.resourceType())
  const addResponse = response => { if (response.status() >= 500) httpErrors.push(response.status()) }
  const addError = error => pageErrors.push(error.name)
  page.on('request', addRequest)
  page.on('response', addResponse)
  page.on('pageerror', addError)
  try {
    const before = await page.evaluate(() => performance.timeOrigin).catch(() => null)
    const start = performance.now()
    await action()
    await ready()
    const readyMs = Math.round(performance.now() - start)
    await page.waitForTimeout(350)
    const browser = await page.evaluate(() => {
      const entry = performance.getEntriesByType('navigation')[0]
      const resources = performance.getEntriesByType('resource')
      const bytes = resources.filter(resource => resource.initiatorType === 'script' || resource.name.includes('/_next/static/')).reduce((sum, resource) => sum + resource.transferSize, 0)
      return { timeOrigin: performance.timeOrigin, ttfbMs: Math.round(entry?.responseStart ?? 0), fcpMs: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0), assetBytes: bytes }
    })
    const { timeOrigin, ...timing } = browser
    const result = { label, readyMs, replacedDocument: before !== timeOrigin, requests: requests.length, documents: requests.filter(type => type === 'document').length, httpErrors, pageErrors, ...timing }
    if (httpErrors.length || pageErrors.length) failed = true
    console.log(JSON.stringify(result))
    return result
  } finally {
    page.off('request', addRequest)
    page.off('response', addResponse)
    page.off('pageerror', addError)
  }
}

const browser = await chromium.launch({ headless: true })
try {
  const course = checked(await db.from('courses').select('course_id,title').eq('tenant_id', tenant).eq('status', 'draft').is('deleted_at', null).order('course_id').limit(1).single(), 'draft course')
  for (const role of (process.env.HTS_MEASURE_ROLES ?? 'teacher,student,admin').split(',')) {
    const user = await account(role)
    if (role === 'teacher') {
      checked(await db.from('course_teacher_assignments').insert({ tenant_id: tenant, teacher_id: user.id, course_id: course.course_id, status: 'active' }), 'temporary teacher assignment')
    }
    const scenarios = versions.flatMap(version => viewports.map(viewport => ({ version, mobile: viewport === 'mobile' })))
    for (const { version, mobile } of scenarios) {
      const context = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {})
      if (accessToken && (isVersionHost || (role === 'admin' && base.hostname === productionHost))) {
        await context.addCookies([{ name: 'CF_Authorization', value: accessToken, url: base.origin, httpOnly: true, secure: true, sameSite: 'Lax' }])
      }
      const versionHeaders = version ? { 'Cloudflare-Workers-Version-Overrides': worker + '="' + version + '"' } : {}
      if (version) await context.route(url => url.origin === base.origin, route => route.continue({
        headers: { ...route.request().headers(), ...versionHeaders },
      }))
      const page = await context.newPage()
      page.setDefaultTimeout(12000)
      const authStatuses = []
      page.on('response', response => {
        if (response.url().startsWith(url + '/auth/v1/token')) authStatuses.push(response.status())
      })
      const prefix = (version ? version.slice(0, 8) + '/' : '') + role + (mobile ? '/mobile' : '/desktop')
      const activate = locator => mobile ? locator.tap() : locator.click()
      let stage = 'login'
      try {
        await measure(page, prefix + '/login-page', () => page.goto(new URL('/es/auth/login', base).href, { waitUntil: 'domcontentloaded' }), () => page.getByTestId('login-submit').waitFor())
        // The HTML form is visible before React attaches event handlers.
        // Confirm hydration with a harmless interaction before entering a password.
        await page.waitForLoadState('load')
        const showPassword = page.getByRole('button', { name: 'Show password' })
        const hidePassword = page.getByRole('button', { name: 'Hide password' })
        for (let attempt = 0; attempt < 3 && await showPassword.isVisible(); attempt++) {
          await showPassword.click()
          await hidePassword.waitFor({ timeout: 1000 }).catch(() => {})
        }
        await hidePassword.click()
        await page.getByTestId('login-email').fill(user.email)
        await page.getByTestId('login-password').fill(password)
        await measure(page, prefix + '/first-dashboard', () => page.getByTestId('login-submit').click(), () => page.getByTestId(role + '-dashboard').waitFor())
        if (!mobile && role !== 'admin' && process.env.HTS_MEASURE_LOAD === '1') {
          const cookies = await context.cookies(base.href)
          loadTargets.push({ role, version, versionHeaders, cookie: cookies
            .filter(cookie => cookie.name.startsWith('sb-') || (isVersionHost && cookie.name === 'CF_Authorization'))
            .map(cookie => cookie.name + '=' + cookie.value).join('; ') })
        }
        stage = 'course-list'
        const mobileSidebar = page.locator('[data-sidebar="sidebar"][data-mobile="true"]')
        if (mobile) {
          await activate(page.locator('[data-sidebar="trigger"]'))
          await mobileSidebar.waitFor()
        }
        const menu = mobile ? mobileSidebar : page
        const link = menu.locator('a[href="/es/dashboard/' + role + '/courses"]').filter({ visible: true }).first()
        const courseList = { teacher: 'teacher-courses-list', student: 'student-courses-page', admin: 'admin-courses-page' }
        await measure(page, prefix + '/course-list', () => activate(link), () => page.getByTestId(courseList[role]).waitFor())
        if (mobile) {
          const closed = !await mobileSidebar.isVisible()
          console.log(JSON.stringify({ label: prefix + '/course-list-menu', closed }))
          if (!closed) await page.keyboard.press('Escape')
        }
        if (role === 'teacher') {
          stage = 'course-detail'
          const path = '/dashboard/teacher/courses/' + course.course_id
          const detail = page.locator('a[href="' + path + '"], a[href="/es' + path + '"]').filter({ visible: true }).first()
          await measure(page, prefix + '/course-detail', () => activate(detail), () => page.getByRole('heading', { name: course.title, exact: true }).waitFor())
          stage = 'exam-tab'
          await measure(page, prefix + '/exam-tab', () => page.getByRole('tab', { name: /exámenes|evaluaciones/i }).click(), () => page.getByRole('tabpanel').getByRole('heading', { name: /exámenes|evaluaciones/i }).waitFor())
        }
        if (role === 'admin' && !mobile) {
          stage = 'operational-indicators'
          const indicators = page.getByRole('link', { name: 'Indicadores', exact: true })
          await measure(page, prefix + '/operational-indicators', () => indicators.click(), () => page.getByTestId('hts-operational-indicators').waitFor())
        }
        if (role === 'student' && !mobile && process.env.HTS_MEASURE_DRAFT_ACCESS === '1') {
          stage = 'draft-access'
          const draftUrl = new URL('/es/dashboard/student/courses/' + course.course_id, base)
          const response = await page.goto(draftUrl.href, { waitUntil: 'load' })
          const status = response?.status()
          const notFoundPage = await page.getByRole('heading', { name: 'Página no encontrada', exact: true }).waitFor({ timeout: 4000 }).then(() => true, () => false)
          // A streamed notFound may keep the status of the document shell.
          const contentExposed = await page.getByRole('heading', { name: course.title, exact: true }).isVisible()
            || (await response?.text())?.includes(course.title) === true
          const denied = (status === 404 || (status === 200 && notFoundPage)) && !contentExposed
          console.log(JSON.stringify({ label: prefix + '/draft-access', status, notFoundPage, contentExposed, denied }))
          if (!denied) throw new Error('Expected the unpublished course to be hidden')
        }
      } catch (error) {
        failed = true
        const current = new URL(page.url())
        console.log(JSON.stringify({ label: prefix, incomplete: true, stage, path: current.hostname === base.hostname ? current.pathname : 'Cloudflare Access or external authentication', reason: error.name, authStatuses }))
      } finally {
        await context.close()
      }
    }
  }
  for (const version of versions) {
    const targets = loadTargets.filter(target => target.version === version)
    if (!targets.length) {
      if (process.env.HTS_MEASURE_LOAD === '1') failed = true
      continue
    }
    // One bounded, read-only navigation per virtual user. Abort instead of
    // raising concurrency if the previous stage already saturated the Worker.
    const sizes = process.env.HTS_MEASURE_ALLOW_50 === '1' ? [1, 5, 10, 25, 50] : [1, 5, 10, 25]
    for (const size of sizes) {
      const results = await Promise.all(Array.from({ length: size }, async (_, index) => {
        const { role, versionHeaders, cookie } = targets[index % targets.length]
        const start = performance.now()
        let status = 0
        let ray = null
        try {
          const response = await fetch(new URL('/es/dashboard/' + role, base), {
            headers: { ...versionHeaders, cookie },
            redirect: 'manual',
            signal: AbortSignal.timeout(12000),
          })
          status = response.status
          ray = response.headers.get('cf-ray')
          const html = await response.text()
          const panel = html.includes('data-testid="' + role + '-dashboard"')
          const documentEnd = html.includes('</html>')
          return { role, status, ready: panel && documentEnd, panel, documentEnd, ray,
            resourceError: status >= 500 && html.includes('1102'), ms: Math.round(performance.now() - start) }
        } catch (error) {
          return { role, status, ready: false, ray, transport: error.cause?.code ?? error.name, ms: Math.round(performance.now() - start) }
        }
      }))
      const times = results.map(result => result.ms).sort((a, b) => a - b)
      const p95Ms = times[Math.ceil(size * 0.95) - 1]
      const failures = results.filter(result => result.status !== 200 || !result.ready)
      console.log(JSON.stringify({ test: 'authenticated-render-load', version, virtualUsers: size, distinctAccounts: targets.length, p95Ms, failed: failures.length,
        incomplete200: failures.filter(result => result.status === 200).length, failures, errors1102: results.filter(result => result.resourceError).length,
        statuses: Object.fromEntries(Object.entries(Object.groupBy(results, item => item.status)).map(([status, rows]) => [status, rows.length])) }))
      if (failures.length || p95Ms > 5000) {
        failed = true
        break
      }
      await new Promise(resolve => setTimeout(resolve, 1500))
    }
  }
} finally {
  await browser.close()
  for (const id of fixtureIds.reverse()) {
    const { error } = await db.auth.admin.deleteUser(id)
    if (error) {
      failed = true
      console.log(JSON.stringify({ cleanupFailed: true, fixtureId: id, code: error.code }))
    }
  }
  if (failed) process.exitCode = 1
}
