// From the repo root with Node 24 and the local LAB_ANON and LAB_ADMIN in the
// process environment: node scripts/hts/commercial-qa/build.mjs
// Use only behind the QA Access gate, including every HTML and image request.
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fixtures } from './fixtures.mjs'

const here = import.meta.dirname
const output = join(tmpdir(), 'hts-cpu-14-2', 'qa-catalog-site')
const source = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
const { rows, images } = await fixtures()
const css = source('app/(hts-comercial)/[locale]/catalogo/catalog.module.css')
  .replaceAll(':global(.hts-quote)', '.hts-quote')
const classes = [...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(m => [m[1],m[1]])

// Replace only the outbound actions and server transports in this QA bundle.
// Fail closed on source drift. Never include real recipients or deployment URLs.
function replaceOnce(input, pattern, value) {
  assert(input.match(pattern), 'Cambió el componente de origen. Revisar antes de compilar.')
  return input.replace(pattern, () => value)
}
function controls(input) {
  input = replaceOnce(input, /const origin=catalogOrigin\.startsWith\([^\n]+/, "const origin=''")
  input = replaceOnce(input, /export function ShareProduct\(\)[\s\S]*?(?=export function CompareButton)/,
    `export function ShareProduct() {
      const [open, toggle] = useState(false)
      return <>
        <button aria-expanded={open} type="button" onClick={() => toggle(!open)}>Ver enlace privado</button>
        {open && <span className="qa-link" role="status">{location.pathname}</span>}
      </>
    }\n`)
  return replaceOnce(input, /\{valid\?<\>[\s\S]*?<\/>:/,
    `{valid?<details className="qa-preview">
      <summary>{items.length>1?'Ver cotización de la selección':'Ver cotización'}</summary>
      <p>{decodeURIComponent(text)}</p><small>Vista previa de WhatsApp. No se envía ningún mensaje.</small>
    </details>:`)
}
function contact(input) {
  return replaceOnce(input, /<div className=\{styles.actions\}>[\s\S]*?<\/div>/,
    `<p>WhatsApp está desactivado durante esta prueba. Puedes revisar el mensaje antes de salir del catálogo.</p>
    <div className={styles.actions}>
      <a href="/es/catalogo" className={styles.button}>Elegir equipos</a>
      <a href="/es/catalogo/comparar" className={styles.textLink}>Comparar por código</a>
    </div>`)
}
function catalog(input) {
  // Keep the real page size and currency formatting. No runtime schema compiler
  // or editable catalog in the browser. Only the frozen published rows can resolve.
  const start = input.indexOf('export const catalogCurrencies')
  const end = input.indexOf('export function parseCatalogCsv')
  const size = input.match(/export const catalogPageSize = \d+/)?.[0]
  assert(start > 0 && end > start && size)
  return size + `
    export const catalogOrigin = ''
    export const productCode = { safeParse(input: unknown) {
      const data = typeof input === 'string' ? input.trim().toUpperCase() : ''
      return {success:/^[A-Z0-9][A-Z0-9-]{0,39}$/.test(data), data}
    } }
  ` + input.slice(start, end).replace('/api/hts/catalog-image/', '/_hts-qa/')
}

const plugin = { name: 'hts-qa', setup(api) {
  const virtual = {
    'qa:fixtures': 'export default ' + JSON.stringify(rows),
    'next/link': "export { Link as default } from './adapters'",
    'next/image': "export { Image as default } from './adapters'",
    'next/form': "export { Form as default } from './adapters'",
    'next/navigation': "export { notFound } from './adapters'",
    '@/lib/hts/commercial-queries': "export * from './queries'",
    '@/lib/hts/commercial-catalog': catalog(source('lib/hts/commercial-catalog.ts')),
    'catalog.module.css': 'export default ' + JSON.stringify(Object.fromEntries(classes)),
  }
  api.onResolve({filter: /.*/}, args => {
    const key = args.path.endsWith('/catalog.module.css') ? 'catalog.module.css' : args.path
    if (Object.hasOwn(virtual,key)) return {path:key, namespace:'qa'}
  })
  api.onLoad({filter: /.*/, namespace: 'qa'}, ({path}) => ({contents:virtual[path], loader:'ts', resolveDir:here}))
  api.onLoad({filter: /commercial-controls\.tsx$/}, ({path}) => ({contents:controls(source(path)), loader:'tsx'}))
  api.onLoad({filter: /[\\/]contacto[\\/]page\.tsx$/}, ({path}) => ({contents:contact(source(path)), loader:'tsx'}))
} }

async function compile(server) {
  const result = await build({
    entryPoints: [join(here, server ? 'server.jsx' : 'client.jsx')],
    bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, jsx: 'automatic',
    platform: server ? 'node' : 'browser', plugins: [plugin],
    banner: server ? {js: "import { createRequire } from 'node:module'; const require = createRequire(" +
      JSON.stringify(import.meta.url) + ");"} : undefined,
    define: {'process.env.NODE_ENV':'"production"', 'process.env.HTS_PRIVATE_PREVIEW':'"true"'},
  })
  return result.outputFiles[0]
}

const client = await compile(false)
const server = await compile(true)
const { documentFor } = await import('data:text/javascript;base64,' + Buffer.from(server.contents).toString('base64'))
const files = new Map([
  ['_hts-qa/catalog.js', client.text],
  ['_hts-qa/catalog.css', css + '\n' + source(join(here, 'qa.css'))],
  ['_hts-qa/brand.webp', readFileSync('public/brand/hts-commercial-mark.webp')],
])
for (const [index, product] of rows.entries()) {
  files.set('_hts-qa/' + product.image_path, images[index])
  files.set('es/catalogo/' + product.code + '.html', await documentFor(product.code))
}
for (const page of ['servicios', 'contacto', 'comparar']) {
  files.set('es/catalogo/' + page + '.html', await documentFor(page))
}
files.set('es/auth/login.html', await documentFor('login'))
const root = await documentFor('catalogo')
for (const path of ['index.html', 'es.html', 'es/catalogo.html']) files.set(path,root)

for (const [name, content] of files) {
  if (typeof content !== 'string') continue
  assert(!content.includes(process.env.LAB_ANON) && !content.includes(process.env.LAB_ADMIN))
  assert(!/localhost|127\.0\.0\.1|supabase|wa\.me|\b51\d{9}\b|mailto:|\beval\(|new Function\(|https:\/\/(?!react\.dev\/errors\/)/i.test(content),
    'Referencia no permitida en ' + name)
  if (name.endsWith('.html')) {
    assert(content.includes('Prueba privada') && !content.includes('__QA_CATALOG__'))
    assert(!/(?:href|src|action)="(?!\/(?!\/))|<style|<script(?! type="module" src="\/_hts-qa\/catalog.js")/i.test(content))
  }
}
// Never ship a stale build, hidden files, symlinks or temporary source maps.
if (existsSync(output)) {
  for (const file of readdirSync(output, { recursive: true, withFileTypes: true })) {
    const name = relative(output, join(file.parentPath, file.name)).replaceAll('\\', '/')
    assert(file.isDirectory() || (file.isFile() && files.has(name)), 'Usar un directorio de salida limpio')
  }
}
for (const dir of ['_hts-qa', 'es/catalogo', 'es/auth']) mkdirSync(resolve(output,dir), {recursive:true})
for (const [name, bytes] of files) writeFileSync(join(output,name), bytes)
console.log({documents: [...files.keys()].filter(x => x.endsWith('.html')).length,
  products: rows.length, categories: new Set(rows.map(p => p.category)).size,
  decoded: images.length, files: files.size, bytes: [...files.values()].reduce((n,x)=>n + Buffer.byteLength(x),0)})
