import {build} from 'esbuild'
import {mkdir,writeFile,cp,readFile,readdir} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const {HTS_QA_SITE:site,HTS_QA_STAGE:dir,LIGHT_QA_ACCESS_AUD:aud,LIGHT_QA_ACCESS_ISSUER:issuer}=process.env
assert(site&&dir&&/^[a-f\d]{64}$/.test(aud)&&/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer))
const files=await readdir(site,{recursive:true})
assert.equal(files.filter(x=>/HT-\d{3}\.html$/.test(x)).length,327)
assert.equal(files.filter(x=>/sim-\d{3}\.webp$/.test(x)).length,327)
for(const file of files){
 if(!/\.(?:html|js|css)$/.test(file))continue
 const text=await readFile(join(site,file),'utf8')
 assert(!/sb_secret_|eyJ[\w-]+\.eyJ|yaygrlfqfkjamlvbdhjq|127\.0\.0\.1:|hts-academy-preview\./.test(text))
}
await mkdir(dir)
await cp(site,join(dir,'assets'),{recursive:true})
await build({entryPoints:['scripts/hts/commercial-qa/gate.ts'],outfile:join(dir,'gate.mjs'),minify:true,format:'esm',bundle:true,platform:'browser',target:'es2022'})
await writeFile(join(dir,'wrangler.json'),JSON.stringify({
 name:'hts-academy-cpu-qa',main:'gate.mjs',compatibility_date:'2026-11-29',workers_dev:true,preview_urls:false,
 assets:{binding:'ASSETS',directory:'assets',html_handling:'auto-trailing-slash',not_found_handling:'none',run_worker_first:true},
 vars:{ACCESS_ISSUER:issuer,ACCESS_AUD:aud},
 observability:{enabled:true,head_sampling_rate:1,logs:{enabled:true,invocation_logs:true}},
},null,2),{flag:'wx'})
