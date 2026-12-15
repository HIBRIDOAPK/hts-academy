// Focused local regression. Keep the same signed-in student through both transitions.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdirSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tenant_id, service, client, data, routes, dispatch} from './pilot-runtime.mjs'

const out = process.env.HTS_RESULTS
mkdirSync(out, {recursive: true})
const other = randomUUID()
const schools = []
const users = []
const report = {local: true, completed: false, cleaned: false}
const membership = (user_id, id = tenant_id) => ({tenant_id: id, user_id})
const change = (actor, action, target) => dispatch(actor, '/es/dashboard/admin/users', () => routes[action](target.id))
const read = async (actor, id = tenant_id) => data(await service.from('tenant_users').select('*').match(membership(actor.id, id)).single())
const profile = async actor => data(await service.from('profiles').select('deactivated_at').eq('id',actor.id).single())
const session = async actor => data(await actor.sdk.rpc('hts_current_session').maybeSingle())

async function account(role, id = tenant_id) {
  const email = 'estado-'+randomUUID()+'@example.invalid'
  const password = randomUUID()+'Q!3'
  const {user} = data(await service.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: {preferred_tenant_id: id}
  }))
  users.push(user.id)
  data(await service.from('tenant_users').upsert({...membership(user.id, id), role, status:'active'}, {onConflict:'tenant_id,user_id'}))
  const jar = new Map()
  const sdk = client(jar)
  const actor = data(await sdk.auth.signInWithPassword({email, password})).user
  return {id:user.id, user:actor, jar, sdk}
}

try {
  for (const id of [tenant_id,other]) {
    const slug = 'estado-'+id.slice(0,12)
    data(await service.from('tenants').insert({id,slug,name:'Ensayo local de membresía',billing_mode:'internal'}))
    schools.push({id,slug})
  }
  const admin = await account('admin')
  const student = await account('student')
  const foreign = await account('student', other)
  data(await service.from('tenant_users').insert({...membership(student.id,other),role:'teacher',status:'active'}))
  const original = await read(student)
  const secondary = await read(student, other)
  const global = await profile(student)
  assert.equal((await session(student)).institution, tenant_id)
  assert.equal((await change(admin,'deactivate',student)).success,true)
  report.statusAfterDeactivation = (await read(student)).status
  report.sessionBlocked = await session(student) === null
  report.globalProfileUnchanged = (await profile(student)).deactivated_at === global.deactivated_at
  report.otherMembershipUnchanged = (await read(student,other)).status === secondary.status
  assert.equal(report.sessionBlocked,true,'La sesión previa aún accede a HTS')
  assert.deepEqual(await read(student),{...original,status:'deactivated'})
  assert.deepEqual(await read(student,other),secondary)
  assert.deepEqual(await profile(student),global)
  const dashboard = () => student.sdk.rpc('hts_dashboard_snapshot',{p_tenant:tenant_id,p_role:'student'})
  // The SQL handler returns an empty result when the actor has no active membership.
  assert.deepEqual(data(await dashboard()),[])
  report.dashboardBlocked = true
  const invite = data(await service.from('tenant_invitations').insert({
    tenant_id,email:student.user.email,role:'student',invited_by:admin.id
  }).select('id,token').single())
  assert(invite.token)
  const joinResult = await routes.joinSchool({admin:service,user:student.user,tenantId:tenant_id,inviteToken:invite.token})
  assert.equal(joinResult.code,'failed')
  assert.match(joinResult.error,/reactivación/)
  assert.equal(data(await service.from('tenant_invitations').select('status').eq('tenant_id',tenant_id).eq('id',invite.id).single()).status,'pending')
  assert.equal(await session(student),null)
  report.invitationBlocked = true
  assert.equal((await change(admin,'reactivate',student)).success,true)
  assert.deepEqual(await read(student),original)
  assert.equal((await session(student)).role,'student')
  assert.equal(data(await dashboard())[0].viewer.institution,tenant_id)
  report.accessRestored = true
  for (const action of ['deactivate','reactivate']) {
    assert.equal((await change(admin,action,admin)).success,false)
    assert.equal((await change(student,action,admin)).success,false)
    assert.equal((await change(admin,action,foreign)).success,false)
  }
  for (const status of ['removed','banned']) {
    if (status === 'banned') {
      data(await service.rpc('ban_tenant_member',{_tenant_id:tenant_id,_actor_id:admin.id,_user_id:student.id}))
    } else {
      data(await service.from('tenant_users').update({status}).match(membership(student.id)).select('status').single())
    }
    for (const action of ['reactivate','deactivate']) assert.equal((await change(admin,action,student)).success,false)
    assert.equal((await read(student)).status,status)
  }
  assert.deepEqual(await read(student,other),secondary)
  assert.deepEqual(await profile(student),global)
  report.invalidTransitionsBlocked = true
  report.completed = true
} catch (error) {
  console.error('Fallo local',error.message.slice(0,130),error.stack?.match(/pilot-deactivation\.mjs:\d+:\d+/)?.[0])
  process.exitCode = 1
} finally {
  try {
    if (schools.length) data(await service.from('tenant_invitations').delete().eq('tenant_id',tenant_id))
    for (const id of users.reverse()) data(await service.auth.admin.deleteUser(id))
    for (const school of schools) {
      for (const table of ['notifications','certificate_templates','gamification_profiles','community_posts']) {
        data(await service.from(table).delete().eq('tenant_id',school.id))
      }
      data(await service.from('tenants').delete().match(school).select('id').single())
    }
    report.cleaned = true
  } finally {
    writeFileSync(join(out,'deactivation.json'),JSON.stringify(report,null,2)+'\n')
    console.log(report)
  }
}
