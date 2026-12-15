import rows from 'qa:fixtures'
import { indexProduct } from '@/lib/hts/catalog-search'

const byCode = new Map(rows.map(row => [row.code, row]))
export const catalogItems = codes => codes.map(code => byCode.get(code)).filter(Boolean)
export const publicCatalogIndex = () => rows.map(indexProduct)
export const publishedProduct = code => byCode.get(code)
export const relatedItems = item => rows
  .filter(row => row.category === item.category && row.code !== item.code).slice(0, 3)
