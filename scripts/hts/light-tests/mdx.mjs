import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'
import {chromium} from 'playwright'
import {serialize} from 'next-mdx-remote-client/serialize'
import React from 'react'
import {renderToString} from 'react-dom/server'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'

const opts={bundle:true,write:false,jsx:'automatic',target:'es2022'}
const code=buildSync({...opts,entryPoints:['components/lesson/mdx-boundary.tsx'],format:'esm',platform:'node',packages:'external'}).outputFiles[0].text
// Instantiate with the same React singleton used by react-dom/server.
const {MdxBoundary}=await import('data:text/javascript;base64,'+Buffer.from(code.replace(/from "react(\/jsx-runtime)?"/g,(_,part)=>'from "'+import.meta.resolve('react'+(part||''))+'"')).toString('base64'))
let rendered=0
const child=()=>{rendered++;return React.createElement('span',null,'SSR')}
const panel=defer=>React.createElement(MdxBoundary,{defer},React.createElement(child))
const html=renderToString(panel(true))
assert.equal(rendered,0)
assert.match(html,/data-lesson-pending/)
assert.match(renderToString(panel(false)),/SSR/)
assert.equal(rendered,1)
const result=await serialize({source:'**Prueba local de lectura**'})
assert(result.compiledSource)
const client=buildSync({...opts,format:'iife',minify:true,define:{'process.env.NODE_ENV':'"production"'},stdin:{
 loader:'tsx',resolveDir:process.cwd(),contents:`
 import {hydrateRoot} from 'react-dom/client'
 import {MDXClient} from 'next-mdx-remote-client'
 import {MdxBoundary} from './components/lesson/mdx-boundary'
 hydrateRoot(document.getElementById('content'),<MdxBoundary defer={true}><MDXClient compiledSource={${JSON.stringify(result.compiledSource)}} scope={{}} /></MdxBoundary>)
`}}).outputFiles[0].text
const browser=await chromium.launch()
try{
 const page=await browser.newPage()
 const errors=[]
 page.on('pageerror',error=>errors.push(error.name))
 page.on('console',m=>{if(m.type()==='error')errors.push('console')})
 await page.setContent('<div id="content">'+html+'</div>')
 await page.addScriptTag({content:client})
 await page.getByText('Prueba local de lectura').waitFor({timeout:5000})
 assert.equal(await page.locator('[aria-busy=true]').count(),0)
 assert.equal(errors.length,0)
 const data={workerInitialChildCalls:0,originalSSRChildCalls:1,chromiumRendered:true,errors,scope:'isolated React boundary, default browser policy'}
 writeFileSync(join(process.env.HTS_RESULTS,'registros/mdx.json'),JSON.stringify(data,null,2))
 console.log(data)
}finally{await browser.close()}
