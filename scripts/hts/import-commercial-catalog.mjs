import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'

const [directory] = process.argv.slice(2)
const key = process.env.HTS_CATALOG_SERVICE_KEY
if (!directory || !key) throw new Error('Provide the extracted directory and the HTS service key in the process environment.')

const origin = 'https://yaygrlfqfkjamlvbdhjq.supabase.co'
const table = 'hts_commercial_catalog'
const bucket = 'hts-catalog'
const fields = new Set(['code', 'brand', 'model', 'category', 'subcategory', 'description', 'installation',
  'recommended', 'site', 'image_path', 'price_usd', 'technology', 'features'])
const products = JSON.parse(await readFile(join(directory, 'catalog.json'), 'utf8'))
if (!Array.isArray(products) || products.length !== 327) throw new Error('Expected 327 source products.')
products.sort((a, b) => a.code.localeCompare(b.code))

const images = await Promise.all(products.map(async (product, index) => {
  const code = 'HT-' + String(index + 1).padStart(3, '0')
  if (product.code !== code || Object.keys(product).some(field => !fields.has(field))
    || ![product.brand, product.model, product.category].every(value => typeof value === 'string' && value.trim())
    || !/^\d{1,10}\.\d{2}$/.test(product.price_usd)
    || !new RegExp('^' + code.toLowerCase() + '-[0-9a-f]{12}\\.webp$').test(product.image_path)) {
    throw new Error('Unexpected source record: ' + code)
  }
  const bytes = await readFile(join(directory, product.image_path))
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12)
  if (bytes.length > 262144 || !product.image_path.endsWith('-' + hash + '.webp') || !/^WEBPVP8[ LX]$/.test(bytes.toString('ascii', 8, 16))) {
    throw new Error('Unexpected image: ' + code)
  }
  return { path: product.image_path, bytes }
}))
const db = createClient(origin, key, { auth: { persistSession: false, autoRefreshToken: false } })
for (let offset = 0; offset < images.length; offset += 8) {
  await Promise.all(images.slice(offset, offset + 8).map(async ({ path, bytes }) => {
    const { error } = await db.storage.from(bucket).upload(path, bytes, {
      contentType: 'image/webp', cacheControl: '31536000', upsert: true,
    })
    if (error) throw new Error(path + ': ' + error.message)
  }))
}
// Existing edits remain intact when a transfer is retried.
const { error } = await db.from(table).upsert(products, { onConflict: 'code', ignoreDuplicates: true, defaultToNull: false })
if (error) throw new Error(error.message)
const { data, error: readError } = await db.from(table).select('code,price_pen,published').in('code', products.map(product => product.code))
if (readError || data?.length !== products.length) throw new Error('Source codes could not be verified.')
console.log(JSON.stringify({
  products: data.length,
  pictures: images.length,
  imageBytes: images.reduce((size, item) => size + item.bytes.length, 0),
  published: data.filter(item => item.published).length,
  withPenPrices: data.filter(item => item.price_pen != null).length,
}))
