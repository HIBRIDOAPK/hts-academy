/**
 * Issue #658 — plan limits are enforced by the database, not just by the
 * `checkCourseLimit()` pre-check in the create-course action.
 *
 * Runs against a dedicated Free school (max_courses 5). The service-role client
 * fills the tenant to its limit, then proves that:
 *   1. a direct insert past the limit — the shape of the MCP `lms_create_course`
 *      path and of raw SQL — is refused with SQLSTATE `LM001`;
 *   2. the `get_tenant_plan_usage` RPC behind the MCP pre-check refuses anon;
 *   3. an admin restoring an archived course through the UI sees the upgrade
 *      copy instead of a generic failure;
 *   4. archiving one course frees the slot and the same restore succeeds.
 *
 * Local run: `PORT=3005 npm run dev`, then
 *   npx playwright test plan-limit-enforcement --workers=1
 */
import { test, expect } from './utils/test'
import { createClient } from '@supabase/supabase-js'
import { loginAsTeacher } from './utils/auth'
import { LOCALE } from './utils/constants'
import { addMember, createQaTenant, destroyQaTenant, tenantBase, SEEDED, type QaTenant } from './utils/plan-gate-fixtures'

const QA: QaTenant = { id: '00000000-0000-0000-0000-000000000658', slug: 'qa-plan-enforcement', name: 'QA Plan Enforcement', planSlug: 'e2e-unused-enforcement' }
const DEFAULT_TENANT = QA.id
const BASE = tenantBase(QA.slug)
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY!

const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } })

const TITLE_PREFIX = 'E2E #658'
const ARCHIVED_TITLE = `${TITLE_PREFIX} archived course`

type Usage = { courses: number; max_courses: number }

async function usage(): Promise<Usage> {
  const { data, error } = await admin.rpc('get_tenant_plan_usage', { _tenant_id: DEFAULT_TENANT })
  if (error) throw error
  return data as Usage
}

test.describe.serial('Plan limits enforced by the database (#658)', () => {
  const created: number[] = []
  let authorId: string
  let archivedId: number

  test.beforeAll(async () => {
    // Do not depend on a shared tenant that other specs change during billing tests.
    await destroyQaTenant(admin, QA)
    await createQaTenant(admin, QA, 'free')
    await addMember(admin, QA.id, SEEDED.owner.id, 'admin')
    created.length = 0

    const { data: staff } = await admin
      .from('tenant_users')
      .select('user_id')
      .eq('tenant_id', DEFAULT_TENANT)
      .in('role', ['admin', 'teacher'])
      .eq('status', 'active')
      .limit(1)
      .single()
    authorId = staff!.user_id

    const before = await usage()
    expect(before.max_courses, 'Dedicated Free school must retain its actual plan limit').toBe(5)

    for (let i = before.courses; i < before.max_courses; i++) {
      const { data, error } = await admin
        .from('courses')
        .insert({ title: `${TITLE_PREFIX} filler ${i + 1}`, author_id: authorId, tenant_id: DEFAULT_TENANT, status: 'draft' })
        .select('course_id')
        .single()
      if (error) throw error
      created.push(data.course_id)
    }

    // An archived course never consumes a slot, so this one is allowed at the cap.
    const { data: archived, error } = await admin
      .from('courses')
      .insert({ title: ARCHIVED_TITLE, author_id: authorId, tenant_id: DEFAULT_TENANT, status: 'archived' })
      .select('course_id')
      .single()
    if (error) throw error
    archivedId = archived.course_id
    created.push(archivedId)

    expect((await usage()).courses).toBe(5)
  })

  test.afterAll(async () => {
    await destroyQaTenant(admin, QA)
  })

  test('a direct insert past the limit is refused with LM001', async () => {
    const { error } = await admin
      .from('courses')
      .insert({ title: `${TITLE_PREFIX} one too many`, author_id: authorId, tenant_id: DEFAULT_TENANT, status: 'draft' })
      .select('course_id')
      .single()

    expect(error?.code).toBe('LM001')
    expect(error?.message).toBe('plan_limit_exceeded:courses')
    expect((await usage()).courses).toBe(5)
  })

  test('un-archiving past the limit is refused at the database', async () => {
    const { error } = await admin.from('courses').update({ status: 'published' }).eq('course_id', archivedId)
    expect(error?.code).toBe('LM001')
  })

  test('the usage RPC refuses anonymous callers', async () => {
    const anon = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } })
    const { data, error } = await anon.rpc('get_tenant_plan_usage', { _tenant_id: DEFAULT_TENANT })
    expect(data).toBeNull()
    // 20261130150249 revoked anon EXECUTE. Reject at the privilege boundary,
    // before the function can run its own authentication check.
    expect(error?.code).toBe('42501')
    expect(error?.message).toBe('permission denied for function get_tenant_plan_usage')
  })

  test('admin restore at the limit shows the upgrade message, and succeeds once a slot is free', async ({ page, isMobile }) => {
    // The base-ui dropdown → confirm-dialog chain does not complete under touch
    // emulation; the DB-level assertions above already run on every project.
    test.skip(isMobile, 'base-ui dropdown menu is not reliable under mobile emulation')
    // The shared login helper re-tries past hydration for up to ~45s on a cold
    // dev server; the default 30s test budget is shorter than the helper's own.
    test.setTimeout(120_000)
    await loginAsTeacher(page, BASE) // seeded owner, assigned as admin of this disposable school
    await page.goto(`${BASE}/${LOCALE}/dashboard/admin/courses`)
    await expect(page.getByTestId('admin-courses-page')).toBeVisible()

    const restoreViaMenu = async () => {
      const row = page.getByRole('row', { name: new RegExp(ARCHIVED_TITLE) })
      await expect(row).toBeVisible()
      // base-ui buttons ignore synthetic Playwright clicks; dispatch a real one.
      await row.getByRole('button').last().evaluate((el) => (el as HTMLElement).click())
      await page.getByRole('menuitem', { name: /restore/i }).click()
      await page.getByRole('alertdialog').getByRole('button', { name: /restore/i }).click()
    }

    await restoreViaMenu()
    await expect(page.getByText(/limited to 5 courses/i)).toBeVisible()
    expect((await usage()).courses).toBe(5)

    // Free a slot the way the copy tells the admin to, then the same restore goes through.
    const { error } = await admin.from('courses').update({ status: 'archived' }).eq('course_id', created[0])
    expect(error).toBeNull()

    await page.reload()
    await restoreViaMenu()
    await expect(page.getByText(/restored/i).first()).toBeVisible()
    await expect.poll(async () => (await admin.from('courses').select('status').eq('course_id', archivedId).single()).data?.status).toBe('published')
    expect((await usage()).courses).toBe(5)
  })
})
