import type { CatalogProduct } from './commercial-catalog'

type Query = Record<string, string | string[] | undefined>

export function catalogSearch(params: Query) {
  const value = (name: string) => {
    const raw = params[name]
    return typeof raw === 'string' ? raw.trim().slice(0, 120) : ''
  }
  const amount = (key: string) => /^\d{1,9}(?:\.\d{1,2})?$/.test(value(key)) ? Number(value(key)) : null
  return {
    q: value('q'), category: value('category'), technology: value('technology'), feature: value('feature'),
    type: value('type'), resolution: value('resolution'),
    site: ['indoor', 'outdoor'].includes(value('site')) ? value('site') : '',
    currency: value('currency') === 'PEN' ? 'PEN' : 'USD',
    order: ['asc', 'desc'].includes(value('order')) ? value('order') : '',
    min: amount('min'), max: amount('max'),
    page: /^\d{1,3}$/.test(value('page')) ? Math.max(1, Number(value('page'))) : 1,
  }
}

export type CatalogFilters = ReturnType<typeof catalogSearch>

export function catalogQuery(filters: CatalogFilters) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value === null || value === '' || (key === 'page' && value === 1) || (key === 'currency' && value === 'USD')) continue
    query.set(key, String(value))
  }
  return query.toString()
}

const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/(\d)\s*mp\b/g, '$1mp').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

export function indexProduct(product: CatalogProduct) {
  const { description, installation, recommended, features, code, brand, model, category, subcategory, price_usd, price_pen, image_path, technology } = product
  const card = { code, brand, model, category, subcategory, price_usd, price_pen, image_path, technology, site: product.site }
  const site = product.site === 'both' ? 'interior exterior' : product.site === 'indoor' ? 'interior' : product.site === 'outdoor' ? 'exterior' : ''
  const specs = normalize([card.subcategory, description, ...features].join(' '))
  const camera = normalize(card.category) === 'camaras'
  const resolutions = camera ? Array.from(new Set(Array.from(
    (description || '').matchAll(/\b(\d{1,2}(?:[.,]\d)?)\s*mp\b/gi), m => m[1].replace(',', '.') + ' MP'
  ))) : []
  const tags = features.slice()
  if (camera && /\b(ir|infrarrojos?|infrarroja[s]?)\b/.test(specs) && !/\bsin (ir|infrarrojos?)\b/.test(specs)) tags.push('Infrarrojo')
  const text = normalize([card.brand, card.model, card.code, card.category, card.subcategory, description, installation,
    recommended, site, ...card.technology, ...tags].join(' '))
  return { ...card, text, resolutions, tags, type: camera ? card.subcategory : null }
}

export type IndexedProduct = ReturnType<typeof indexProduct>

export function filterCatalog(index: IndexedProduct[], filters: CatalogFilters) {
  // Keep SKU fragments together. Splitting HT-001 matched unrelated model numbers.
  const sku = /^HT[- ]?\d+$/i.test(filters.q) ? filters.q.replace(/[- ]/, '').toUpperCase() : ''
  const words = normalize(filters.q).split(' ').filter(Boolean)
  const price = filters.currency === 'PEN' ? 'price_pen' : 'price_usd'
  const rows = index.filter(p => {
    const amount = p[price]
    return (!filters.category || p.category === filters.category)
      && (!filters.type || p.type === filters.type)
      && (!filters.resolution || p.resolutions.includes(filters.resolution))
      && (!filters.technology || p.technology.includes(filters.technology))
      && (!filters.feature || p.tags.includes(filters.feature))
      && (!filters.site || p.site === filters.site || p.site === 'both')
      && (filters.min === null || (amount !== null && amount >= filters.min))
      && (filters.max === null || (amount !== null && amount <= filters.max))
      && (sku ? p.code.replaceAll('-', '').startsWith(sku) : words.every(word => p.text.includes(word)))
  })
  if (filters.order) rows.sort((a, b) => {
    const left = a[price], right = b[price]
    if (left === null) return right === null ? 0 : 1
    if (right === null) return -1
    return filters.order === 'asc' ? left - right : right - left
  })
  return rows
}

export function catalogFacets(rows: IndexedProduct[]) {
  const unique = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))
  return {
    categories: unique(rows.map(row => row.category)),
    technologies: unique(rows.flatMap(row => row.technology)),
    features: unique(rows.flatMap(row => row.tags)),
    types: unique(rows.flatMap(row => row.type ? [row.type] : [])),
    resolutions: unique(rows.flatMap(row => row.resolutions)),
    pen: rows.some(row => row.price_pen !== null),
  }
}
