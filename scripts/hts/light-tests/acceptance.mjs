// Chromium + the exact local QA package. No persistent browser profile, no external traffic.
import {chromium} from 'playwright'
import {randomUUID} from 'node:crypto'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {admin,check,tenant,dbURL,save,dest,origin} from './fixtures.mjs'
import {startPilot} from './integrated.mjs'

const pilot=await startPilot()
const browser=await chromium.launch()
const report={local:true,access:'test signature',trials:[],blocked:[],denied:[]}
const path='registros/integrada.json'
const record=()=>save(path,report)
async function prepare(role){
  const email='hts-pilot-'+randomUUID()+'@example.invalid', password=randomUUID()+'C6!'
  const {user}=check(await admin.auth.admin.createUser({email,password,email_confirm:true,
    user_metadata:{full_name:'QA '+role},app_metadata:{tenant_id:tenant}}))
  try{
    const membership={tenant_id:tenant,user_id:user.id}
    check(await admin.from('tenant_users').upsert({...membership,role,status:'active'},{onConflict:'tenant_id,user_id'}))
    if(role==='teacher')check(await admin.from('course_teacher_assignments').insert({tenant_id:tenant,teacher_id:user.id,course_id:1001,status:'active'}))
    if(role==='student'){
      const item={...membership,course_id:1001,status:'active'}
      check(await admin.from('enrollments').insert(item))
      check(await admin.from('entitlements').insert({...item,source_type:'admin_grant'}))
    }
    return {email,password,user}
  }catch(err){await admin.auth.admin.deleteUser(user.id);throw err}
}
const timeout=13000
async function test(role,width){
  const row={role,width,ms:{},checks:[],errors:[],requests:0,bytes:0}
  report.trials.push(row)
  const {user,email,password}=await prepare(role)
  const dbStart=pilot.reads.length
  const ctx=await browser.newContext({viewport:{width,height:840},isMobile:width<700,hasTouch:width<700,serviceWorkers:'block'})
  ctx.setDefaultTimeout(timeout)
  await ctx.route('**/*',route=>{
    const u=new URL(route.request().url())
    if(![origin,dbURL].includes(u.origin)){report.blocked.push(u.protocol);return route.abort()}
    return route.continue()
  })
  const page=await ctx.newPage()
  page.on('pageerror',e=>row.errors.push(e.name))
  page.on('response',r=>{
    const u=new URL(r.url())
    if(r.status()>=400)row.errors.push([r.status(),u.pathname.slice(0,90)])
    row.requests++
  })
  page.on('requestfinished',async r=>{try{row.bytes+=(await r.sizes()).responseBodySize}catch{}})
  let step=''
  const measure=async (name,action)=>{
    step=name
    const t=performance.now()
    await action()
    row.ms[name]=Math.round(performance.now()-t)
    row.checks.push(name)
    record()
  }
  const goto=path=>page.goto(origin+path,{waitUntil:'commit'})
  const dashboard='/es/dashboard/'+role
  const ready=async()=>{
    await page.waitForFunction(role=>document.body?.dataset.ready==='true'&&document.querySelector('#account')?.textContent&&
      document.body.innerText.includes(role==='admin'?'Estudiantes activos':'Introduction to Testing'),role)
    assert.equal(new URL(page.url()).pathname,dashboard)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  }
  const shot=async label=>{
    // Mask every user-facing account field, including random test aliases.
    await page.screenshot({path:join(dest,'registros',label+'-'+role+'-'+width+'.png'),animations:'disabled',
      mask:[page.locator('#account,#profile:visible,input[type=email]')]})
  }
  try{
    await measure('loginForm',async()=>{
      await goto('/es/auth/login')
      await page.locator('[data-testid=login-submit]:enabled').waitFor()
      const eye=page.locator('form button[type=button]').first()
      await eye.click(); assert.equal(await page.locator('#password').getAttribute('type'),'text')
      await eye.click(); assert.equal(await page.locator('#password').getAttribute('type'),'password')
    })
    await page.fill('#email',email);await page.fill('#password',password)
    await page.getByTestId('login-remember').setChecked(width>700)
    await measure('passwordToDashboard',async()=>{await page.getByTestId('login-submit').click();await ready()})
    await shot('panel')
    const cookie=(await ctx.cookies()).find(c=>c.name.includes('-auth-token'))
    assert(cookie);assert.equal(cookie.expires>0,width>700)
    row.checks.push('rememberPolicy')
    const foreign=role==='admin'?'student':'admin'
    const denied=await ctx.request.get(origin+'/api/hts/'+foreign+'-summary')
    assert.equal(denied.status(),403)
    report.denied.push({role,foreign,status:denied.status()})
    await measure('reload',async()=>{await page.reload({waitUntil:'commit'});await ready()})
    const other=await ctx.newPage()
    await other.goto(origin+dashboard,{waitUntil:'commit'})
    await other.waitForFunction(()=>document.body?.dataset.ready==='true')
    await page.bringToFront()
    await ready()
    row.checks.push('secondTab')
    if(role!=='admin'){
      await measure('courses',async()=>{
        await goto(dashboard+'/courses')
        await page.getByTestId('course-link-1001').waitFor()
      })
      await measure('detail',async()=>{
        await page.getByTestId('course-link-1001').click()
        await page.locator('a[href*="/lessons/1001"]:visible').first().waitFor()
        await page.getByText(/Writing Your First Unit Test/).first().waitFor()
      })
      if(role==='student'){
        await measure('lessonFull',async()=>{
          await page.locator('a[href*="/lessons/1001"]:visible').first().click()
          await page.locator('article').filter({hasText:'Dijkstra'}).first().waitFor()
          assert(!await page.locator('article [aria-busy=true]').count())
        })
        await shot('leccion')
        await measure('lessonReload',async()=>{
          await page.reload({waitUntil:'commit'})
          await page.locator('article').filter({hasText:'Dijkstra'}).first().waitFor()
        })
        const views=check(await admin.from('lesson_views').select('lesson_id').eq('user_id',user.id).eq('lesson_id',1001))
        assert.equal(views.length,1)
        row.checks.push('oneTrackingRow')
        if(process.argv.includes('--progress')){
          await measure('completeToNextBody',async()=>{
            await page.getByTestId('lesson-complete-toggle').click()
            await page.waitForURL('**/lessons/1002-*')
            await page.locator('article').filter({hasText:'watch it go green'}).first().waitFor()
          })
          const count=async()=>check(await admin.from('lesson_completions').select('lesson_id').eq('user_id',user.id).eq('lesson_id',1001)).length
          assert.equal(await count(),1)
          await page.reload({waitUntil:'commit'})
          await page.locator('article').filter({hasText:'watch it go green'}).first().waitFor()
          assert.equal(await count(),1)
          const current=await ctx.request.get(origin+'/api/hts/student-summary')
          assert.equal((await current.json()).courses.find(c=>c.slug.startsWith('1001-')).progress,50)
          row.checks.push('halfProgressAfterRSCAndReload')
        }
      }
      await measure('return',async()=>{await goto(dashboard);await ready()})
    }else{
      await measure('users',async()=>{
        await goto(dashboard+'/users')
        await page.locator('[data-sidebar=trigger]:enabled').first().waitFor()
        assert(await page.getByText(/Usuarios|Estudiantes/).first().isVisible())
      })
      await page.goBack({waitUntil:'commit'});await ready()
    }
    await measure('logout',async()=>{
      await page.locator('#account').click()
      await page.locator('#profile button').click()
      await page.waitForURL('**/auth/login')
      await other.waitForURL('**/auth/login')
      assert(!(await ctx.cookies()).some(c=>c.name.includes('-auth-token')))
    })
    row.complete=true
  }catch(error){
    row.failure={step,type:error.name,route:new URL(page.url()).pathname}
    row.dom=await page.evaluate(()=>({title:document.title?.slice(0,56),ready:document.body?.dataset.ready,articles:document.querySelectorAll('article').length,buttons:document.querySelectorAll('button').length,alert:!!document.querySelector('[role=alert]')?.innerText})).catch(()=>null)
    console.log('failed',step,error.name,row.dom,row.errors.slice(0,5))
  }finally{
    row.db=pilot.reads.slice(dbStart).map(({method,resource,status,ms})=>[method,resource,status,ms])
    await ctx.close();check(await admin.auth.admin.deleteUser(user.id))
    record()
    console.log(role,width,row.ms,row.complete)
  }
}
try{
  const denied=await pilot.entry.fetch(origin+'/es/dashboard/admin')
  assert.equal(denied.status,403)
  report.noAccess=denied.status
  for(const width of [1366,390])for(const role of ['student','teacher','admin']){
    if(process.argv.includes('--quick')&&!(width===1366&&role==='student'))continue
    if(process.env.PILOT_ONLY&&!process.env.PILOT_ONLY.includes(role+'-'+width))continue
    await test(role,width)
    if(!report.trials.at(-1).complete)throw Error('Incomplete role')
  }
  assert(!report.trials.some(r=>r.errors.length))
  assert.deepEqual(pilot.errors,[])
  report.complete=true
}finally{
  record();await browser.close();await pilot.close()
  report.closed=true;record()
}
