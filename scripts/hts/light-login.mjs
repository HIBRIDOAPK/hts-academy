import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { parse, serializeOuter } from 'parse5'
import { readFile, writeFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Reuse the exact public config already emitted by this build. Never read a
// deployment secret or copy bindings into a browser asset.
export async function writeLoginEntry(stage, target) {
  const dir = join(stage, 'assets', '_next', 'static', 'chunks')
  const database = target?.database ?? 'https://yaygrlfqfkjamlvbdhjq.supabase.co'
  const keys = new Set()
  for (const file of await readdir(dir)) {
    if (!file.endsWith('.js')) continue
    const js = await readFile(join(dir,file),'utf8')
    if (js.includes(database)) {
      if (target && js.includes(target.key)) keys.add(target.key)
      for (const key of js.match(/sb_publishable_[a-zA-Z0-9_-]{20,}/g) ?? []) keys.add(key)
    }
  }
  if (keys.size !== 1 || (target && !keys.has(target.key))) throw Error('Expected one HTS publishable key')
  const result = await build({
    entryPoints:[fileURLToPath(new URL('./login-browser.ts',import.meta.url))],
    write:false, bundle:true, minify:true, platform:'browser', target:'es2020',
    define:{
      'process.env.NEXT_PUBLIC_SUPABASE_URL': JSON.stringify(database),
      'process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY':JSON.stringify([...keys][0]),
      'process.env.NEXT_PUBLIC_PLATFORM_DOMAIN':'undefined',
      'process.env.HTS_PRIVATE_PREVIEW':'"true"',
      'process.env.NODE_ENV':'"production"',
    }
  })
  const js=result.outputFiles[0].contents
  const filename='hts-login-'+createHash('sha256').update(js).digest('hex').slice(0,18)+'.js'
  await writeFile(join(dir,filename),js)
  return { entry: '/_next/static/chunks/'+filename, publishable: [...keys][0] }
}

function* walk(node) {
  yield node
  for (const child of node.childNodes ?? []) yield* walk(child)
}
const attr=(node,key)=>node.attrs?.find(a=>a.name===key)?.value

export function loginShell(html,locale,entry) {
  const nodes=[...walk(parse(html))]
  const styles=nodes.filter(n=>n.tagName==='style'||(n.tagName==='link'&&attr(n,'rel')==='stylesheet'))
  const containers=nodes.filter(n=>n.tagName==='div'&&attr(n,'class')?.split(' ').includes('min-h-svh') &&
    [...walk(n)].some(x=>attr(x,'data-testid')==='login-submit'))
  if(containers.length!==1 || !styles.some(n=>n.tagName==='link')) throw Error('Unexpected HTS login layout')
  const form=serializeOuter(containers[0])
  if(/<script|<iframe|<template|on\w+=["']/i.test(form) || !form.includes('login-remember') ||
    !form.includes('aria-pressed') || !form.includes('<fieldset disabled') || !form.includes('/catalogo')) {
    throw Error('Unsupported HTS login controls')
  }
  return '<!DOCTYPE html><html lang="'+locale+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>HTS Academy · '+(locale==='es'?'Acceso':'Sign in')+'</title>'+
    '<script defer src="'+entry+'"></script>'+styles.map(serializeOuter).join('')+'</head><body><main>'+form+'</main></body></html>'
}
