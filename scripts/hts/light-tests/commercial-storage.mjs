// Node 24. Run only against the local synthetic catalog. No published rows are modified.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createRequire, registerHooks } from 'node:module'
import { createClient } from '@supabase/supabase-js'
import sharp from 'sharp'
import { admin, dbURL, check, save } from './fixtures.mjs'

assert.equal(dbURL, 'http://127.0.0.1:55321')
assert(process.env.HTS_RESULTS && process.env.LAB_ANON && process.env.LAB_ADMIN)
Object.assign(process.env, {
  HTS_PRIVATE_PREVIEW: 'true',
  NEXT_PUBLIC_SUPABASE_URL: dbURL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY: process.env.LAB_ANON,
  SUPABASE_SERVICE_ROLE_KEY: process.env.LAB_ADMIN,
})
const localFetch = globalThis.fetch
globalThis.fetch = (request, init) => {
  assert.equal(new URL(request.url ?? request).origin, dbURL)
  return localFetch(request, { ...init, redirect: 'error' })
}
registerHooks({resolve(name, context, next) {
  return next(name === 'server-only' ? 'next/dist/compiled/server-only/empty.js' : name, context)
}})
const require = createRequire(import.meta.url)
require('tsx/cjs')
const { GET } = require('../../../app/api/hts/catalog-image/[file]/route.ts')
const { catalogItems, publicCatalogIndex } = require('../../../lib/hts/commercial-queries.ts')
const { catalogTable, catalogBucket } = require('../../../lib/hts/commercial-catalog.ts')
const read = file => GET(new Request('http://127.0.0.1:3521/api/hts/catalog-image/' + file), {
  params: Promise.resolve({file}),
})
const anon = createClient(dbURL, process.env.LAB_ANON, {auth: {persistSession: false, autoRefreshToken: false}})
assert.equal(check(await admin.storage.getBucket(catalogBucket)).public, false)
const store = admin.storage.from(catalogBucket)
const code = 'QA-' + randomUUID().toUpperCase()
const file = code.toLowerCase() + '.webp'
const report = {scope:'Supabase local, ruta de imágenes de la aplicación en Node', published:0, decoded:0, bytes:0}
let uploaded = false
let created = false
try {
  const bytes = await sharp({create: {width:2, height:2, channels:3, background:'#123456'}}).webp().toBuffer()
  check(await store.upload(file, bytes, {contentType:'image/webp', upsert:false}))
  uploaded = true
  check(await admin.from(catalogTable).insert({code, brand:'QA', model:'Ensayo', category:'QA', image_path:file}))
  created = true
  assert.equal(check(await admin.from(catalogTable).select('published').eq('code', code).single()).published, false)
  assert.deepEqual(check(await anon.from(catalogTable).select('code').eq('code', code)), [])
  assert.deepEqual(await catalogItems([code]), [])
  assert((await anon.storage.from(catalogBucket).download(file)).error)
  const denied = await read(file)
  assert.equal(denied.status, 404)
  assert.match(denied.headers.get('cache-control'), /no-store/)
  report.draftHidden = true
  const rows = await publicCatalogIndex()
  assert(!rows.some(row => row.code === code))
  assert.equal(rows.length, 327)
  report.published = rows.length
  report.categories = new Set(rows.map(row => row.category)).size
  assert.equal(new Set(rows.map(row => row.image_path)).size, rows.length)
  const queue = rows.slice()
  await Promise.all(Array.from({length:4}, async () => {
    while (queue.length) {
      const {image_path} = queue.shift()
      const response = await read(image_path)
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('content-type'), 'image/webp')
      assert.match(response.headers.get('cache-control'), /no-store/)
      const data = await response.arrayBuffer()
      await sharp(data).raw().toBuffer()
      report.decoded++
      report.bytes += data.byteLength
    }
  }))
} finally {
  if (created) check(await admin.from(catalogTable).delete().eq('code', code).eq('published', false))
  if (uploaded) check(await store.remove([file]))
}
assert.deepEqual(check(await admin.from(catalogTable).select('code').eq('code', code)), [])
assert.deepEqual(check(await store.list('', {search:file})), [])
report.draftRemoved = true
save('commercial-storage.json', report)
console.log(report)
