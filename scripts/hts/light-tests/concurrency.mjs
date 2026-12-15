import {newUser,cleanup,admin,tenant,check,access,origin,save,Miniflare,config,reads} from './fixtures.mjs'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const integrated=process.argv.includes('--integrated')
const site=integrated?await (await import('./integrated.mjs')).startPilot():null
const api=integrated?null:readFileSync(join(process.env.CPU_WORK,'candidate','bundle','hts-light.js'),'utf8')
const mf=integrated?null:new Miniflare(config(api))
const worker=site?.entry??await mf.getWorker('cpu-lab')
const people=[],results={integrated,source:'local Supabase + workerd, synthetic accounts, local Access signer',groups:[],guards:[]}
const record=()=>save('registros/concurrency.json',results)
async function prepare(id){
 const role=['teacher','student','admin','teacher','student'][(id-1)%5]
 const user=await newUser(role,id)
 const row={course_id:1001,tenant_id:tenant,status:'active'}
 if(role==='teacher'&&id!==1)check(await admin.from('course_teacher_assignments').insert({...row,teacher_id:user.user_id}))
 if(role==='student'){
  check(await admin.from('enrollments').insert({...row,user_id:user.user_id}))
  check(await admin.from('entitlements').insert({...row,user_id:user.user_id,source_type:'admin_grant'}))
  if(id%2===0)check(await admin.from('lesson_completions').insert({lesson_id:1001,user_id:user.user_id}))
 }
 return {user,role,id}
}
const request=({user,role})=>worker.fetch(origin+'/api/hts/'+role+'-summary',{headers:{...access,cookie:user.cookie}})
async function read(person){
 const start=performance.now(),res=await request(person)
 const body=await res.text()
 let valid=false
 if(res.ok){
  const data=JSON.parse(body)
  valid=data.user.id===person.user.user_id&&data.user.name==='QA CPU '+person.id&&data.role===person.role&&data.user.institution===tenant&&
    /no-store/.test(res.headers.get('cache-control'))&&
    (person.role==='admin'?['teachers','students','published','drafts','payments'].every(k=>Number.isInteger(data[k])):
      person.role==='teacher'?data.courses.length===1&&data.courses[0].id===1001&&data.activity.length===5:
      data.courses.length===1&&data.courses[0].slug.startsWith('1001-')&&data.courses[0].progress===(person.id%2===0?50:0))
 }
 return {role:person.role,ms:Math.round(performance.now()-start),status:res.status,bytes:Buffer.byteLength(body),valid}
}
try{
 for(const size of [1,5,10,25]){
  while(people.length<size)people.push(await prepare(people.length+1))
  const queries=site?.reads??reads
  queries.length=0
  const start=performance.now()
  const requests=await Promise.all(people.map(read))
  const times=requests.map(t=>t.ms).sort((a,b)=>a-b)
  const group={size,elapsed:Math.round(performance.now()-start),reads:queries.length,valid:requests.filter(x=>x.valid).length,
   p50:times[Math.ceil(size*.5)-1],p75:times[Math.ceil(size*.75)-1],p95:times[Math.ceil(size*.95)-1],max:times.at(-1),requests}
  results.groups.push(group);record()
  console.log(size,group.valid,group.p75,group.max)
  if(group.valid!==size||group.max>4000)break
 }
 const person=people[0]
 if(person){
  const ban=status=>admin.from('tenant_users').update({status,banned_at:status==='banned'?new Date().toISOString():null}).eq('tenant_id',tenant).eq('user_id',person.user.user_id).select('role').single()
  check(await ban('banned'))
  try{
   const response=await request(person)
   assert.equal(response.status,403)
   results.guards.push('banned member denied with original session')
  }finally{
   check(await admin.rpc('lift_tenant_ban',{_tenant_id:tenant,_user_id:person.user.user_id}))
   check(await ban('active'))
  }
  const second=await newUser('student',50)
  const other='00000000-0000-0000-0000-000000000002'
  check(await admin.from('tenant_users').upsert({tenant_id:other,user_id:second.user_id,role:'student',status:'active'},{onConflict:'tenant_id,user_id'}))
  check(await admin.auth.admin.updateUserById(second.user_id,{app_metadata:{tenant_id:other}}))
  const refreshed=check(await second.sdk.auth.refreshSession())
  const claims=JSON.parse(Buffer.from(refreshed.session.access_token.split('.')[1],'base64url'))
  assert.equal(claims.tenant_id,other)
  const cross=await worker.fetch(origin+'/api/hts/student-summary',{headers:{...access,authorization:'Bearer '+refreshed.session.access_token,'x-tenant-id':tenant}})
  assert.equal(cross.status,403)
  results.guards.push('cross-institution session denied despite dual membership')
 }
 assert.deepEqual(results.groups.map(g=>g.valid),[1,5,10,25])
 assert(results.groups.every(g=>g.reads===g.size))
 if(site)assert.deepEqual(site.errors,[])
}finally{record();await cleanup();if(site)await site.close();else await mf.dispose()}
