import 'server-only'
import {cache} from 'react'
import { createClient } from '@supabase/supabase-js'
import { catalogFields, catalogTable, type CatalogProduct } from './commercial-catalog'
import { fetchAllRows } from '@/lib/supabase/fetch-all-rows'
import { indexProduct } from './catalog-search'

export const catalogCacheTag = 'hts-public-catalog'

export async function publishedImage(file: string) {
  const {data,error}=await publicClient().from(catalogTable).select('image_path')
    .eq('published',true).eq('image_path',file).limit(1).maybeSingle()
  return !error && data?.image_path===file
}

export async function relatedItems(product: CatalogProduct) {
  const {data}=await publicClient().from(catalogTable).select('brand,model,code,subcategory,category')
    .eq('published',true).eq('category',product.category).neq('code',product.code).order('code').limit(3)
  return data??[]
}

function publicClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

// Only the anonymous published projection can cross the public layout boundary.
// Never use an admin client here, even for a signed-in visitor.
export async function publicCatalogIndex() {
  const db = publicClient()
  const rows = await fetchAllRows(catalogTable, (start, end) =>
    db.from(catalogTable).select(catalogFields, { count: 'exact' }).eq('published', true)
      .order('code').range(start, end).returns<CatalogProduct[]>())
  return rows.map(indexProduct)
}

export async function catalogItems(codes: string[]) {
  if (!codes.length) return []
  const { data, error } = await publicClient().from(catalogTable).select(catalogFields).eq('published', true).in('code', codes).returns<CatalogProduct[]>()
  if (error) throw new Error('No fue posible cargar la ficha', { cause: error })
  return codes.flatMap(code => (data ?? []).filter(product => product.code === code))
}


export const publishedProduct=cache(async(code:string)=>(await catalogItems([code]))[0])
