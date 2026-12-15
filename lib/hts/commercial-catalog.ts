import { z } from 'zod'

export const catalogTable = 'hts_commercial_catalog'
export const catalogBucket = 'hts-catalog'
export const catalogPageSize = 24
export const catalogOrigin = new URL(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').origin
export const productCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9-]{0,39}$/)
export const catalogListFields = 'code,brand,model,category,subcategory,price_usd,price_pen,image_path,site,technology'
export const catalogFields = `${catalogListFields},description,installation,recommended,features,availability`

const optionalText = (max: number) => z.string().trim().max(max).nullable()
const money = z.union([z.number().min(0).max(9_999_999_999.99), z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/)]).nullable()
const flagSet = (max: number) => z.array(z.string().trim().min(1).max(45)).max(max)

export const catalogProduct = z.object({
  code: productCode,
  brand: z.string().trim().min(1).max(100),
  model: z.string().trim().min(1).max(150),
  category: z.string().trim().min(1).max(120),
  subcategory: optionalText(160).optional(),
  description: optionalText(8000).optional(),
  installation: optionalText(100).optional(),
  recommended: optionalText(250).optional(),
  site: z.enum(['indoor', 'outdoor', 'both']).nullable().optional(),
  technology: flagSet(12).optional(),
  features: flagSet(16).optional(),
  price_usd: money.optional(),
  price_pen: money.optional(),
  availability: z.enum(['available', 'unavailable']).nullable().optional(),
  image_path: z.string().regex(/^[a-z0-9][a-z0-9-]{0,80}\.webp$/).nullable().optional(),
}).strict()

export type CatalogProduct = {
  code: string
  brand: string
  model: string
  category: string
  subcategory: string | null
  price_usd: number | null
  price_pen: number | null
  image_path: string | null
  site: 'indoor' | 'outdoor' | 'both' | null
  technology: string[]
  features: string[]
  description: string | null
  installation: string | null
  recommended: string | null
  availability: 'available' | 'unavailable' | null
}

export type CatalogCard = Pick<CatalogProduct, 'code' | 'brand' | 'model' | 'category' | 'subcategory' | 'price_usd' | 'price_pen' | 'image_path' | 'technology' | 'site'>

export const catalogCurrencies = ['USD', 'PEN'] as const
export const priceText = (amount: number, currency: typeof catalogCurrencies[number]) =>
  new Intl.NumberFormat('es-PE', { style: 'currency', currency }).format(amount)

export function productImage(imagePath: string | null) {
  return imagePath ? '/api/hts/catalog-image/' + encodeURIComponent(imagePath) : null
}

export function parseCatalogCsv(source: string) {
  // RFC-style quoted fields and multi-line cells. Reject malformed quoting.
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  let closed = false
  const data = source.replace(/^\uFEFF/, '')
  for (let index = 0; index <= data.length; index++) {
    const char = data[index] ?? '\n'
    if (quoted) {
      if (index === data.length) throw new Error('Comillas sin cerrar.')
      if (char === '"' && data[index + 1] === '"') { field += '"'; index++ }
      else if (char === '"') { quoted = false; closed = true }
      else field += char
    } else if (char === ',' || char === '\r' || char === '\n') {
      row.push(field.trim())
      field = ''
      closed = false
      if (char !== ',') {
        if (row.some(Boolean)) rows.push(row)
        row = []
        if (char === '\r' && data[index + 1] === '\n') index++
      }
    } else if (char === '"' && !field && !closed) quoted = true
    else if (closed || char === '"') throw new Error('Comillas fuera de lugar.')
    else field += char
  }
  const [headers, ...records] = rows
  if (!headers || records.length < 1 || records.length > 500 || new Set(headers).size !== headers.length) {
    throw new Error('El CSV debe tener columnas únicas y entre 1 y 500 productos.')
  }
  const codes = new Set<string>()
  return records.map((cells, index) => {
    if (cells.length !== headers.length) throw new Error(`Columnas incorrectas en la fila ${index + 2}.`)
    const input = Object.fromEntries(headers.map((key, column) => [key,
      ['technology', 'features'].includes(key) ? cells[column].split('|').map(x => x.trim()).filter(Boolean) : cells[column] || null]))
    const parsed = catalogProduct.safeParse(input)
    if (!parsed.success) throw new Error(`Datos o columnas inválidos en la fila ${index + 2}.`)
    if (codes.has(parsed.data.code)) throw new Error(`Código duplicado en la fila ${index + 2}.`)
    codes.add(parsed.data.code)
    return parsed.data
  })
}
