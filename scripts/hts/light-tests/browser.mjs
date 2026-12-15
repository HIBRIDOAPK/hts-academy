import {newUser,cleanup,admin,tenant,check,access,origin,dest,dbURL,save,Miniflare,config,reads} from './fixtures.mjs'
import {chromium} from 'playwright'
import {join,extname} from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {createInterface} from 'node:readline'
import {spawn} from 'node:child_process'
const stage=join(process.env.CPU_WORK,'candidate')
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

const code=fs.readFileSync(join(stage,'bundle','hts-light.js'),'utf8')
const {entry,mf,ticks}=await startMF(code)
const server=createServer(async(req,res)=>{
 try{
  if(req.headers.host!==new URL(origin).host){res.writeHead(404).end();return}
  const url=new URL(req.url,origin)
  if(/^\/hts-panel\/[\w.-]+\.(js|webp|css)$/.test(url.pathname)){
   const path=join(stage,'assets',url.pathname.slice(1))
   res.writeHead(200,{'content-type':({'.js':'application/javascript','.webp':'image/webp','.css':'text/css'})[extname(path)]}).end(fs.readFileSync(path));return
  }
  if(url.pathname==='/es/auth/login'){res.writeHead(200,{'content-type':'text/plain'}).end('login destination');return}
  const r=await entry.fetch(url.href,{headers:{accept:req.headers.accept,cookie:req.headers.cookie||'','sec-fetch-site':req.headers['sec-fetch-site']||'none',...access}})
  res.writeHead(r.status,Object.fromEntries(r.headers)).end(await r.text())
 }catch{res.writeHead(502).end()}
})
const browser=await chromium.launch()
try{
 server.listen(3521,'127.0.0.1');await once(server,'listening')
 for(const role of process.argv.slice(2)){
  const user=await newUser(role,1)
  if(role==='student'){
   const e={tenant_id:tenant,course_id:1001,user_id:user.user_id,status:'active'}
   check(await admin.from('enrollments').insert(e))
   check(await admin.from('entitlements').insert({...e,source_type:'admin_grant'}))
   check(await admin.from('lesson_completions').insert({user_id:user.user_id,lesson_id:1001}))
  }
  const report={role,rows:[],tests:[]}
  const record=()=>save('registros/light-'+role+'.json',report)
  for(const [iteration,width] of [1366,390,360,430,768,1920,1366,390,1366,390,1366,390].entries()){
   const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:width<768,isMobile:width<768})
   await ctx.addCookies([...user.jar].map(([name,value])=>({name,value,url:origin})))
   const page=await ctx.newPage(),cdp=await ctx.newCDPSession(page)
   page.setDefaultTimeout(5500)
   await cdp.send('Network.enable')
   if(width<768)await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:75,downloadThroughput:1500000,uploadThroughput:350000,connectionType:'cellular4g'})
   let bytes=0,requests=0
   cdp.on('Network.loadingFinished',e=>bytes+=e.encodedDataLength)
   const errors=[]
   page.on('request',r=>{requests++;assert([origin,dbURL].includes(new URL(r.url()).origin))})
   page.on('pageerror',e=>{errors.push(e.name);console.log(e.name,String(e.message).slice(0,55))})
   page.on('response',r=>{if(r.status()>=400)errors.push([new URL(r.url()).pathname,r.status()])})
   reads.length=0
   const before=await ticks(),start=performance.now()
   await page.goto(origin+'/es/dashboard/'+role,{waitUntil:'commit'})
   await page.waitForFunction(role=>document.body?.dataset.ready==='true'&&document.body.innerText.includes(role==='admin'?'Estudiantes activos':'Introduction to Testing')&&document.getElementById('tools')?.hidden===false,role,{timeout:8000}).catch(e=>{console.log(role,width,errors,reads.map(r=>r.status));throw e})
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0)))))
   const ready=Math.round(performance.now()-start),cpu=await ticks()-before
   const view=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,
    links:[...document.links].map(l=>l.pathname).filter(p=>p.startsWith('/es/dashboard')),
    api:performance.getEntriesByType('resource').filter(r=>r.name.includes('/api/')).map(r=>Math.round(r.duration))}))
   const row={width,ready,cpu,bytes,requests,errors,...view,reads:reads.map(r=>[r.endpoint,Math.round(r.end-r.start)])}
   report.rows.push(row);record()
   assert(!view.overflow&&!errors.length&&view.api.length===1)
   if(iteration<6)await page.screenshot({path:join(dest,'registros','light-'+role+'-'+width+'.png')})
   await page.evaluate(()=>{const btn=document.querySelector('#menu');btn.addEventListener('click',e=>requestAnimationFrame(()=>requestAnimationFrame(()=>window.clickMs=Math.round(performance.now()-e.timeStamp))),{once:true})})
   await page.locator('#menu').click()
   await page.waitForFunction(()=>window.clickMs!=null)
   row.menu=await page.evaluate(()=>window.clickMs)
   await page.locator(width<768?'#closeMenu':'#menu').click()
   if(iteration===11){
    await page.locator('#account').click()
    await page.locator('#profile a').first().waitFor({timeout:2000})
    assert(await page.locator('#profile').getByText('QA CPU 1').isVisible())
    report.tests.push('profile')
    await page.locator('#theme').click()
    assert(await page.evaluate(()=>!!localStorage.getItem('theme')))
    report.tests.push('theme')
    await page.locator('#bell').click()
    await page.locator('#notices a').waitFor({timeout:6500})
    assert(!(await page.locator('#notices').innerText()).includes('No se pudieron'))
    report.tests.push('notifications')
    if(role!=='admin'){
     await page.locator('#guide').click()
     await page.locator('dialog[open] h2').waitFor({timeout:2000})
     assert((await page.locator('dialog h2').innerText()).length>1)
     await page.keyboard.press('Escape')
     await page.locator('#checklist button').click()
     await page.locator('#checklist').waitFor({state:'hidden',timeout:4500})
     const pref=check(await admin.from('user_ui_state').select('value').eq('user_id',user.user_id).eq('key','checklist:'+role).single())
     assert.equal(pref.value,'dismissed')
     report.tests.push('guide','saved checklist')
    }
    await page.locator('#account').click()
    await page.locator('#profile button').click()
    await page.waitForURL('**/es/auth/login',{timeout:5000})
    const old=await entry.fetch(origin+'/api/hts/'+role+'-summary',{headers:{...access,cookie:user.cookie}})
    assert([401,403].includes(old.status))
    report.tests.push('logout')
   }
   record()
   await ctx.close()
  }
  console.log(role,report.rows.map(r=>r.ready).join(','),report.tests)
  await cleanup()
 }
}finally{await browser.close();server.close();await mf.dispose();platform.stdin.end();lines.close();await cleanup()}
