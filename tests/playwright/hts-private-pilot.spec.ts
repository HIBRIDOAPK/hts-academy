import { test, expect } from './utils/test'
import { loginAsAdmin, loginAsTenantStudent } from './utils/auth'
import { CODE_ACADEMY_TENANT, getServiceRoleClient } from './utils/seed-state'
import { createClient } from '@supabase/supabase-js'

const base = 'http://code-academy.lvh.me:3000'
const path = (p: string) => base + '/es' + p
const email = 'hts-private-pilot@example.test'

test.beforeAll(() => {
  if (process.env.HTS_DISPOSABLE_CI !== '1' ||
      process.env.HTS_PRIVATE_PREVIEW !== 'true' ||
      process.env.HTS_ADMISSIONS_ENABLED !== 'true' ||
      !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '')) {
    throw new Error('This test requires a disposable local private-pilot database')
  }
})

test('private admission requests do not grant access and only an administrator can review', async ({ page, browser }) => {
  test.setTimeout(180_000)
  const admin = getServiceRoleClient()
  const members = await admin.from('tenant_users').select('*', { count: 'exact', head: true }).eq('tenant_id', CODE_ACADEMY_TENANT)
  expect(members.error).toBeNull()

  for (const role of ['estudiante','docente']) {
    await page.goto(path('/solicitud-' + role))
    await expect(page.locator('input[name="name"]')).toBeVisible()
    await page.locator('input[name="name"]').fill('Synthetic ' + role)
    await page.locator('input[name="email"]').fill(email)
    await page.locator('input[name="interest"]').fill('CCTV')
    await page.locator('input[name="consent"]').check()
    await page.getByRole('button', {name:'Enviar solicitud'}).click()
    await expect(page).toHaveURL(/estado=recibido/, {timeout:30000})
  }
  const rows = await admin.from('hts_admission_requests').select('id,role,status').eq('tenant_id', CODE_ACADEMY_TENANT).eq('email',email)
  expect(rows.error).toBeNull()
  expect(rows.data).toHaveLength(2)
  expect(rows.data?.map(r => r.role).sort()).toEqual(['student','teacher'])
  expect(rows.data?.every(r => r.status === 'pending')).toBe(true)
  const after = await admin.from('tenant_users').select('*', {count:'exact',head:true}).eq('tenant_id',CODE_ACADEMY_TENANT)
  expect(after.error).toBeNull()
  expect(after.count).toBe(members.count)

  const denied = await browser.newPage()
  await loginAsTenantStudent(denied, base)
  await denied.goto(path('/dashboard/admin/solicitudes'))
  await expect(denied).not.toHaveURL(/dashboard\/admin\/solicitudes/)
  await expect(denied.getByText('Synthetic estudiante')).toHaveCount(0)
  await denied.close()

  await loginAsAdmin(page, base)
  await page.goto(path('/dashboard/admin'))
  await expect(page.getByText('Panel administrativo · Vista rápida')).toBeVisible({timeout:30000})
  await page.getByRole('link',{name:'Gestionar cursos'}).click()
  await expect(page.getByTestId('admin-courses-page')).toBeVisible({timeout:30000})
  await page.goto(path('/dashboard/admin/settings'))
  await expect(page).toHaveURL(/dashboard\/admin\/settings/)
  await page.goto(path('/dashboard/admin/solicitudes'))
  const student = page.locator('article').filter({hasText:'Synthetic estudiante'})
  await expect(student).toBeVisible({timeout:30000})
  await student.getByRole('button',{name:'Aprobar',exact:true}).click()
  await expect(student.getByText('Estado: Aprobada')).toBeVisible({timeout:30000})
  const reviewed = await admin.from('hts_admission_requests').select('status,reviewed_by,reviewed_at').eq('tenant_id', CODE_ACADEMY_TENANT).eq('email',email).eq('role','student').single()
  expect(reviewed.error).toBeNull()
  expect(reviewed.data?.status).toBe('approved')
  expect(reviewed.data?.reviewed_by).toBeTruthy()
  expect(reviewed.data?.reviewed_at).toBeTruthy()
  const final = await admin.from('tenant_users').select('*',{count:'exact',head:true}).eq('tenant_id',CODE_ACADEMY_TENANT)
  expect(final.error).toBeNull()
  expect(final.count).toBe(members.count)
})

