import { describe, expect, it } from 'vitest'
import type { CatalogProduct } from '@/lib/hts/commercial-catalog'
import { catalogFacets, catalogQuery, catalogSearch, filterCatalog, indexProduct } from '@/lib/hts/catalog-search'

const camera: CatalogProduct = {
  code: 'HT-001', brand: 'Ejemplo', model: 'AX-01', category: 'CÁMARAS', subcategory: 'IP · FIJA',
  description: '4MP, IR 30 m', installation: null, recommended: null, site: 'both',
  features: ['Micrófono', 'PTZ'], technology: ['IP'], price_usd: 9, price_pen: null,
  availability: null, image_path: null,
}
const rows = [indexProduct(camera), indexProduct({
  ...camera, code: 'HT-002', category: 'Accesorios', model: 'BY-001', subcategory: null,
  description: null, site: null, features: [], technology: [], price_usd: null,
})]

describe('HTS catalog search', () => {
  it.each(['camaras', 'ejemplo ax-01', '4 MP', 'IP fija', 'PTZ microfono', 'infrarrojo', 'ht-001', 'HT001'])(
    'matches %s without requiring the SKU', q => {
      expect(filterCatalog(rows, catalogSearch({ q }))).toEqual([rows[0]])
    },
  )
  it('keeps unknown values out of filters and permits both installation sites', () => {
    for (const site of ['indoor', 'outdoor']) {
      expect(filterCatalog(rows, catalogSearch({ site, resolution: '4 MP', feature: 'PTZ' }))).toEqual([rows[0]])
    }
    expect(catalogFacets(rows)).toMatchObject({ types: ['IP · FIJA'], resolutions: ['4 MP'], pen: false })
    expect(filterCatalog(rows, catalogSearch({ q: 'inexistente' }))).toEqual([])
    expect(filterCatalog(rows, catalogSearch({ currency: 'PEN', min: '0' }))).toEqual([])
    expect(filterCatalog(rows, catalogSearch({ order: 'desc' }))).toEqual(rows)
  })
  it('restores only recognized filters and page, including encoded values', () => {
    const filters = catalogSearch({ q: 'cámara & IP', page: '2', type: 'IP · FIJA', editar: 'HT-001', min: '0' })
    const query = catalogQuery(filters)
    expect(query).not.toContain('editar')
    expect(catalogSearch(Object.fromEntries(new URLSearchParams(query)))).toEqual(filters)
    expect(catalogQuery(catalogSearch({}))).toBe('')
  })
})
