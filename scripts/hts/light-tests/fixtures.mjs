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
const origin='http://127.0.0.1:3521',dest=env.HTS_RESULTS,bundle=join(process.cwd(),'lib/hts/light')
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
 return {sdk,user_id,token:session.access_token,cookie:[...jar].map(([k,v])=>k+'='+encodeURIComponent(v)).join('; '),jar}
}

const issuer='https://local-test.cloudflareaccess.com', audience='local-test-only'
const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify'])
const jwk={...await crypto.subtle.exportKey('jwk',keys.publicKey),kid:'test'}
const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url')
async function proof(extra={}){
 const payload=encode({alg:'RS256',kid:'test'})+'.'+encode({type:'app',aud:[audience],iss:issuer,exp:Date.now()/1000+300,...extra})
 return payload+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,Buffer.from(payload))).toString('base64url')
}
const access={'cf-access-jwt-assertion':await proof()}
const reads=[]
const outboundService=async request=>{
 const u=new URL(request.url)
 if(u.href===issuer+'/cdn-cgi/access/certs')return MFResponse.json({keys:[jwk]})
 assert.equal(u.origin,dbURL)
 assert.notEqual(request.headers.get('apikey'),env.LAB_ADMIN)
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
 modulesRoot:bundle,compatibilityDate:'2026-11-29',bindings:{ORIGIN:origin,SUPABASE_URL:dbURL,PUBLIC_KEY:env.LAB_ANON,TENANT_ID:tenant,LIGHT_ENABLED:'true',HTS_ADMISSIONS_ENABLED:'true',HTS_PRIVATE_PREVIEW:'true',ACCESS_ISSUER:issuer,ACCESS_AUD:audience}
}]})
const fixture=[]
async function newUser(role,n){const user=await account(role,n);fixture.push(user);return user}
async function cleanup(){
 for(const user of fixture.splice(0)){check(await admin.auth.admin.deleteUser(user.user_id))}
}
export {account,newUser,cleanup,admin,tenant,dbURL,check,access,proof,origin,dest,bundle,save,config,reads,outboundService,Miniflare,convertV4MiniflareOptions,MFResponse}
