// Run compile.mjs first, after installing courses.sql in the disposable local database.
import {newUser,cleanup,admin,tenant,check,origin,save,config,reads,Miniflare} from './fixtures.mjs'
import {readFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const stage=join(process.env.CPU_WORK,'candidate')
const mf=new Miniflare(config(readFileSync(join(stage,'bundle','hts-light.js'),'utf8')))
const entry=await mf.getWorker('cpu-lab')
const report={scope:'local',checks:[],rows:[]}
const pass=label=>report.checks.push(label)
const server=createServer(async(req,res)=>{
 try{
  const {pathname,search}=new URL(req.url,origin)
  if(/^\/hts-panel\/[\w-]+\.webp$/.test(pathname)){
   res.writeHead(200,{'content-type':'image/webp'}).end(readFileSync(join(stage,'assets',pathname.slice(1))))
   return
  }
  const r=await entry.fetch(origin+pathname+search,{headers:{accept:req.headers.accept,
   cookie:req.headers.cookie||'','sec-fetch-site':req.headers['sec-fetch-site']||'none'}})
  res.writeHead(r.status,Object.fromEntries(r.headers)).end(await r.text())
 }catch{res.writeHead(502).end()}
})
const request=async(actor,path,status=200,extra={})=>{
 const r=await entry.fetch(origin+path,{headers:{cookie:actor?.cookie||'',...extra}})
 assert.equal(r.status,status,path)
 assert.match(r.headers.get('cache-control'),/no-store/)
 if(status===200)return r.json()
 assert.equal(await r.text(),'')
}
const api=role=>'/api/hts/'+role+'-courses'
const doc=role=>'/es/dashboard/'+role+'/courses'

let browser,id,site,completion
async function exercise(role,user,width){
 const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<768,hasTouch:width<768})
 try{
  await ctx.addCookies([...user.jar].map(([name,value])=>({name,value,url:site})))
  const page=await ctx.newPage(),errors=[]
  page.setDefaultTimeout(6500)
  const cdp=await ctx.newCDPSession(page)
  await cdp.send('Network.enable')
  if(width<768)await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:75,
   downloadThroughput:1500000,uploadThroughput:350000,connectionType:'cellular4g'})
  let bytes=0,requests=0
  cdp.on('Network.loadingFinished',e=>bytes+=e.encodedDataLength)
  page.on('request',r=>{requests++;assert.equal(new URL(r.url()).origin,site)})
  page.on('pageerror',e=>errors.push(e.name))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status())})
  const ready=()=>page.locator('body[data-ready="true"] #title').waitFor()
  async function measure(view,navigate){
   bytes=0;requests=0;reads.length=0
   const start=performance.now()
   await navigate()
   await ready()
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
   const readyMs=Math.round(performance.now()-start)
   assert.deepEqual(errors,[])
   assert.deepEqual(reads.map(r=>r.endpoint),['hts_course_snapshot'])
   assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))
   report.rows.push({view,role,width,readyMs,bytes,requests,dbMs:Math.round(reads[0].end-reads[0].start)})
  }
  await measure('list',()=>page.goto(site+doc(role)))
  const course=page.getByTestId('course-link-'+id)
  assert.equal(await course.innerText(),'Curso de ensayo')
  await page.locator('input[type=search]').fill('inexistente')
  assert.equal(await course.count(),0)
  await page.locator('.course-filters button').click()
  if(role==='teacher'){
   await page.locator('select').last().selectOption('list')
   assert.equal(await page.locator('.course-list .course-card').count(),1)
  }else assert.equal(await page.getByTestId('course-progress-'+id).innerText(),'25%')
  const href=await course.getAttribute('href')
  await measure('detail',()=>page.goto(site+href))
  assert.equal(await page.locator('#title').innerText(),'Curso de ensayo')
  assert((await page.locator('#activity').innerText()).includes('Descripción de ensayo'))
  assert.equal(await page.locator('#courses .entry').count(),role==='teacher'?4:2)
  const path=await page.locator('#create').getAttribute('href')
  if(role==='student'){
   assert.match(path,/\/lessons\/\d+-segunda$/)
   assert.equal(await page.locator('#activity a[href$="/exams"]').count(),1)
   await page.locator('select').first().selectOption('completed')
  }else{
   assert.match(path,/\/lessons\/new$/)
   assert.equal(await page.locator('#activity a[href$="?tab=students"]').count(),1)
   await page.locator('select').first().selectOption('draft')
  }
  assert.equal(await page.locator('#courses .entry').count(),1)
  await page.reload();await ready()
  assert.equal(await page.locator('#create').getAttribute('href'),path)
  await page.goBack();await ready()
  assert.equal(await course.innerText(),'Curso de ensayo')
  await course.click();await ready()
  assert.equal(await page.locator('#title').innerText(),'Curso de ensayo')
  await page.locator('#locale').click();await ready()
  assert.equal(await page.locator('html').getAttribute('lang'),'en')
  assert.equal(await page.locator('#courses .entry').count(),role==='teacher'?4:2)
  assert.deepEqual(errors,[])
  pass(role+' '+width+' filters, order, navigation, reload, EN and links')
 }finally{await ctx.close()}
}
try{
 const teacher=await newUser('teacher',2),other=await newUser('teacher',3),student=await newUser('student',4)
 const data={tenant_id:tenant,title:'Curso de ensayo',description:'Descripción de ensayo',status:'published',author_id:other.user_id}
 id=check(await admin.from('courses').insert(data).select('course_id').single()).course_id
 const scope={tenant_id:tenant,course_id:id}
 const assignment={...scope,teacher_id:teacher.user_id}
 check(await admin.from('course_teacher_assignments').insert(assignment))
 const items=check(await admin.from('lessons').insert(['Primera','Segunda','Borrador','Programada'].map((title,n)=>({
   ...scope,title,sequence:n+1,status:n===2?'draft':'published',content:'Contenido de ensayo',
   publish_at:n===3?new Date(Date.now()+86400000).toISOString():null
 }))).select('id,sequence').order('sequence'))
 check(await admin.from('exams').insert({...scope,title:'Evaluación de ensayo',sequence:1,duration:10,status:'published'}))
 const learner={...scope,user_id:student.user_id,status:'active'}
 const teacherDetail=api('teacher')+'/'+id,studentDetail=api('student')+'/'+id
 await request(null,studentDetail,401)
 await request(student,teacherDetail,403,{'x-hts-active-member-role':'teacher'})
 await request(teacher,studentDetail,403)
 await request(teacher,teacherDetail,404,{'sec-fetch-site':'cross-site'})
 await request(student,studentDetail+'?tenant='+tenant,404)
 await request(student,studentDetail,404)
 const isolated=check(await teacher.sdk.rpc('hts_course_snapshot',{p_tenant:randomUUID(),p_role:'teacher',p_course:id}))
 assert.deepEqual(isolated,[])
 pass('anonymous, role, origin, query and institution guards')
 check(await admin.from('entitlements').insert({...learner,source_type:'admin_grant'}))
 await request(student,studentDetail,404)
 check(await admin.from('enrollments').insert(learner))
 const open=await request(student,studentDetail)
 assert.deepEqual(open.items.map(l=>l.title),['Primera','Segunda'])
 assert(!JSON.stringify(open).includes('Contenido de ensayo'))
 assert.equal(open.courses[0].done,0)
 assert.equal(open.courses[0].exams,1)
 completion={user_id:student.user_id,lesson_id:items[0].id}
 check(await admin.from('lesson_completions').insert(completion))
 const mine=await request(student,api('student'))
 assert.equal(mine.courses[0].next_title,'Segunda')
 assert.equal(mine.courses[0].done,1)
 assert.equal(mine.items,null)
 pass('active enrollment and entitlement, no draft, no scheduled lesson, progress and next item')
 for(const actor of [teacher,other]){
  const result=await request(actor,teacherDetail)
  assert.equal(result.items.length,4)
  assert.equal(result.courses[0].enrolled,1)
 }
 pass('author and assigned teacher')
 const page=doc('teacher')+'/'+id
 for(const [suffix,headers,method] of [['?tab=students'],['?vista=completa'],['/lessons/new'],['',{RSC:'1'}],['',{'Next-Action':'test'},'POST']]){
  const r=await entry.fetch(origin+page+suffix,{method,headers:{accept:'text/html',...headers}})
  // The isolated test build returns 404 when handle() defers to the full application.
  assert.equal(r.status,404)
 }
 pass('delegation for full view, tabs, lesson editor, RSC and server actions')
 server.listen(0,'127.0.0.1');await once(server,'listening')
 site='http://127.0.0.1:'+server.address().port
 browser=await chromium.launch()
 for(const width of [1366,360,768,390]){
  await exercise('teacher',teacher,width)
  await exercise('student',student,width)
 }
 check(await admin.from('course_teacher_assignments').update({status:'inactive'}).match(assignment))
 await request(teacher,teacherDetail,404)
 assert.equal((await request(teacher,api('teacher'))).courses.length,0)
 check(await admin.from('entitlements').update({expires_at:new Date(Date.now()-60000).toISOString()}).match(learner))
 await request(student,studentDetail,404)
 assert.equal((await request(student,api('student'))).courses.length,0)
 assert.equal((await request(other,teacherDetail)).courses[0].enrolled,0)
 pass('assignment revoked and entitlement expired with same cookies')
 check(await student.sdk.auth.signOut({scope:'local'}))
 await request(student,api('student'),403)
 pass('session revocation')
}finally{
 await browser?.close();server.close();await mf.dispose()
 if(completion)check(await admin.from('lesson_completions').delete().match(completion))
 if(id)check(await admin.from('courses').delete().eq('tenant_id',tenant).eq('course_id',id))
 await cleanup()
}
mkdirSync(join(process.env.HTS_RESULTS,'registros'),{recursive:true})
save('registros/courses.json',report)
console.log(JSON.stringify(report))
