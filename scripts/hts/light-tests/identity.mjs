import {newUser,cleanup,admin,tenant,check,access,proof,origin,bundle,save,config,reads,Miniflare} from './fixtures.mjs'
import {buildSync} from 'esbuild'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
for(const role of process.argv.slice(2)){
 const source=buildSync({entryPoints:[join(bundle,role+'.ts')],bundle:true,write:false,minify:true,format:'esm',target:'es2022'}).outputFiles[0].text
 const mf=new Miniflare(config(source))
 const report={role,bytes:Buffer.byteLength(source),tests:[]}
 const route='/api/hts/'+role+'-summary'
 const expect=(label,condition)=>{assert(condition,label);report.tests.push(label)}
 const entry=await mf.getWorker('cpu-lab')
 async function get(person,status=200,headers=access){
   const response=await entry.fetch(origin+route,{headers:{cookie:person.cookie,...headers}})
   if(response.status!==status)console.log('diagnostic',role,reads.slice(-10).map(r=>[r.endpoint,r.status]))
   assert.equal(response.status,status)
   assert.match(response.headers.get('cache-control'),/no-store/)
   return status===200?response.json():response.text()
 }
 try{
 const a=await newUser(role,1),b=await newUser(role==='admin'?'student':role,2)
 if(role==='teacher'){
  const [one,two]=await Promise.all([get(a),get(b)])
  const count=async table=>{const result=await admin.from(table).select('*',{count:'exact',head:true}).eq('course_id',1001).eq('tenant_id',tenant);check(result);return result.count}
  expect('same membership, different assignments',one.courses.length===1&&one.courses[0].id===1001&&!two.courses.length&&!two.activity.length)
  expect('isolated profiles',one.name==='QA CPU 1'&&two.name==='QA CPU 2')
  expect('lessons / enrollments',one.courses[0].lessons===await count('lessons')&&one.courses[0].enrolled===await count('enrollments'))
  const attempts=await admin.from('exam_submissions').select('submission_id,exams!inner(course_id)',{head:true,count:'exact'}).eq('exams.course_id',1001).eq('tenant_id',tenant)
  check(attempts)
  expect('submissions',attempts.count===one.submissions)
  const recent=check(await admin.from('enrollments').select('enrollment_date').eq('tenant_id',tenant).eq('course_id',1001).order('enrollment_date',{ascending:false}).limit(5))
  expect('recent activity',recent.length===one.activity.length&&recent.every((r,i)=>r.enrollment_date===one.activity[i].at))
 }
 if(role==='student'){
  const enrollment={tenant_id:tenant,course_id:1001,user_id:a.user_id,status:'active'}
  check(await admin.from('enrollments').insert(enrollment))
  const grant={...enrollment,source_type:'admin_grant'}
  check(await admin.from('entitlements').upsert(grant))
  const [one,two]=await Promise.all([get(a),get(b)])
  expect('own live course and isolated empty account',one.courses.length===1&&one.courses[0].slug.startsWith('1001-')&&!two.courses.length)
  expect('progress',one.courses[0].lessons===2&&one.courses[0].progress===0)
  check(await admin.from('lesson_completions').insert({user_id:a.user_id,lesson_id:1001}))
  const partial=await get(a)
  expect('partial completion',partial.courses[0]?.progress===50&&partial.completed===1)
  expect('display name from auth, never used for roles',one.name==='QA CPU 1'&&two.name==='QA CPU 2')
  expect('no leaked grades',!one.recent.length&&!two.recent.length)
 }
 if(role==='admin'){
  const module=require('esbuild').buildSync({entryPoints:['lib/hts/quick-dashboard.ts'],bundle:true,write:false,format:'esm'}).outputFiles[0].text
  const {loadQuickDashboardCounts}=await import('data:text/javascript;base64,'+Buffer.from(module).toString('base64'))
  const original=await loadQuickDashboardCounts(admin,tenant)
  const result=await get(a)
  for(const field of Object.keys(original))expect('same '+field,Number.isInteger(original[field])&&result[field]===original[field])
  expect('student denied',await get(b,403)==='')
  const forged=await entry.fetch(origin+route,{headers:{...access,cookie:b.cookie,'x-hts-active-member-role':'admin'}})
  expect('untrusted role ignored',forged.status===403)
 }

 if(role==='admin'){
   expect('no Access assertion',await get(a,403,{})==='')
   for(const invalid of [{aud:['wrong']},{exp:1},{iss:'https://other.cloudflareaccess.com'}])
    expect('invalid '+Object.keys(invalid)[0],await get(a,403,{'cf-access-jwt-assertion':await proof(invalid)})==='')
 }
 if(role==='teacher'){
  check(await admin.from('course_teacher_assignments').update({status:'inactive'}).eq('teacher_id',a.user_id).eq('course_id',1001).eq('tenant_id',tenant))
  const revoked=await get(a)
  expect('assignment revoked with same cookie',!revoked.courses.length&&!revoked.activity.length&&!revoked.submissions)
 }
 if(role==='student'){
  check(await admin.from('entitlements').update({expires_at:new Date(Date.now()-60000).toISOString()}).eq('user_id',a.user_id).eq('course_id',1001).eq('tenant_id',tenant))
  const expired=await get(a)
  expect('expiry with same cookie and enrollment',!expired.courses.length&&!expired.upcoming.length)
 }

 const oldCookie=a.cookie
 const refreshed=check(await a.sdk.auth.refreshSession())
 expect('renewal',!!refreshed.session)
 a.cookie=[...a.jar].map(([k,v])=>k+'='+encodeURIComponent(v)).join('; ')
 expect('revoked on sign out',!((await a.sdk.auth.signOut({scope:'local'})).error))
 expect('old cookie invalid',await get({cookie:oldCookie},403)==='')
 expect('renewed cookie invalid',await get(a,403)==='')
 save('registros/'+role+'-auth.json',report)
 console.log(role,report.tests.length)
 } finally{await mf.dispose();await cleanup()}
}
