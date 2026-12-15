// Package a clean, isolated vinext build. This never calls a deployment API.
import {cp,copyFile,mkdir,readFile,writeFile,readdir} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {build} from 'esbuild'
import {buildLight} from './build-light.mjs'
import {captureAnonymousLogin} from './capture-anonymous-login.mjs'
const [source,destination,mode]=process.argv.slice(2)
if(!source||!destination||!['--local','--qa'].includes(mode))throw Error('Expected <worker-output> <empty-new-stage> --local|--qa')
const local=mode==='--local'
const name='hts-academy-cpu-qa'
const origin=local?'http://127.0.0.1:3521':'https://hts-academy-cpu-qa.megamarket-offcial.workers.dev'
const database=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY
const aud=process.env.LIGHT_QA_ACCESS_AUD,issuer=process.env.LIGHT_QA_ACCESS_ISSUER
const production='yaygrlfqfkjamlvbdhjq'
if(local ? database!=='http://127.0.0.1:55321'||JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role!=='anon' :
  !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(database)||database.includes(production)||
  !/^sb_publishable_[\w-]{20,}$/.test(key)||!aud||!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer))throw Error('QA settings missing or invalid')
const output=resolve(source), stage=resolve(destination),bundle=join(stage,'bundle')
const config=JSON.parse(await readFile(join(output,'worker.config.json'),'utf8'))
if(config.name!==name || config.previewUrls!==false)throw Error('Expected an isolated build with previews disabled')
await mkdir(stage)
for(const dir of ['assets','bundle'])await cp(join(output,dir),join(stage,dir),{recursive:true})
for(const item of await readdir(stage,{recursive:true,withFileTypes:true})){
  if(!item.isFile()||!(/\.(js|mjs|html|json|map)$/.test(item.name)))continue
  const file=await readFile(join(item.parentPath,item.name),'utf8')
  if(item.name.endsWith('.map')||file.includes(production)||/sb_secret_[\w-]{12,}/.test(file)||(!local&&file.includes('127.0.0.1:55321')))throw Error('Unexpected source map or project reference in '+item.name)
}
for(const file of ['anonymous-login-asset.mjs','commercial-document.mjs','light-entry.mjs']){
  await copyFile(new URL('./'+file,import.meta.url),join(bundle,file==='light-entry.mjs'?'hts-light-entry.mjs':file))
}
const release=(await readFile(new URL('./worker-release-entry.mjs',import.meta.url),'utf8'))
  .replace('hts-academy-preview.megamarket-offcial.workers.dev',new URL(origin).hostname)
  .replace("const worker = 'hts-academy-preview'", "const worker = '"+name+"'")
  .replace('if (!request.headers.has(internalHeader))', 'if (env.HTS_PREVIOUS_WORKER && !request.headers.has(internalHeader))')
await writeFile(join(bundle,'hts-release.js'),release)
await captureAnonymousLogin(stage,config,{origin,database,key})
await buildLight(stage,database,key)
await build({entryPoints:['scripts/hts/pilot-gate.js'],bundle:true,format:'esm',target:'es2022',minify:true,
 external:['./hts-light-entry.mjs'],outfile:join(bundle,'pilot.mjs')})
if(!local){
  const qa={name,main:'bundle/pilot.mjs',workers_dev:true,preview_urls:false,
    compatibility_date:config.compatibilityDate,compatibility_flags:config.compatibilityFlags,
    no_bundle:true,find_additional_modules:true,rules:[
      {type:'ESModule',globs:['**/*.js','**/*.mjs'],fallthrough:true},
      {type:'CompiledWasm',globs:['**/*.wasm'],fallthrough:true},{type:'Text',globs:['**/*.css']}],
    assets:{directory:'assets',binding:'ASSETS',html_handling:'none',not_found_handling:'none',
      run_worker_first:['/*','!/_next/static/*','!/hts-panel/*']},
    vars:{ORIGIN:origin,HTS_PRIVATE_PREVIEW:'true',HTS_ADMISSIONS_ENABLED:'true',HTS_MANUAL_ACTIVATION_ENABLED:'true',
      LIGHT_ENABLED:'true',TENANT_ID:'00000000-0000-0000-0000-000000000001',
      ACCESS_AUD:aud,ACCESS_ISSUER:issuer,SUPABASE_URL:database,PUBLIC_KEY:key}}
  await writeFile(join(stage,'wrangler.pilot.json'),JSON.stringify(qa,null,2),{flag:'wx'})
}
console.log('Isolated stage ready',mode)
