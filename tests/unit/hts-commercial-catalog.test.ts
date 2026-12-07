import { describe, expect, it } from 'vitest'
import { catalogProduct, parseCatalogCsv } from '@/lib/hts/commercial-catalog'

describe('HTS commercial catalog updates', () => {
  const header = 'code,brand,model,category'

  it('keeps unstated prices and publication outside a CSV update', () => {
    expect(parseCatalogCsv(header + '\r\nht-001,HTS,Testing,Cámaras')).toEqual([
      { code: 'HT-001', brand: 'HTS', model: 'Testing', category: 'Cámaras' },
    ])
  })

  it('reads BOM, quoted multiline descriptions and grouped characteristics', () => {
    const csv = '\uFEFF' + header + ',description,features,price_usd\r\nHT-001,HTS,"Model, Pro",Cámaras,"Línea uno\nLínea ""dos""","Wi-Fi|Audio",15.99\r\n'
    expect(parseCatalogCsv(csv)[0]).toMatchObject({
      model: 'Model, Pro',
      description: 'Línea uno\nLínea "dos"',
      features: ['Wi-Fi', 'Audio'],
      price_usd: '15.99',
    })
  })

  it('rejects duplicate codes, private prices, and malformed rows', () => {
    expect(() => parseCatalogCsv(header + '\nHT-001,HTS,A,Cámaras\nht-001,HTS,B,Cámaras')).toThrow(/duplicado/)
    expect(() => parseCatalogCsv(header + ',supplier_cost\nHT-001,HTS,A,Cámaras,9')).toThrow(/inválidos/)
    expect(() => parseCatalogCsv(header + '\nHT-001,HTS,"A,Cámaras')).toThrow(/Comillas/)
    expect(catalogProduct.safeParse({ code: 'HT-001', brand: 'HTS', model: 'A', category: 'Cámaras', price_usd: '-1' }).success).toBe(false)
  })
})
