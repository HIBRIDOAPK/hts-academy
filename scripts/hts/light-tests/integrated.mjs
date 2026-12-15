// Local end-to-end transport. Real bundled Worker + local Supabase. Only the
// Access issuer is simulated. Do not run on a public interface or a remote DB.
import {access,outboundService as keys,origin,dbURL,Miniflare,convertV4MiniflareOptions,MFResponse,tenant} from './fixtures.mjs'
import {join,extname} from 'node:path'
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {Readable} from 'node:stream'

export async function startPilot({light=true}={}){
  const env=process.env, dir=env.CPU_LAB, bundle=join(dir,'bundle')
  assert.equal(origin,'http://127.0.0.1:3521')
  assert.equal(dbURL,'http://127.0.0.1:55321')
  assert(!existsSync(join(dir,'wrangler.pilot.json')))
  const types={'.js':'ESModule','.mjs':'ESModule','.wasm':'CompiledWasm','.css':'Text'}
  const main=join(bundle,'pilot.mjs')
  const modules=[{path:main,type:'ESModule'},...readdirSync(bundle,{recursive:true,withFileTypes:true})
    .filter(f=>f.isFile()&&types[extname(f.name)]&&join(f.parentPath,f.name)!==main)
    .map(f=>({path:join(f.parentPath,f.name),type:types[extname(f.name)]}))]
  const reads=[],errors=[]
  const outboundService=async request=>{
    const u=new URL(request.url)
    if(u.hostname==='local-test.cloudflareaccess.com')return keys(request)
    const {method}=request
    if(u.origin!==dbURL||!/^\/(rest|storage|auth)\/v1\//.test(u.pathname)) {
      errors.push('external blocked')
      return new MFResponse(null,{status:403})
    }
    const row={method,resource:u.pathname.split('/')[3],start:performance.now()}
    reads.push(row)
    const headers=new Headers(request.headers)
    for(const name of ['host','content-length','connection','accept-encoding'])headers.delete(name)
    const response=await fetch(u,{method,headers,body:['HEAD','GET'].includes(method)?undefined:await request.arrayBuffer(),redirect:'manual'})
    row.ms=Math.round(performance.now()-row.start);row.status=response.status
    const h=new Headers(response.headers);h.delete('content-length');h.delete('content-encoding')
    const body=method==='HEAD'||[204,205,304].includes(response.status)?null:await response.arrayBuffer()
    return new MFResponse(body,{status:response.status,headers:h})
  }
  const mf=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,cf:false,workers:[{
    name:'hts-pilot-local',modules,modulesRoot:bundle,compatibilityDate:'2026-11-29',compatibilityFlags:['nodejs_compat'],
    routes:['127.0.0.1/*'],outboundService,
    assets:{directory:join(dir,'assets'),binding:'ASSETS',htmlHandling:'none',notFoundHandling:'none',hasUserWorker:true},
    bindings:{ORIGIN:origin,LIGHT_ENABLED:String(light),TENANT_ID:tenant,ACCESS_ISSUER:'https://local-test.cloudflareaccess.com',
      ACCESS_AUD:'local-test-only',SUPABASE_URL:dbURL,PUBLIC_KEY:env.LAB_ANON,HTS_PRIVATE_PREVIEW:'true',
      HTS_ADMISSIONS_ENABLED:'true',HTS_MANUAL_ACTIVATION_ENABLED:'true',SUPABASE_SERVICE_ROLE_KEY:env.LAB_ADMIN}
  }]}))
  await mf.ready
  const entry=await mf.getWorker('hts-pilot-local')
  const server=createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,origin)
      if(url.origin!==origin||req.headers.host!==url.host){res.writeHead(404).end();return}
      const headers=new Headers({...req.headers,...access})
      for(const name of ['host','connection','content-length','accept-encoding'])headers.delete(name)
      const options={method:req.method,headers,redirect:'manual'}
      if(!['GET','HEAD'].includes(req.method)){
        const parts=[];for await(const part of req)parts.push(part)
        options.body=Buffer.concat(parts)
      }
      // Mirror only the immutable files that Cloudflare serves ahead of the Worker.
      if (['GET','HEAD'].includes(req.method) && /^\/(?:_next\/static|hts-panel)\/[\w./-]+$/.test(url.pathname)
          && !url.pathname.includes('..')) {
        const file=join(dir,'assets',url.pathname.slice(1))
        const type={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml',
          '.png':'image/png','.woff2':'font/woff2','.woff':'font/woff'}[extname(file)]
        if(type&&existsSync(file)){
          res.writeHead(200,{'Content-Type':type,'Cache-Control':'public, max-age=86400'})
          res.end(req.method==='HEAD'?undefined:readFileSync(file))
          return
        }
      }
      const response=await entry.fetch(url.href,options)
      const h=Object.fromEntries(response.headers)
      delete h['content-length'];delete h['content-encoding'];delete h['transfer-encoding']
      if(response.headers.getSetCookie?.().length)h['set-cookie']=response.headers.getSetCookie()
      res.writeHead(response.status,h)
      if(response.body)Readable.fromWeb(response.body).on('error',()=>{errors.push('stream');res.destroy()}).pipe(res)
      else res.end()
    }catch(error){errors.push(error.name);if(!res.headersSent)res.writeHead(502);res.end()}
  })
  server.listen(3521,'127.0.0.1')
  await once(server,'listening')
  return {origin,reads,errors,entry,close:async()=>{server.close();server.closeAllConnections();await mf.dispose()}}
}
