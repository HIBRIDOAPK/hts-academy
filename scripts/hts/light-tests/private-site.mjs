import {access,proof,outboundService,Miniflare,convertV4MiniflareOptions,save} from './fixtures.mjs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const dir=process.env.HTS_QA_STAGE
const host='hts-academy-cpu-qa.megamarket-offcial.workers.dev'
const mf=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,cf:false,workers:[{
 name:'private-site',modules:[{path:join(dir,'gate.mjs'),type:'ESModule'}],modulesRoot:dir,
 routes:[host+'/*'],compatibilityDate:'2026-11-29',outboundService,
 assets:{directory:join(dir,'assets'),binding:'ASSETS',htmlHandling:'auto-trailing-slash',notFoundHandling:'none',hasUserWorker:true},
 bindings:{ACCESS_ISSUER:'https://local-test.cloudflareaccess.com',ACCESS_AUD:'local-test-only'}
}]}))
const report=[]
try{
 const service=await mf.getWorker('private-site')
 for(const [path,expected,headers=access,method='GET'] of [
  ['/es/catalogo',403,{}],['/_hts-qa/catalog.js',403,{}],['/es/catalogo/HT-001',403,{'cf-access-jwt-assertion':await proof({exp:1})}],
  ['/es/catalogo',403,{'cf-access-jwt-assertion':await proof({aud:['other']})}],
  ['/es/catalogo',403,access,'POST'],['/',302],['/es/catalogo',200],['/es/catalogo/HT-001',200],['/es/catalogo/comparar?a=b',200],
  ['/es/catalogo/contacto',200],['/es/catalogo/servicios',200],['/es/auth/login',200],['/api/hts/admin-summary',404],
  ['/_hts-qa/catalog.js',200],['/_hts-qa/catalog.css',200],['/_hts-qa/sim-001.webp',200]
 ]){
  const res=await service.fetch('https://'+host+path,{headers,method,redirect:'manual'})
  const bytes=(await res.arrayBuffer()).byteLength
  report.push({path,status:res.status,expected,bytes})
  assert.equal(res.status,expected,path)
  assert.match(res.headers.get('cache-control'),/no-store/)
  assert(res.headers.get('content-security-policy').includes("frame-ancestors 'none'"))
  if(expected===200)assert(bytes>80)
 }
 console.log('Checks',report.length)
}finally{save('registros/gate.json',report);await mf.dispose()}
