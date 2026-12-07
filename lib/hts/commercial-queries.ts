import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { unstable_cache } from 'next/cache'
import { catalogFields, catalogListFields, catalogPageSize, catalogTable, type CatalogCard, type CatalogProduct } from './commercial-catalog'

export const catalogCacheTag = 'hts-public-catalog'
type Query = Record<string, string | string[] | undefined>

export function catalogSearch(params: Query) {
  const value = (name: string) => {
    const raw = params[name]
    return typeof raw === 'string' ? raw.trim().slice(0, 120) : ''
  }
  const amount = (key: string) => /^\d{1,9}(?:\.\d{1,2})?$/.test(value(key)) ? Number(value(key)) : null
  return {
    q: value('q').replace(/[%_\\]/g, ' ').replace(/\s+/g, ' ').trim(),
    category: value('category'), technology: value('technology'), feature: value('feature'),
    site: value('site') === 'indoor' || value('site') === 'outdoor' ? value('site') : '',
    currency: value('currency') === 'PEN' ? 'PEN' : 'USD',
    order: ['asc', 'desc'].includes(value('order')) ? value('order') : '',
    min: amount('min'), max: amount('max'),
    page: /^\d{1,3}$/.test(value('page')) ? Math.max(1, Number(value('page'))) : 1,
  }
}

function publicClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

export async function listCatalog(search: ReturnType<typeof catalogSearch>) {
  const price = search.currency === 'PEN' ? 'price_pen' : 'price_usd'
  const first = (search.page - 1) * catalogPageSize
  const db = publicClient()
  let query = db.from(catalogTable).select(catalogListFields, { count: 'exact' }).eq('published', true)
  if (search.q) query = query.ilike('search_text', `%${search.q}%`)
  if (search.category) query = query.eq('category', search.category)
  if (search.technology) query = query.filter('technology', 'cs', '{' + JSON.stringify(search.technology) + '}')
  if (search.feature) query = query.filter('features', 'cs', '{' + JSON.stringify(search.feature) + '}')
  if (search.site) query = query.in('site', [search.site, 'both'])
  if (search.min !== null) query = query.gte(price, search.min)
  if (search.max !== null) query = query.lte(price, search.max)
  if (search.order) query = query.order(price, { ascending: search.order === 'asc', nullsFirst: false })
  const { data, count, error } = await query.order('code').range(first, first + catalogPageSize - 1).returns<CatalogCard[]>()
  if (error?.code === 'PGRST103') return { products: [], count: count ?? 0 }
  if (error) throw new Error('No fue posible cargar el catálogo', { cause: error })
  return { products: data ?? [], count: count ?? 0 }
}

export const catalogFacets = unstable_cache(async () => {
  const { data, error } = await publicClient().from(catalogTable).select('category,technology,features').eq('published', true).limit(1000)
  if (error) throw new Error('No fue posible cargar los filtros', { cause: error })
  const unique = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b, 'es'))
  const rows = data ?? []
  return { categories: unique(rows.map(row => row.category)), technologies: unique(rows.flatMap(row => row.technology)), features: unique(rows.flatMap(row => row.features)) }
}, ['hts-commercial-facets'], { revalidate: 120, tags: [catalogCacheTag] })

export async function catalogItems(codes: string[]) {
  if (!codes.length) return []
  const { data, error } = await publicClient().from(catalogTable).select(catalogFields).eq('published', true).in('code', codes).returns<CatalogProduct[]>()
  if (error) throw new Error('No fue posible cargar la ficha', { cause: error })
  return codes.flatMap(code => (data ?? []).filter(product => product.code === code))
}
