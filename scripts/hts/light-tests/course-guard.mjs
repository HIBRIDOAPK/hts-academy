// Check the legacy deep-link path using an isolated member, never an existing learner.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {admin,check,tenant,newUser,cleanup,save} from './fixtures.mjs'

process.env.HTS_PRIVATE_PREVIEW='true'
const require=createRequire(import.meta.url)
require('tsx/cjs')
const {requireCourseAccess}=require('../../../lib/services/course-access-guard.ts')
const report=[]
try{
 const u=await newUser('student',75)
 const item={tenant_id:tenant,user_id:u.user_id,course_id:1001,status:'active'}
 const enter=()=>requireCourseAccess(admin,u.user_id,1001)
 const blocked=async reason=>{
   await assert.rejects(enter,e=>e.digest?.startsWith('NEXT_REDIRECT;')&&e.digest.includes('/dashboard/student'))
   report.push(reason)
 }
 await blocked('Sin matrícula ni permiso')
 check(await admin.from('entitlements').insert({...item,source_type:'admin_grant'}))
 assert.equal(check(await admin.rpc('has_course_access',{_user_id:u.user_id,_course_id:1001})),true)
 await blocked('Permiso vigente sin matrícula')
 check(await admin.from('enrollments').insert(item))
 await enter()
 report.push('Matrícula y permiso activos')
 check(await admin.from('entitlements').update({expires_at:new Date(Date.now()-60000).toISOString()})
   .eq('user_id',u.user_id).eq('tenant_id',tenant).eq('course_id',1001).select('user_id').single())
 await blocked('Matrícula con permiso vencido')
 console.log('Comprobaciones',report.length)
}finally{
 await cleanup()
 save('registros/acceso-curso.json',report)
}
