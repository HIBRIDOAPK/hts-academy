import assert from 'node:assert/strict'
import fs from 'node:fs'
import {join} from 'node:path'
import sharp from 'sharp'
const root=process.env.HTS_RESULTS
const read=n=>JSON.parse(fs.readFileSync(join(root,'registros',n+'.json'),'utf8'))
const stats=arr=>{
 const v=[...arr].sort((a,b)=>a-b),p=n=>v[Math.ceil(n*v.length)-1]
 return {n:v.length,first:arr[0],min:v[0],avg:Math.round(v.reduce((s,x)=>s+x,0)/v.length*1000)/1000,p50:p(.5),p75:p(.75),p95:p(.95),max:v.at(-1)}
}
const summary={}
let sections=''
for(const role of ['teacher','student','admin']){
 const original=read('original-'+role),candidate=read('light-'+role)
 const pairs=[]
 assert.equal(original.length,6)
 for(const old of original){
   const width=old.width,fresh=candidate.rows.find(r=>r.width===width)
   assert(fresh&&old.status===200&&!old.errors.length)
   const paths=['original','light'].map(mode=>'registros/'+mode+'-'+role+'-'+width+'.png')
   const [a,b]=await Promise.all(paths.map(p=>sharp(join(root,p)).removeAlpha().raw().toBuffer({resolveWithObject:true})))
   assert.equal(a.data.length,b.data.length);assert.equal(a.info.width,width)
   let changed=0
   for(let k=0;k<a.data.length;k+=3)if(Math.max(...[0,1,2].map(j=>Math.abs(a.data[k+j]-b.data[k+j])))>24)changed++
   const pct=Math.round(10000*changed/(a.info.width*a.info.height))/100
   const missing=[...new Set(old.links.filter(url=>!fresh.links.includes(url)))]
   pairs.push({width,differencePct:pct,missing,overflow:fresh.overflow})
   sections+='<section><h2>'+role+' · '+width+' px · '+pct+' % de píxeles distintos</h2><div>'+paths.map((p,k)=>'<figure><figcaption>'+(k?'Ligero':'Original')+'</figcaption><a href="'+p+'"><img loading="lazy" src="'+p+'"></a></figure>').join('')+'</div></section>'
 }
 const timings={}
 for(const width of [1366,390]){
  const rows=candidate.rows.filter(r=>r.width===width)
  assert(rows.length===4&&rows.every(r=>r.errors.length===0&&!r.overflow&&r.api.length===1))
  timings[width]=Object.fromEntries(['ready','menu','bytes','requests','cpu','api','reads'].map(k=>[k,stats(rows.map(r=>k==='api'?r.api[0]:k==='reads'?r.reads.length:r[k]))]))
 }
 summary[role]={pairs,timings,tests:candidate.tests,identity:read(role+'-auth').tests}
 console.log(role,pairs.map(p=>p.missing.length),...[1366,390].map(w=>{const r=timings[w];return [r.ready.first,r.ready.p75,r.menu.p75,r.api.p75,r.cpu.avg,r.bytes.max,r.reads.max]}))
}
fs.writeFileSync(join(root,'metricas.json'),JSON.stringify(summary,null,2))
fs.writeFileSync(join(root,'comparacion.html'),'<!doctype html><html lang="es"><meta charset="utf-8"><title>HTS Academy · Comparativa</title><style>body{background:#f6f8fb;color:#122742;font:15px system-ui;padding:20px}section{border-top:2px solid #cfac52;padding:12px 0}section div{display:flex;align-items:flex-start;gap:20px}figure{flex:1;text-align:center;margin:0}img{max-width:100%;box-shadow:0 1px 7px #1232}figcaption{padding:10px}</style><h1>HTS Academy · Comparación de paneles</h1><p>Chromium, 844 px de alto. Imágenes con datos de ensayo. Se cuenta un píxel cuando algún canal RGB cambia en más de 24 niveles. La diferencia no es una puntuación de equivalencia. Pulse cada captura para verla a tamaño real.</p>'+sections+'</html>')
