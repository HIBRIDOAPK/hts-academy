'use server'

import { revalidatePath, revalidateTag } from 'next/cache'
import { redirect } from 'next/navigation'
import { canManageCatalog } from '@/lib/hts/commercial-admin'
import { catalogBucket, catalogProduct, catalogTable, parseCatalogCsv } from '@/lib/hts/commercial-catalog'
import { catalogCacheTag } from '@/lib/hts/commercial-queries'
import { createAdminClient } from '@/lib/supabase/admin'

function finish(form: FormData, status: string, code?: string): never {
  const locale = form.get('locale') === 'en' ? 'en' : 'es'
  const query = new URLSearchParams({ resultado: status })
  if (code) query.set('editar', code)
  redirect('/' + locale + '/dashboard/admin/landing-page/catalogo?' + query)
}

function refreshCatalog() {
  revalidateTag(catalogCacheTag, 'max')
  revalidatePath('/[locale]/catalogo', 'layout')
}

export async function saveCatalogProduct(form: FormData) {
  if (!await canManageCatalog()) throw new Error('Acceso restringido')
  const optional = (name: string) => (String(form.get(name) ?? '').trim() || null)
  const flags = (name: string) => [...new Set((optional(name) ?? '').split('|').map(x => x.trim()).filter(Boolean))]
  const parsed = catalogProduct.safeParse({
    code: optional('code'), brand: optional('brand'), model: optional('model'), category: optional('category'),
    subcategory: optional('subcategory'), description: optional('description'), installation: optional('installation'),
    recommended: optional('recommended'), site: optional('site'), technology: flags('technology'), features: flags('features'),
    price_usd: optional('price_usd'), price_pen: optional('price_pen'), availability: optional('availability'),
  })
  if (!parsed.success) finish(form, 'datos')
  const product = parsed.data
  const db = createAdminClient()
  const image = form.get('image')
  let imagePath: string | undefined
  if (image instanceof File && image.size > 0) {
    if (image.size > 262144) finish(form, 'imagen', product.code)
    const bytes = new Uint8Array(await image.arrayBuffer())
    const decoder = new TextDecoder()
    if (decoder.decode(bytes.subarray(0, 4)) !== 'RIFF' ||
      !/^WEBPVP8[ LX]$/.test(decoder.decode(bytes.subarray(8, 16)))) finish(form, 'imagen', product.code)
    const digest = await crypto.subtle.digest('SHA-256', bytes)
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('').slice(0, 24)
    imagePath = product.code.toLowerCase() + '-' + hash + '.webp'
    const result = await db.storage.from(catalogBucket).upload(imagePath, bytes, {
      upsert: true, contentType: 'image/webp', cacheControl: '31536000',
    })
    if (result.error) finish(form, 'guardar', product.code)
  }
  const { error } = await db.from(catalogTable).upsert({
    ...product,
    ...(imagePath ? { image_path: imagePath } : {}),
    published: form.get('published') === 'on',
  }, { onConflict: 'code', defaultToNull: false })
  if (error) finish(form, 'guardar', product.code)
  refreshCatalog()
  finish(form, 'guardado', product.code)
}

export async function importCatalogCsv(form: FormData) {
  if (!await canManageCatalog()) throw new Error('Acceso restringido')
  const file = form.get('csv')
  if (!(file instanceof File) || file.size === 0 || file.size > 750000) return finish(form, 'csv')
  let products
  try {
    products = parseCatalogCsv(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()))
  } catch {
    return finish(form, 'csv')
  }
  // Publication is a separate, explicit admin decision. Preserve status on updates.
  if (products.some(product => product.image_path !== undefined)) return finish(form, 'csv')
  const { error } = await createAdminClient().from(catalogTable).upsert(products, {
    onConflict: 'code', defaultToNull: false,
  })
  if (error) return finish(form, 'guardar')
  refreshCatalog()
  finish(form, 'importado')
}
