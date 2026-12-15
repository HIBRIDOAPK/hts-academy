// Isolate click-to-paint from automation overhead, auth and the network.
import {chromium} from 'playwright'
import {shell} from './shell.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
const browser=await chromium.launch()
const results=[]
try{
 for(const role of ['teacher','student'])for(const width of [1366,390]){
  const ctx=await browser.newContext({viewport:{width,height:width===390?844:840}})
  const page=await ctx.newPage()
  const base='https://lab.invalid'
  const fixture={role,name:'QA',courses:[{id:1001,title:'Introduction to Testing',status:'published',lessons:2,enrolled:1,progress:50,done:1,slug:'1001-introduction-to-testing'}],
    checklist:true,tour:true,submissions:0,activity:[],upcoming:[],recent:[],completed:1,due:0}
  await page.route('**/*',route=>{
    const url=route.request().url()
    if(url===base+'/es/cpu-'+role)return route.fulfill({contentType:'text/html',body:shell(role)})
    if(url===base+'/api/hts/'+role+'-summary')return route.fulfill({json:fixture})
    return route.abort()
  })
  await page.goto(base+'/es/cpu-'+role)
  await page.waitForSelector('body[data-ready=true]',{timeout:4000})
  await page.evaluate(()=>{
    window.framesDone=[]
    document.querySelector('#menu').addEventListener('click',e=>{
      const start=e.timeStamp
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        const menu=document.querySelector('#links')
        window.framesDone.push({ms:Math.round(performance.now()-start),visible:menu.getBoundingClientRect().width>0})
      }))
    },{capture:true})
  })
  for(let i=0;i<6;i++){
    await page.locator('#menu').click()
    await page.waitForFunction(n=>window.framesDone.length===n,i+1,{timeout:2000})
  }
  const rows=await page.evaluate(()=>window.framesDone)
  assert(rows.every((r,i)=>r.visible===((width===390)===(i%2===0))))
  const ms=rows.map(r=>r.ms)
  results.push({role,width,ms,under100:ms.filter(n=>n<=100).length})
  await ctx.close()
 }
 writeFileSync(join(process.env.CPU_OUT,'registros/menu.json'),JSON.stringify(results,null,2))
 console.log(results)
}finally{await browser.close()}
