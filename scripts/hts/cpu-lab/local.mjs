import {createRequire} from 'node:module'
import {join} from 'node:path'
import fs from 'node:fs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createInterface} from 'node:readline'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const require=createRequire(process.cwd()+'/package.json')
const {Miniflare,convertV4MiniflareOptions,Response:MFResponse}=require('miniflare')
const {createServerClient}=require('@supabase/ssr')
const {createClient}=require('@supabase/supabase-js')
const env=process.env,dbURL=env.LAB_DB,tenant='00000000-0000-0000-0000-000000000001'
const origin='http://127.0.0.1:3521',dest=env.CPU_OUT,bundle=join(process.cwd(),'scripts/hts/cpu-lab')
assert.equal(dbURL,'http://127.0.0.1:55321')
const save=(name,obj)=>fs.writeFileSync(join(dest,name),JSON.stringify(obj,null,2))
const check=({data,error})=>{if(error)throw Error('lab '+(error.code||error.status));return data}
const admin=createClient(dbURL,env.LAB_ADMIN,{auth:{persistSession:false,autoRefreshToken:false}})
async function account(role='teacher',n=1){
 const password=randomUUID()+'X!4',email='cpu-'+randomUUID()+'@example.invalid'
 const {user}=check(await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{full_name:'QA CPU '+n},app_metadata:{tenant_id:tenant}}))
 const user_id=user.id,tenant_id=tenant
 check(await admin.from('tenant_users').upsert({tenant_id,user_id,role,status:'active'},{onConflict:'tenant_id,user_id'}))
 if(role==='teacher' && n===1)check(await admin.from('course_teacher_assignments').insert({tenant_id,teacher_id:user_id,course_id:1001,status:'active'}))
 const jar=new Map()
 const sdk=createServerClient(dbURL,env.LAB_ANON,{cookies:{getAll:()=>[],setAll:entries=>entries.forEach(({name,value})=>jar.set(name,value))}})
 const {session}=check(await sdk.auth.signInWithPassword({email,password}))
 assert.equal(JSON.parse(Buffer.from(session.access_token.split('.')[1],'base64url')).tenant_role,role)
 return {user_id,token:session.access_token,cookie:[...jar].map(([k,v])=>k+'='+encodeURIComponent(v)).join('; '),jar}
}
import {createServer} from 'node:http'
const {chromium}=require('playwright')
const role=process.argv[2]
assert(['teacher','student','admin'].includes(role))
const reads=[]
const outboundService=async request=>{
 const u=new URL(request.url)
 assert.equal(u.origin,dbURL)
 assert(['HEAD','GET'].includes(request.method))
 const row={endpoint:u.pathname.split('/').pop(),start:performance.now()}
 reads.push(row)
 const r=await fetch(request.url,{method:request.method,headers:Object.fromEntries(request.headers),redirect:'manual'})
 const h=Object.fromEntries(r.headers);delete h['content-encoding'];delete h['content-length']
 const body=request.method==='HEAD'||r.status===204?null:await r.text()
 row.end=performance.now();row.status=r.status
 return new MFResponse(body,{status:r.status,headers:h})
}
const config=source=>convertV4MiniflareOptions({host:'127.0.0.1',port:0,cf:false,workers:[{
 outboundService,name:'cpu-lab',routes:['127.0.0.1/*'],modules:[{path:join(bundle,'probe.js'),contents:source,type:'ESModule'}],
 modulesRoot:bundle,compatibilityDate:'2026-11-29',bindings:{ORIGIN:origin,SUPABASE_URL:dbURL,PUBLIC_KEY:env.LAB_ANON,SERVER_KEY:env.LAB_ADMIN}
}]})
const platform=spawn('pwsh.exe',['-NoProfile','-NonInteractive','-Command',`while(($line=[Console]::ReadLine()) -ne $null){if($line -eq 'ls'){[Console]::WriteLine(((Get-Process -Name workerd -ErrorAction SilentlyContinue).Id -join ','))}else{$p=[Diagnostics.Process]::GetProcessById([int]$line);[Console]::WriteLine([long]$p.TotalProcessorTime.Ticks)}}`],{windowsHide:true,stdio:['pipe','pipe','inherit']})
const lines=createInterface({input:platform.stdout})
async function cpu(cmd){const p=once(lines,'line');platform.stdin.write(cmd+'\n');return (await p)[0]}
const list=async()=> (await cpu('ls')).split(',').filter(Boolean)
const startMF=async source=>{
 const before=await list()
 const mf=new Miniflare(config(source));await mf.ready
 const added=(await list()).filter(p=>!before.includes(p))
 if(added.length!==1){console.log('processes',added.length);await mf.dispose();throw Error('ambiguous PID')}
 return {mf,entry:await mf.getWorker('cpu-lab'),ticks:async()=>Number(await cpu(added[0]))/10000}
}
const source=require('esbuild').buildSync({entryPoints:[join(bundle,role+'.ts')],bundle:true,write:false,minify:true,format:'esm',target:'es2022'}).outputFiles[0].text
const route='/api/hts/'+role+'-summary'
import {shell} from './shell.mjs'
const html=Buffer.from(shell(role))
const report={role,jsBytes:Buffer.byteLength(source),htmlBytes:html.length,tests:[],journeys:[]}
const expect=(label,condition)=>{assert(condition,label);report.tests.push(label)}
const {entry,mf,ticks}=await startMF(source)
const server=createServer(async(req,res)=>{
 try{
  if(req.headers.host!==new URL(origin).host){res.writeHead(404).end();return}
  if(req.url==='/es/cpu-'+role){res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(html);return}
  if(req.url!==route){res.writeHead(404).end();return}
  const r=await entry.fetch(origin+route,{headers:{cookie:req.headers.cookie||'','sec-fetch-site':req.headers['sec-fetch-site']||'unknown'}})
  res.writeHead(r.status,{'content-type':'application/json','cache-control':r.headers.get('cache-control')}).end(await r.text())
 }catch{res.writeHead(502).end()}
})
const browser=await chromium.launch()
const fixture=[]
async function newUser(role,n){const user=await account(role,n);fixture.push(user);return user}
async function get(person,status=200){
 const result=await entry.fetch(origin+route,{headers:{cookie:person.cookie}})
 if(result.status!==status)console.log(reads.map(r=>[r.endpoint,r.status]));assert.equal(result.status,status)
 assert.match(result.headers.get('cache-control'),/no-store/)
 return status===200?result.json():result.text()
}
try{
 server.listen(3521,'127.0.0.1');await once(server,'listening')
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
  const forged=await entry.fetch(origin+route,{headers:{cookie:b.cookie,'x-hts-active-member-role':'admin'}})
  expect('untrusted role ignored',forged.status===403)
 }
 for(const width of [1366,390]){
  const ctx=await browser.newContext({viewport:{width,height:width===390?844:840}})
  await ctx.addCookies([...a.jar].map(([name,value])=>({name,value,url:origin})))
  const page=await ctx.newPage()
  const cdp=await ctx.newCDPSession(page)
  await cdp.send('Network.enable');await cdp.send('Performance.enable')
  if(width===390)await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:75,downloadThroughput:1500000,uploadThroughput:350000,connectionType:'cellular4g'})
  const errors=[]
  page.on('pageerror',()=>errors.push('js'))
  page.on('response',r=>{if(!r.ok())errors.push(r.status())})
  reads.length=0
  const before=await ticks(),start=performance.now()
  await page.goto(origin+'/es/cpu-'+role)
  await page.waitForFunction(()=>document.body.dataset.ready==='true',null,{timeout:5000})
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0)))))
  const ready=Math.round(performance.now()-start)
  const metrics=(await cdp.send('Performance.getMetrics')).metrics
  const processMs=await ticks()-before
  const view=await page.evaluate(()=>({fits:document.documentElement.scrollWidth<=innerWidth,
   course:document.querySelector('#courses').innerText.includes('Introduction to Testing'),
   links:[...document.links].map(a=>a.pathname),api:performance.getEntriesByType('resource').filter(r=>r.name.includes('/api/')).map(r=>Math.round(r.duration))}))
  expect('render '+width,!errors.length&&view.fits&&view.api.length===1&&(role==='admin'?view.links.includes('/es/dashboard/admin/payment-requests'):view.course&&view.links.some(h=>h.includes('/courses/1001'))))
  const startClick=performance.now()
  await page.locator('#menu').click()
  await page.waitForFunction(()=>document.querySelector('#menu').getAttribute('aria-expanded')===(innerWidth>850?'false':'true'))
  const action=Math.round(performance.now()-startClick)
  report.journeys.push({width,ready,action,processMs,apiMs:view.api[0],links:view.links.length,
   browserMs:Object.fromEntries(metrics.filter(m=>['TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration'].includes(m.name)).map(m=>[m.name,Math.round(m.value*10000)/10])),
   reads:reads.map(r=>({endpoint:r.endpoint,status:r.status,from:Math.round(r.start-start),to:Math.round(r.end-start)}))})
  await page.screenshot({path:join(dest,'registros',role+'-local-'+width+'.png')})
  await ctx.close()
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
 save('registros/'+role+'-module.json',report)
 console.log(JSON.stringify({tests:report.tests.length,journeys:report.journeys.map(({reads,...j})=>({...j,reads:reads.length}))}))
}finally{
 await browser.close();server.close();await mf.dispose();platform.stdin.end();lines.close()
 for(const user of fixture){const {error}=await admin.auth.admin.deleteUser(user.user_id);if(error)console.error('local fixture cleanup',error.code)}
}
