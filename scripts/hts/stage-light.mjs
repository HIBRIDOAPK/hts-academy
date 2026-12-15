// Opt-in staging for an isolated QA build only. Does not call Wrangler.
import {copyFile,readFile,writeFile,access} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {buildLight} from './build-light.mjs'
const {LIGHT_QA_ORIGIN:origin,LIGHT_QA_DATABASE:database,LIGHT_QA_PUBLIC_KEY:key,LIGHT_QA_TENANT:tenant,
 LIGHT_QA_ACCESS_AUD:aud,LIGHT_QA_ACCESS_ISSUER:issuer}=process.env
if(!process.argv[2]||!/^https:\/\/hts-[a-z0-9-]+-qa\.[a-z0-9-]+\.workers\.dev$/.test(origin??'')||
 !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(database??'')||!tenant||!key||!aud||!issuer)
 throw Error('Missing isolated QA settings')
if(database==='https://yaygrlfqfkjamlvbdhjq.supabase.co')throw Error('Production is not allowed')
const stage=resolve(process.argv[2])
const config=JSON.parse(await readFile(join(stage,'wrangler.jsonc'),'utf8'))
if(config.name!=='hts-academy-preview'||config.main!=='bundle/hts-release.js')throw Error('Use a private staging copy')
const dest=join(stage,'wrangler.light.json')
try{await access(dest);throw Error('Use a new directory')}catch(error){if(error.code!=='ENOENT')throw error}
await buildLight(stage,database,key)
await copyFile(new URL('./light-entry.mjs',import.meta.url),join(stage,'bundle','hts-light-entry.mjs'))
// Never bind previous production services to the QA Worker. Do not copy production secrets.
const qa={name:new URL(origin).hostname.split('.')[0],main:'bundle/hts-light-entry.mjs',
 compatibility_date:config.compatibility_date,compatibility_flags:config.compatibility_flags,
 workers_dev:true,preview_urls:false,no_bundle:true,find_additional_modules:true,rules:config.rules,assets:config.assets,
 vars:{HTS_PRIVATE_PREVIEW:'true',LIGHT_ENABLED:'false',ORIGIN:origin,SUPABASE_URL:database,PUBLIC_KEY:key,
 TENANT_ID:tenant,ACCESS_AUD:aud,ACCESS_ISSUER:issuer}}
await writeFile(dest,JSON.stringify(qa,null,2),{flag:'wx'})