test('private mode refuses joining without a valid invitation and consumes a matching invitation', async ({ request }) => {
  const admin = getServiceRoleClient()
  const synthetic = 'hts-private-invite@example.test'
  const password = 'LocalSyntheticPassword123!'
  const made = await admin.auth.admin.createUser({email:synthetic,password,email_confirm:true})
  expect(made.error).toBeNull()
  const id = made.data.user!.id
  const browserClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY!,{auth:{persistSession:false,autoRefreshToken:false}})
  const signed = await browserClient.auth.signInWithPassword({email:synthetic,password})
  expect(signed.error).toBeNull()
  const headers = {authorization:'Bearer '+signed.data.session!.access_token}
  const join = (inviteToken?: string) => request.post('http://lvh.me:3000/api/tenant/switch',{headers,data:{tenantId:CODE_ACADEMY_TENANT,join:true,...(inviteToken?{inviteToken}:{})}})
  const noInvite = await join()
  expect(noInvite.ok()).toBe(false)
  const existing = await admin.from('tenant_users').select('role').eq('tenant_id',CODE_ACADEMY_TENANT).eq('user_id',id).eq('status','active').maybeSingle()
  expect(existing.error).toBeNull()
  expect(existing.data).toBeNull()
  const inviter = await admin.from('tenant_users').select('user_id').eq('tenant_id',CODE_ACADEMY_TENANT).eq('role','admin').eq('status','active').limit(1).single()
  expect(inviter.error).toBeNull()
  const issued = await admin.from('tenant_invitations').insert({tenant_id:CODE_ACADEMY_TENANT,email:synthetic,role:'teacher',invited_by:inviter.data!.user_id}).select('id,token').single()
  expect(issued.error).toBeNull()
  const wrong = await join('f'.repeat(64))
  expect(wrong.ok()).toBe(false)
  const accepted = await join(issued.data!.token)
  expect(accepted.status()).toBe(200)
  expect(await accepted.json()).toMatchObject({role:'teacher',joined:true})
  const membership = await admin.from('tenant_users').select('role,status').eq('tenant_id',CODE_ACADEMY_TENANT).eq('user_id',id).single()
  expect(membership.data).toMatchObject({role:'teacher',status:'active'})
  const invitation = await admin.from('tenant_invitations').select('status').eq('id',issued.data!.id).single()
  expect(invitation.data?.status).toBe('accepted')
})

test('official Supabase invite activates a brand-new account without an email provider', async ({ request }) => {
  const admin = getServiceRoleClient()
  const synthetic = 'hts-private-activation@example.test'
  const password = 'LocalSyntheticActivation123!'
  // Only the disposable fixture database is used. Never print the token or link.
  const generated = await admin.auth.admin.generateLink({
    type: 'invite',
    email: synthetic,
    options: { data: { full_name: 'Synthetic new applicant' } },
  })
  expect(generated.error).toBeNull()
  const id = generated.data.user!.id
  const token = generated.data.properties!.hashed_token
  expect(Boolean(token)).toBe(true)
  const before = await admin.from('tenant_users').select('role').eq('tenant_id',CODE_ACADEMY_TENANT).eq('user_id',id).maybeSingle()
  expect(before.error).toBeNull()
  expect(before.data).toBeNull()

  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY!,{auth:{persistSession:false,autoRefreshToken:false}})
  const activated = await client.auth.verifyOtp({type:'invite',token_hash:token})
  expect(activated.error).toBeNull()
  expect(activated.data.user?.id).toBe(id)
  expect(Boolean(activated.data.user?.email_confirmed_at)).toBe(true)
  const setPassword = await client.auth.updateUser({password})
  expect(setPassword.error).toBeNull()
  await client.auth.signOut()
  const signed = await client.auth.signInWithPassword({email:synthetic,password})
  expect(signed.error).toBeNull()

  // Generating an invite must not mint an authentication credential for an
  // already-confirmed account. This is a required gate for manual activation.
  const duplicate = await admin.auth.admin.generateLink({type:'invite',email:synthetic})
  expect(Boolean(duplicate.error)).toBe(true)
  const replayClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY!,{auth:{persistSession:false,autoRefreshToken:false}})
  const replay = await replayClient.auth.verifyOtp({type:'invite',token_hash:token})
  expect(Boolean(replay.error)).toBe(true)

  const headers={authorization:'Bearer '+signed.data.session!.access_token}
  const join=(inviteToken?:string)=>request.post('http://lvh.me:3000/api/tenant/switch',{headers,data:{tenantId:CODE_ACADEMY_TENANT,join:true,...(inviteToken?{inviteToken}:{})}})
  expect((await join()).ok()).toBe(false)
  const inviter=await admin.from('tenant_users').select('user_id').eq('tenant_id',CODE_ACADEMY_TENANT).eq('role','admin').eq('status','active').limit(1).single()
  expect(inviter.error).toBeNull()
  const issue=await admin.from('tenant_invitations').insert({tenant_id:CODE_ACADEMY_TENANT,email:synthetic,role:'student',invited_by:inviter.data!.user_id}).select('token').single()
  expect(issue.error).toBeNull()
  const joined=await join(issue.data!.token)
  expect(joined.status()).toBe(200)
  expect(await joined.json()).toMatchObject({role:'student',joined:true})
})

