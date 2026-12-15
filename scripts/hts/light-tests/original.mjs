import {access,outboundService as testAccess,newUser,cleanup,admin,tenant,check,origin,dest,dbURL,save,Miniflare,convertV4MiniflareOptions,MFResponse} from './fixtures.mjs'
import {chromium} from 'playwright'
import {join,extname} from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {Readable} from 'node:stream'
const env=process.env,bundle=join(env.CPU_LAB,'bundle')
const types={'.js':'ESModule','.mjs':'ESModule','.wasm':'CompiledWasm','.css':'Text'}
const modules=fs.readdirSync(bundle,{recursive:true,withFileTypes:true}).filter(f=>f.isFile()&&types[extname(f.name)]).map(f=>({path:join(f.parentPath,f.name),type:types[extname(f.name)]}))

const integrate=process.argv.includes('--integrated')
const candidate=join(env.CPU_WORK,'candidate')
if(integrate)modules.push({path:join(bundle,'hts-light.js'),type:'ESModule',contents:fs.readFileSync(join(candidate,'bundle','hts-light.js'),'utf8')})
const reads=[]
const outboundService=async request=>{
 const u=new URL(request.url)
 if(u.hostname==='local-test.cloudflareaccess.com')return testAccess(request)
 assert.equal(u.origin,dbURL);const courseCheck=request.method==='POST'&&u.pathname==='/rest/v1/rpc/has_course_access'
 const tracking=request.method==='POST'&&u.pathname==='/rest/v1/lesson_views'
 assert(tracking||courseCheck||['HEAD','GET'].includes(request.method))
 reads.push(u.pathname.split('/').pop())
 const r=await fetch(request.url,{method:request.method,body:(tracking||courseCheck)?await request.text():undefined,headers:Object.fromEntries(request.headers),redirect:'manual'})
 const h=Object.fromEntries(r.headers);delete h['content-encoding'];delete h['content-length']
 const body=request.method==='HEAD'||r.status===204?null:await r.text()
 const options={status:r.status,headers:h}

 return new MFResponse(body,options)
}
const config=(source,debug=false)=>convertV4MiniflareOptions({host:'127.0.0.1',port:0,cf:false,...(debug?{inspectorPort:0}:{}),workers:[{outboundService,name:'cpu-lab',routes:['127.0.0.1/*'],modules:[{path:join(bundle,'cpu-probe.js'),contents:source,type:'ESModule'},...(source.includes('hts-release.js')||source.includes('index.js')?modules:[])],modulesRoot:bundle,compatibilityDate:'2026-11-29',compatibilityFlags:['nodejs_compat'],bindings:{ORIGIN:origin,LIGHT_ENABLED:'true',TENANT_ID:tenant,ACCESS_ISSUER:'https://local-test.cloudflareaccess.com',ACCESS_AUD:'local-test-only',SUPABASE_URL:dbURL,PUBLIC_KEY:env.LAB_ANON,HTS_PRIVATE_PREVIEW:'true',HTS_ADMISSIONS_ENABLED:'true',HTS_MANUAL_ACTIVATION_ENABLED:'true',SUPABASE_SERVICE_ROLE_KEY:env.LAB_ADMIN}}]})
const mf=new Miniflare(config(integrate?fs.readFileSync('scripts/hts/light-entry.mjs','utf8'):'export default {async fetch(r,e,c){return (await import("./hts-release.js")).default.fetch(r,e,c)}}'))
const entry=await mf.getWorker('cpu-lab')
const server=createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,origin)
 if(url.origin!==origin){res.writeHead(404).end();return}
 if(/^\/hts-panel\/[\w-]+\.(webp|js)$/.test(url.pathname)){
  const path=join(candidate,'assets',url.pathname.slice(1))
  res.writeHead(200,{'content-type':extname(path)==='.js'?'text/javascript':'image/webp'}).end(fs.readFileSync(path));return
 }
 if(/^\/(?:_next\/static|brand)\/[\w.~-]+(?:\/[\w.~-]+)*$/.test(url.pathname)){
 const bytes=fs.readFileSync(join(env.CPU_LAB,'assets',url.pathname.slice(1)))
 res.writeHead(200,{'content-type':({'.woff2':'font/woff2','.js':'application/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'})[extname(url.pathname)]||'application/octet-stream','cache-control':'public,max-age=86400'}).end(bytes);return
 }
 const r=await entry.fetch(url.href,{headers:{...access,accept:req.headers.accept||'text/html',cookie:req.headers.cookie||''},redirect:'manual'})
 const h=Object.fromEntries(r.headers);delete h['content-length'];delete h['content-encoding']
 res.writeHead(r.status,h)
 if(r.body)Readable.fromWeb(r.body).pipe(res);else res.end()
 }catch{res.writeHead(502).end()}
})

