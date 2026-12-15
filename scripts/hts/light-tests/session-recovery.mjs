import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { admin, dbURL, tenant, check, save } from './fixtures.mjs'

assert.equal(dbURL,'http://127.0.0.1:55321')
const client=()=>createClient(dbURL,process.env.LAB_ANON,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}})
const email='qa-'+randomUUID()+'@example.invalid', first=randomUUID()+'U!45', second=randomUUID()+'C!23'
const report={scope:'Supabase local, sin emitir correos',passed:[]}
const ok=label=>{report.passed.push(label);save('registros/recuperacion.json',report)}
const resolve=(db,type,properties)=>db.auth.verifyOtp({type,token_hash:properties.hashed_token})
const args={p_role:'student',p_tenant:tenant}
const {user,properties}=check(await admin.auth.admin.generateLink({type:'invite',email,options:{data:{preferred_tenant_id:tenant}}}))
try{
  check(await admin.from('tenant_users').upsert({user_id:user.id,tenant_id:tenant,role:'student',status:'active'},{onConflict:'tenant_id,user_id'}))
  const phone=client(),desktop=client()
  check(await resolve(phone,'invite',properties))
  check(await phone.auth.updateUser({password:first}))
  assert((await resolve(client(),'invite',properties)).error)
  ok('Invitación de un solo uso y contraseña inicial')
  check(await desktop.auth.signInWithPassword({email,password:first}))
  for(const db of [phone,desktop])assert.equal(check(await db.rpc('hts_dashboard_snapshot',args)).length,1)
  const renewed=check(await desktop.auth.refreshSession())
  assert.equal(renewed.session.user.id,user.id)
  ok('Dos sesiones independientes y renovación explícita')
  const recovery=check(await admin.auth.admin.generateLink({type:'recovery',email}))
  const reset=client()
  check(await resolve(reset,'recovery',recovery.properties))
  check(await reset.auth.updateUser({password:second}))
  assert((await resolve(client(),'recovery',recovery.properties)).error)
  assert((await client().auth.signInWithPassword({email,password:first})).error)
  ok('Recuperación de un solo uso y contraseña anterior rechazada')
  const fresh=client()
  check(await fresh.auth.signInWithPassword({email,password:second}))
  assert.equal(check(await fresh.rpc('hts_dashboard_snapshot',args)).length,1)
  check(await fresh.auth.signOut({scope:'global'}))
  assert((await desktop.auth.refreshSession()).error)
  ok('Nueva contraseña y revocación global efectiva')
} finally {
  check(await admin.auth.admin.deleteUser(user.id))
  report.cleaned=true
  save('registros/recuperacion.json',report)
}
console.log('Controles aprobados',report.passed.length)
