import type { CatalogProduct } from './commercial-catalog'

type Query = Record<string, string | string[] | undefined>

export function catalogSearch(params: Query) {
  const value = (name: string) => {
    const raw = params[name]
    return typeof raw === 'string' ? raw.trim().slice(0, name === 'type' ? 160 : 120) : ''
  }
  const amount = (key: string) => /^\d{1,9}(?:\.\d{1,2})?$/.test(value(key)) ? Number(value(key)) : null
  return {
    q: value('q'), brand: value('brand'), need: value('need'), channel: value('channel'), capacity: value('capacity'), category: value('category'), technology: value('technology'), feature: value('feature'),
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


export const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/wi[\s-]*fi/g,'wifi').replace(/(\d)\s*mp\b/g, '$1mp').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const uses: [string,RegExp][] = [
  ['Hogar', /\b(hogares?|hogar|casas?|viviendas?|residencial)\b/],
  ['Negocio', /\b(negocios?|tiendas?|comercios?|locales comerciales)\b/],
  ['Oficina', /\boficinas?\b/], ['Hotel', /\b(hotel|hoteles)\b/],
]
const aliases: Record<string,string> = {
  camra:'camara',camras:'camara',camaraas:'camara',camaras:'camara',camraas:'camara',camara:'camara',
  camarasip:'camara ip',camaraip:'camara ip',camaraswifi:'camara wifi',
  microfonos:'microfono',alarmas:'alarma',grabadores:'grabador',sensores:'sensor',
  exteriores:'exterior',interiores:'interior',hikvison:'hikvision',hivkision:'hikvision',
  grabdor:'grabador',wiffi:'wifi', videoporteros:'video portero',videoportero:'video portero',
}
export function indexProduct(product: CatalogProduct) {
  const {description, recommended, features, code, brand, model, category, subcategory, price_usd, price_pen, image_path, technology, site} = product
  const specs = normalize([subcategory,description,...features].join(' '))
  const camera = normalize(category)==='camaras' && !/\b(accesorio|modulo)\b/.test(normalize(subcategory||''))
  const resolutions = camera ? [...new Set(Array.from((description||'').matchAll(/\b(\d{1,2}(?:[.,]\d)?)\s*mp\b/gi), m => m[1].replace(',', '.') + ' MP'))] : []
  const tags = new Set(features)
  if(camera && /\b(ir|infrarrojos?|infrarrojas?)\b/.test(specs) && !/\bsin (ir|infrarrojos?)\b/.test(specs))tags.add('Infrarrojo')
  if(camera && /\bcolorvu\b/.test(specs))tags.add('ColorVu')
  if(/\bacusense\b/.test(specs))tags.add('AcuSense')
  if(camera && /\b(vision nocturna|night vision)\b/.test(specs))tags.add('Visión nocturna')
  if(tags.has('Micrófono')||tags.has('Audio bidireccional'))tags.add('Audio')
  const audience=normalize(recommended||'')
  const needs=uses.filter(([,regex])=>regex.test(audience)).map(([name])=>name)
  if(site==='both'||site==='outdoor')needs.push('Exterior')
  if(site==='both'||site==='indoor')needs.push('Interior')
  if(tags.has('Audio'))needs.push('Audio')
  const channel = normalize(category)==='grabadores' ? (subcategory||'').match(/\b(\d+)\s*CH\b/i)?.[1]||'' : ''
  const capacity=normalize(category)==='almacenamiento' ? (description||'').match(/\b\d+\s*(?:TB|GB)\b/i)?.[0].toUpperCase().replace(/\s+/g,'')||'' : ''
  const text=normalize([brand,model,code,category,subcategory,description,product.installation,recommended,...technology,...tags,...needs].join(' '))
  return {code,brand,model,category,subcategory,price_usd,price_pen,image_path,technology,site,text,
    resolutions,tags:[...tags],type:subcategory,channel,capacity,needs,camera,modelKey:normalize(model).replaceAll(' ','')}
}
export function productName(p:Pick<CatalogProduct,'category'|'subcategory'|'site'>) {
 const type=p.subcategory||p.category
 if(normalize(p.category)==='camaras'&&!/accesorio|modulo/.test(normalize(type))){
   if(p.site==='outdoor')return 'Cámara para exteriores'
   if(p.site==='indoor')return 'Cámara para interiores'
   if(p.site==='both')return 'Cámara para interior y exterior'
 }
 if(/^DVR\b|^NVR\b/.test(type))return 'Grabador '+type.split(' ')[0]
 return type
}

export type IndexedProduct=ReturnType<typeof indexProduct>

export function filterCatalog(index: IndexedProduct[], filters: CatalogFilters) {
  const q=normalize(filters.q)
  const compact=q.replaceAll(' ','')
  const sku=/^ht\d+$/.test(compact)
  const terms=q.replace(/\bdiscos? duros?\b/g,'hdd').replace(/\bque gira\b/g,'gira')
    .replace(/\bde noche\b/g,'nocturna').replace(/\bsin internet\b/g,'sinconexion')
    .split(' ').filter(s=>s&&!['de','del','con','para','una','un','la','mi','el','que'].includes(s))
    .flatMap(s=>Object.hasOwn(aliases,s)?aliases[s].split(' '):[s])
  function matches(p:IndexedProduct,w:string){
    if(w==='camara')return p.camera
    if(w==='audio')return p.tags.includes('Audio')
    if(w==='microfono')return p.tags.includes('Micrófono')
    if(w==='gira')return p.camera&&(p.tags.includes('PTZ')||/\bpt\b/.test(normalize(p.subcategory||'')))
    if(w==='nocturna')return p.tags.includes('Visión nocturna')||p.tags.includes('Infrarrojo')
    if(w==='sinconexion')return p.text.includes('sin internet')
    if(w==='casa'||w==='hogar')return p.needs.includes('Hogar')
    if(w==='negocio'||w==='oficina'||w==='hotel'||w==='exterior'||w==='interior')return p.needs.some(n=>normalize(n)===w)
    if(/^(wifi|poe|4g|ip)$/.test(w))return p.technology.some(t=>normalize(t)===w)||p.text.split(' ').includes(w)
    if(/^\d+mp$/.test(w))return p.resolutions.some(v=>normalize(v)===w)
    return p.text.includes(w)
  }
  const price = filters.currency === 'PEN' ? 'price_pen' : 'price_usd'
  const rows = index.filter(p => {
    const amount=p[price]
    return (!filters.category || p.category === filters.category)
      && (!filters.brand || p.brand===filters.brand)
      && (!filters.need || p.needs.includes(filters.need))
      && (!filters.channel || p.channel===filters.channel)
      && (!filters.capacity || p.capacity===filters.capacity)
      && (!filters.type || p.type===filters.type)
      && (!filters.resolution || p.resolutions.includes(filters.resolution))
      && (!filters.technology || p.technology.includes(filters.technology))
      && (!filters.feature || p.tags.includes(filters.feature))
      && (!filters.site || p.site === filters.site || p.site === 'both')
      && (filters.min===null || (amount!==null && amount>=filters.min))
      && (filters.max===null || (amount!==null && amount<=filters.max))
      && (!q || (sku ? p.code.replaceAll('-','').toLowerCase().startsWith(compact) :
        (compact.length>=4 && /\d/.test(compact) && p.modelKey.includes(compact)) || (terms.length>0 && terms.every(w=>matches(p,w)))))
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
  const sort = new Intl.Collator('es', { numeric: true })
  const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort(sort.compare)
  return {
    categories: unique(rows.map(row => row.category)),brands:unique(rows.map(row=>row.brand)),
    technologies: unique(rows.flatMap(row => row.technology)),
    features: unique(rows.flatMap(row => row.tags)),needs:unique(rows.flatMap(row=>row.needs)),
    types: unique(rows.flatMap(row => row.type ? [row.type] : [])),
    resolutions: unique(rows.flatMap(row => row.resolutions)),
    channels:unique(rows.map(row=>row.channel)),capacities:unique(rows.map(row=>row.capacity)),
    pen: rows.some(row => row.price_pen !== null),
  }
}