const browser=await chromium.launch()
const report=[]
try{
 server.listen(3521,'127.0.0.1');await once(server,'listening')
 for(const role of process.argv.slice(2).filter(x=>['teacher','student','admin'].includes(x))){
   const user=await newUser(role,1)
   if(role==='student'){
    const e={tenant_id:tenant,course_id:1001,user_id:user.user_id,status:'active'}
    check(await admin.from('enrollments').insert(e))
    check(await admin.from('entitlements').insert({...e,source_type:'admin_grant'}))
    check(await admin.from('lesson_completions').insert({user_id:user.user_id,lesson_id:1001}))
   }
   const ctx=await browser.newContext({viewport:{width:1366,height:844}})
   await ctx.addCookies([...user.jar].map(([name,value])=>({name,value,url:origin})))
   await ctx.route('**/*',route=>[origin,dbURL].includes(new URL(route.request().url()).origin)?route.continue():route.abort())
   const page=await ctx.newPage()
   const errors=[]
   page.on('pageerror',e=>errors.push(e.name))
   if(integrate){
    const start=origin+'/es/dashboard/'+role
    const paths=role==='admin'?['/users','/courses','/enrollments','/settings','/indicadores']:role==='teacher'?['/courses','/courses/1001','/courses/1001/preview']:['/courses','/courses/1001-introduction-to-testing','/certificates','/progress']
    for(const path of paths.filter(p=>!process.argv.includes('--course')||p.startsWith('/courses/1001-'))){
      const trial={role,path}
      try{
       await page.goto(start,{waitUntil:'commit',timeout:10000})
       await page.waitForFunction(()=>document.body?.dataset.ready==='true',null,{timeout:7000})
       const target=page.locator('a[href="'+new URL(start).pathname+path+'"]').first()
       if(!await target.count()){trial.absent=true;continue}
       if(!await target.isVisible())await target.evaluate(el=>{if(el.closest('details'))el.closest('details').open=true})
       const n=reads.length,begin=performance.now()
       const [response]=await Promise.all([page.waitForNavigation({timeout:11000,waitUntil:'domcontentloaded'}),target.click({timeout:3000})])
       trial.status=response?.status()
       trial.courseChecks=reads.slice(n).filter(x=>x==="has_course_access").length
       trial.destination=new URL(page.url()).pathname
       await page.waitForFunction(course=>document.querySelector('[data-sidebar=trigger]:enabled')&&(course?document.body.innerText.includes('Introduction to Testing')&&document.querySelector('a[href*="/lessons/"]'):document.querySelector('h1,h2')?.innerText.length>1),path.startsWith('/courses/1001-'),{timeout:7000})
       trial.ms=Math.round(performance.now()-begin)
       trial.reads=reads.length-n
       trial.expected=trial.destination===new URL(start).pathname+path
       trial.problem=await page.evaluate(()=>/Something went wrong|Application error|Internal Server Error|No autorizado|Acceso denegado|Ocurrió un error/.test(document.body.innerText))
       if(process.argv.includes('--course')){
        const lesson=page.locator('a[href*="/lessons/"]:visible').first()
        const lessonStart=performance.now()
        await lesson.click({timeout:3000})
        await page.waitForFunction(()=>location.pathname.includes('/lessons/')&&document.querySelector('h1')?.innerText.length>1,null,{timeout:9000})
        trial.lessonHeadingMs=Math.round(performance.now()-lessonStart)
        await page.locator('article:not(:has([aria-busy=true]))').filter({hasText:/\S{3,}/}).first().waitFor({timeout:6000})
        trial.lessonBodyMs=Math.round(performance.now()-lessonStart)
       }
      }catch(err){trial.failure=err.name
       trial.diagnostic=await page.evaluate(()=>({trigger:!!document.querySelector('[data-sidebar=trigger]:enabled'),title:document.body.innerText.includes('Introduction to Testing'),lessonLinks:document.querySelectorAll('a[href*="/lessons/"]').length,headings:document.querySelectorAll('h1,h2').length}))
       await page.screenshot({path:join(dest,'registros','diagnostic-'+role+'.png')})
      }
      finally{report.push(trial);save(process.argv.includes('--course')?'registros/open-course.json':'registros/transitions.json',report)}
    }
    console.log(role,report.filter(x=>x.role===role).map(x=>[x.path,x.status,x.ms,x.failure]))
    await ctx.close();await cleanup();continue
   }
   const res=await page.goto(origin+'/es/dashboard/'+role,{waitUntil:'domcontentloaded'})
   await page.waitForFunction(role=>document.body.innerText.includes(role==='admin'?'Estudiantes activos':'Introduction to Testing')&&document.querySelector('[data-sidebar=trigger]:enabled'),role,{timeout:12000})
   await page.waitForTimeout(750)
   for(const width of [1366,1920,768,430,390,360]){
    await page.setViewportSize({width,height:844})
    await page.waitForTimeout(400)
    const stats=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,title:document.querySelector('h1')?.innerText?.replace(/QA.*/,'QA'),links:[...document.links].map(l=>l.pathname).filter(p=>p.startsWith('/es/dashboard'))}))
    await page.screenshot({path:join(dest,'registros','original-'+role+'-'+width+'.png'),animations:'disabled'})
    report.push({role,width,status:res.status(),...stats,errors})
   }
   save('registros/original-'+role+'.json',report.filter(row=>row.role===role))
   console.log(role,report.at(-1).status,errors.length)
   await ctx.close()
   await cleanup()
 }
} finally {await browser.close();server.close();await cleanup();await mf.dispose()}
