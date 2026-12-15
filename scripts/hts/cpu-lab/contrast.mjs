// Offline reconciliation. Pass the exported registros directory, never a live target.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'

const read = key => JSON.parse(readFileSync(join(process.argv[2],key+'.json'),'utf8').replace(/^\uFEFF/,''))
const remote=read('remote'), tail=read('tail'), {data}=read('contraste-cf')
const version=read('last25')[0].dimensions.scriptVersion
const ray=r=>r.ray.split('-')[0]
const index=new Map(tail.map(t=>[ray(t),t]))
assert.equal(index.size,tail.length)
assert.equal(new Set(remote.map(ray)).size,remote.length)
assert(remote.every(r=>r.version===version))
assert(tail.every(t=>t.version===version&&remote.some(r=>ray(r)===ray(t)&&r.status===t.status&&Math.abs(Date.parse(r.start)-t.time)<3000)))
const round=x=>Math.round(x*1000)/1000
function stats(values){
  if(!values.length)return null
  const a=[...values].sort((x,y)=>x-y), sum=a.reduce((x,y)=>x+y,0)
  const q=p=>a[Math.ceil(p*a.length)-1]
  return {n:a.length,min:a[0],mean:round(sum/a.length),p50:q(.5),p75:q(.75),p95:q(.95),max:a.at(-1),sum:round(sum)}
}
// Independent archived events. Never concatenate samples from two instruments.
const events=read('observability')
const logs=new Map(events.map(e=>[e.ray,e]))
assert.equal(events.length,remote.length)
assert.equal(logs.size,remote.length)
for(const r of remote){
  const event=logs.get(ray(r))
  assert(event && event.version===version && event.status===r.status)
  assert(Math.abs(event.time-Date.parse(r.start))<3000 && Number.isFinite(event.cpu))
  const trace=index.get(ray(r))
  if(trace)assert.deepEqual([trace.cpuTime,trace.outcome,trace.wallTime],[event.cpu,event.outcome,event.wall])
}
const matched=remote.map(r=>({step:r.step,ray:ray(r),elapsed:r.ms,valid:r.valid,cpuLog:logs.get(ray(r)).cpu,cpuTail:index.get(ray(r))?.cpuTime??null}))
const api=r=>r.step!=='shell'&&r.step!=='control'
function series(step){
  const rows=remote.filter(r=>step==='total'||r.step===step||(step==='api'&&api(r)))
  const samples=rows.map(r=>index.get(ray(r))).filter(Boolean)
  const buckets=step==='api'?read('api-cf').data:data[step]
  assert.equal(buckets.length,1)
  const [b]=buckets
  assert.equal(b.dimensions.scriptVersion,version)
  assert.equal(b.dimensions.status,'success')
  assert.equal(b.sum.requests,rows.length)
  const sum=step==='api'?data.total[0].sum.cpuTimeUs-data.shell[0].sum.cpuTimeUs-data.control[0].sum.cpuTimeUs:b.sum.cpuTimeUs
  const cf={sampleInterval:b.avg?.sampleInterval??null,min:b.min?b.min.cpuTime/1000:Math.min(...Object.entries(data).filter(([k])=>!['total','shell','control'].includes(k)).map(([,v])=>v[0].min.cpuTime))/1000,mean:round(sum/rows.length/1000),
    ...Object.fromEntries(Object.entries(b.quantiles).map(([k,v])=>[k.replace('cpuTimeP','p'),v/1000])),
    max:b.max?b.max.cpuTime/1000:Math.max(...Object.entries(data).filter(([k])=>!['total','shell','control'].includes(k)).map(([,v])=>v[0].max.cpuTime))/1000,sum:sum/1000}
  return {requests:rows.length,valid:rows.filter(r=>r.status===200&&r.valid&&(!api(r)||r.calls===8)).length,errorsCF:b.sum.errors,
    errorsTail:samples.filter(t=>t.outcome!=='ok').length,missing:rows.length-samples.length,
    errorsLog:rows.filter(r=>logs.get(ray(r)).outcome!=='ok').length,
    cpuLog:stats(rows.map(r=>logs.get(ray(r)).cpu)),
    cpuMissingTailRecovered:stats(rows.filter(r=>!index.has(ray(r))).map(r=>logs.get(ray(r)).cpu)),
    cpuTail:stats(samples.map(t=>t.cpuTime)),cpuCF:cf,elapsed:stats(rows.map(r=>r.ms)),ttfb:stats(rows.map(r=>r.ttfb))}
}
const groups=Object.fromEntries([...new Set(remote.map(r=>r.step)),'api','total'].map(step=>[step,series(step)]))
assert.deepEqual(data.group25[0].quantiles,read('last25')[0].quantiles)
assert.equal(groups.group25.missing,14)
const ui=read('interactive')
const browser={}
for(const width of [1366,390])for(const mode of ['ssr','api']){
  const rows=ui.filter(r=>r.width===width&&r.mode===mode)
  assert(rows.length===3&&rows.every(r=>r.calls===8&&!r.issues.length&&r.view.name&&r.view.size))
  browser[mode+width]=Object.fromEntries(['ready','action','bytes','requests'].map(k=>[k,stats(rows.map(r=>r[k]))]))
}
const shell=remote.find(r=>r.step==='shell'),single=remote.find(r=>r.step==='single2')
assert(shell.instance===single.instance&&single.seq+1===shell.seq)
console.log(JSON.stringify({version,units:'ms except bytes, counts and sample interval',groups,browser,
  separateCallsNotJourney:round(groups.single2.cpuCF.sum+groups.shell.cpuCF.sum),matched},null,2))
