// Explicit integration build. Does not alter or publish the current release.
import {build,buildSync} from 'esbuild'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import sharp from 'sharp'

export async function buildLight(stage,database,key){
 const url=new URL(database)
 if(url.origin!==database||!(url.protocol==='https:'||url.hostname==='127.0.0.1'))throw Error('Expected a fixed Supabase origin')
 if(!/^sb_publishable_[\w-]+$/.test(key)&&JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role!=='anon')throw Error('Public key required')
 const text=p=>readFileSync(p,'utf8')
 const root=resolve('lib/hts/light'),browser=join(root,'browser')
 const dir=join(stage,'assets','hts-panel')
 mkdirSync(dir,{recursive:true});mkdirSync(join(stage,'bundle'),{recursive:true})
 function asset(base,ext,data){
  const name=base+'-'+createHash('sha256').update(data).digest('hex').slice(0,16)+ext
  writeFileSync(join(dir,name),data)
  return '/hts-panel/'+name
 }
 const logo=asset('brand','.webp',await sharp('public/brand/hts-academy-original.png').resize(80,80,{fit:'contain',background:'#00000000'}).webp({lossless:true}).toBuffer())
 const panelStyle=text(join(browser,'panel.css')).replaceAll('\r\n','\n')
 const hash=value=>createHash('sha256').update(value).digest('base64')
 const icons={}
 for(const name of 'book users file-text bolt settings logout layout-sidebar world sun help bell dashboard bookmark search receipt currency-dollar chart-bar layout'.split(' ')){
  icons[name]=text('node_modules/@tabler/icons/icons/outline/'+name+'.svg')
 }
 const account=asset('account','.js',buildSync({entryPoints:[join(browser,'account.js')],bundle:true,format:'esm',write:false,minify:true,target:'es2022',define:{
  'process.env.NEXT_PUBLIC_SUPABASE_URL':JSON.stringify(database),
  'process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY':JSON.stringify(key),
  'process.env.HTS_PRIVATE_PREVIEW':'"true"','process.env.NEXT_PUBLIC_PLATFORM_DOMAIN':'undefined'
 }}).outputFiles[0].contents)
 const pages={}
 for(const page of ['teacher','student','admin','teacher-courses','student-courses']){
  const role=page.split('-')[0],coursePage=page!==role
  const style=panelStyle+(coursePage?text(join(root,'courses.css')).replaceAll('\r\n','\n'):'')
  const messages={}
  for(const locale of ['es','en']){
   const obj=JSON.parse(text('messages/'+locale+'.json'))
   messages[locale]={sidebar:obj.sidebar,tour:coursePage?undefined:obj.dashboard[role]?.tour}
  }
  const options={bundle:true,format:'esm',write:false,minify:true,target:'es2022',define:{
   'process.env.NEXT_PUBLIC_SUPABASE_URL':JSON.stringify(database),
   'process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY':JSON.stringify(key),
   'process.env.HTS_PRIVATE_PREVIEW':'"true"','process.env.NEXT_PUBLIC_PLATFORM_DOMAIN':'undefined'
  }}
  const result=await build({...options,entryPoints:[join(browser,'dashboard.js')],
   alias:{'role-view':coursePage?join(root,'courses-view.js'):join(browser,role+'.js')},external:['/hts-panel/*'],
   define:{...options.define,COURSE_PAGE:JSON.stringify(coursePage),ICONS:JSON.stringify(icons),STRINGS:JSON.stringify(messages),LOGO:JSON.stringify(logo),ACCOUNT_URL:JSON.stringify(account)}
  })
  const js=result.outputFiles[0].text
  if(/<\/script/i.test(js))throw Error('Unsafe inline script')
  const html=text(join(browser,'panel.html')).replace('__ROLE__',role)
    .replace('<link rel="stylesheet" href="__STYLE__">',()=>'<style>'+style+'</style>')
    .replace('<script type="module" src="__SCRIPT__"></script>',()=>'<script type="module">'+js+'</script>')
  pages[page]={html,scriptHash:hash(js),styleHash:hash(style)}
 }
 buildSync({stdin:{contents:'import {dashboardHandler} from "./worker"; export const handle=dashboardHandler('+JSON.stringify(pages)+','+JSON.stringify(database)+');export default {async fetch(r,e){return await handle(r,e)??new Response(null,{status:404})}}',resolveDir:root},
   bundle:true,format:'esm',minify:true,target:'es2022',outfile:join(stage,'bundle','hts-light.js')})
}
