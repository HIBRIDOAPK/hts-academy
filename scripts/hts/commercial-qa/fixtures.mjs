// The only network reads in this build go to the isolated local replica.
// Accept this precise synthetic corpus only. Any difference requires review.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import sharp from 'sharp'

const origin = 'http://127.0.0.1:55321'
const fields = 'code,brand,model,category,subcategory,price_usd,price_pen,image_path,site,technology,description,installation,recommended,features,availability'
const sha = data => createHash('sha256').update(data).digest('hex')

function db(key) {
  assert(key, 'Se necesitan LAB_ANON y LAB_ADMIN de la réplica local.')
  return createClient(origin, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch(input, init) {
      assert.equal(new URL(input.url ?? input).origin, origin)
      assert.equal(init.method, 'GET')
      return fetch(input, { ...init, redirect: 'error' })
    } },
  })
}

export async function fixtures() {
  const { data: rows, error, count } = await db(process.env.LAB_ANON)
    .from('hts_commercial_catalog').select(fields, { count: 'exact' })
    .eq('published', true).order('code')
  assert(!error && count === 327 && rows.length === count, 'Réplica incompleta')
  assert.equal(sha(JSON.stringify(rows)), 'cff6735dafaf7db60f3d04802a16173fad300def5b5acf46b1fc183477917226',
    'Los datos no coinciden con las 327 muestras aprobadas')
  const images = new Array(count)
  const store = db(process.env.LAB_ADMIN).storage.from('hts-catalog')
  const queue = rows.entries()
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (const [i, row] of queue) {
      const id = String(i + 1).padStart(3, '0')
      assert(row.code === 'HT-' + id && row.model === 'SIM-QA-' + id && row.image_path === 'sim-' + id + '.webp')
      const { data, error } = await store.download(row.image_path)
      assert(!error && data.type === 'image/webp' && data.size <= 262144)
      images[i] = Buffer.from(await data.arrayBuffer())
    }
  }))
  assert.equal(sha(Buffer.concat(images)), 'd9421df1ec86edd66bb363c700f7bf5696622c78603cf42817dad97a8d2e8859',
    'Las imágenes no son los patrones sintéticos de ensayo')
  assert.equal(new Set(images.map(sha)).size, count)
  for (const bytes of images) {
    const { info } = await sharp(bytes, { limitInputPixels: 84 * 84 }).raw().toBuffer({ resolveWithObject: true })
    assert(info.width === 84 && info.height === 84)
  }
  return { rows, images }
}
