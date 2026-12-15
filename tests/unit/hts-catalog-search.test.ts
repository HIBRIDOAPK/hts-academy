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
  it('retains a valid 160-character subcategory on the return from a product', () => {
    const type = 'IP '.repeat(53) + 'A'
    const product = indexProduct({ ...camera, subcategory: type })
    const filters = { ...catalogSearch({ category: camera.category, need: 'Audio' }), type }
    const restored = catalogSearch(Object.fromEntries(new URLSearchParams(catalogQuery(filters))))
    expect(filterCatalog([product], restored)).toEqual([product])
  })
})


describe('HTS plain-language catalog discovery',()=>{
 const home=indexProduct({...camera,technology:['Wi-Fi'],recommended:'Hogares, tiendas y oficinas'})
 const other=indexProduct({...camera,code:'HT-003',features:[],description:'2 MP sin IR',site:'indoor'})
 it.each(['Cámara para mi casa','CAMRA CON AUDIO','cámaras wifi','cámara que gira','cámara de noche','cámara para negocio','cámara 4 MP','ax01'])('understands %s',q=>{
   expect(filterCatalog([home],catalogSearch({q}))).toEqual([home])
 })
 it.each(['cámara sin internet','cámara con audio','cámara exterior','cámara de noche','cámara para casa','4 MP'])('does not invent %s',q=>{
   expect(filterCatalog([other],catalogSearch({q}))).toEqual([])
 })
 it('limits filters to matching verified rows',()=>{
   expect(filterCatalog([home,other],catalogSearch({need:'Hogar',brand:'Ejemplo',feature:'Audio'}))).toEqual([home])
 })
})