test('approved teacher activates using the actual admin and recipient interfaces with public signup disabled', async ({page,browser})=>{
  test.setTimeout(180000)
  const db=getServiceRoleClient()
  const synthetic='hts-ui-activation@example.test'
  const password='LocalSyntheticTeacher123!'
  const publicClient=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY!,{auth:{persistSession:false,autoRefreshToken:false}})
  const signup=await publicClient.auth.signUp({email:'blocked-signup@example.test',password})
  expect(Boolean(signup.error)).toBe(true)
  await page.goto(path('/solicitud-docente'))
  await page.locator('input[name="name"]').fill('Synthetic UI teacher')
  await page.locator('input[name="email"]').fill(synthetic)
  await page.locator('input[name="interest"]').fill('CCTV')
  await page.locator('input[name="consent"]').check()
  await page.getByRole('button',{name:'Enviar solicitud'}).click()
  await expect(page).toHaveURL(/estado=recibido/,{timeout:30000})
  await loginAsAdmin(page,base)
  await page.goto(path('/dashboard/admin/solicitudes'))
  const requestRow=page.locator('article').filter({hasText:'Synthetic UI teacher'})
  await expect(requestRow).toBeVisible({timeout:30000})
  await expect(requestRow.getByRole('button',{name:'Crear cuenta y enlace de activación'})).toHaveCount(0)
  await requestRow.getByRole('button',{name:'Aprobar',exact:true}).click()
  await expect(requestRow.getByText('Estado: Aprobada')).toBeVisible({timeout:30000})
  await requestRow.locator('input[name="verified_recipient"]').check()
  await requestRow.getByRole('button',{name:'Crear cuenta y enlace de activación'}).click()
  const linkField=requestRow.getByRole('textbox',{name:'Enlace privado de activación'})
  await expect(linkField).toBeVisible({timeout:30000})
  const link=new URL(await linkField.inputValue())
  expect(link.origin).toBe('http://127.0.0.1:3000')
  expect(link.search).toBe('')
  expect(Boolean(link.hash)).toBe(true)
  const users=await db.auth.admin.listUsers({page:1,perPage:1000})
  expect(users.error).toBeNull()
  const created=users.data.users.find(u=>u.email===synthetic)
  expect(Boolean(created)).toBe(true)
  const before=await db.from('tenant_users').select('role').eq('tenant_id',CODE_ACADEMY_TENANT).eq('user_id',created!.id).maybeSingle()
  expect(before.error).toBeNull()
  expect(before.data).toBeNull()
  // The canonical local origin is loopback; use the seeded tenant hostname
  // for the isolated test only, retaining the exact URL fragment.
  const recipient=await browser.newPage()
  await recipient.goto(base+link.pathname+link.hash)
  await expect(recipient.getByRole('heading',{name:'Activa tu cuenta de HTS Academy'})).toBeVisible()
  await recipient.locator('input[name="password"]').fill(password)
  await recipient.locator('input[name="confirmation"]').fill(password)
  await recipient.getByRole('button',{name:'Activar cuenta',exact:true}).click()
  await expect(recipient).toHaveURL(/dashboard\/teacher/,{timeout:30000})
  const after=await db.from('tenant_users').select('role,status').eq('tenant_id',CODE_ACADEMY_TENANT).eq('user_id',created!.id).single()
  expect(after.error).toBeNull()
  expect(after.data).toMatchObject({role:'teacher',status:'active'})
  const invite=await db.from('tenant_invitations').select('status').eq('tenant_id',CODE_ACADEMY_TENANT).eq('email',synthetic).single()
  expect(invite.data?.status).toBe('accepted')
  await recipient.close()
  const replay=await browser.newPage()
  await replay.goto(base+link.pathname+link.hash)
  await replay.locator('input[name="password"]').fill('DifferentSynthetic123!')
  await replay.locator('input[name="confirmation"]').fill('DifferentSynthetic123!')
  await replay.getByRole('button',{name:'Activar cuenta',exact:true}).click()
  await expect(replay.getByRole('status')).toContainText('No se pudo completar la activación',{timeout:30000})
  await replay.close()
  await requestRow.locator('input[name="verified_recipient"]').check()
  await requestRow.getByRole('button',{name:'Crear cuenta y enlace de activación'}).click()
  await expect(requestRow.getByRole('status')).toContainText('Ya existe una cuenta',{timeout:30000})
  const signed=await publicClient.auth.signInWithPassword({email:synthetic,password})
  expect(signed.error).toBeNull()
})
