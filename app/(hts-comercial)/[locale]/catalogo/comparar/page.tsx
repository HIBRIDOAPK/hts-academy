import {Quote} from '@/components/hts/commercial-controls'
import Form from 'next/form'
import { productName, catalogQuery, catalogSearch } from '@/lib/hts/catalog-search'
import Image from 'next/image'
import Link from 'next/link'
import { type CatalogProduct, priceText, productCode, productImage } from '@/lib/hts/commercial-catalog'
import { catalogItems } from '@/lib/hts/commercial-queries'
import styles from '../catalog.module.css'

export const metadata = { title: 'Comparar equipos | Híbrido Tech Systems' }

const rows: [string, (product: CatalogProduct) => string | null][] = [
  ['Categoría', p => p.subcategory || p.category],
  ['Precio USD con IGV', p => p.price_usd == null ? null : priceText(p.price_usd, 'USD')],
  ['Precio PEN con IGV', p => p.price_pen == null ? 'S/ consultar' : priceText(p.price_pen, 'PEN')],
  ['Instalación', p => p.installation],
  ['Zonas recomendadas', p => p.recommended],
  ['Tecnología', p => p.technology.join(', ')],
  ['Características', p => p.features.join(', ')],
  ['Especificaciones', p => p.description],
]

export default async function ComparePage({ params, searchParams }: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [{ locale }, paramsQuery] = await Promise.all([params, searchParams])
  const { equipos } = paramsQuery
  const query = catalogQuery(catalogSearch(paramsQuery))
  const from = productCode.safeParse(paramsQuery.desde)
  const suffix = query ? '?' + query : ''
  const raw = Array.isArray(equipos) ? equipos.slice(0, 3) : (equipos ?? '').slice(0, 130).split(',')
  const codes = [...new Set(raw.flatMap(value => {
    const parsed = productCode.safeParse(value)
    return parsed.success ? [parsed.data] : []
  }))].slice(0, 3)
  const products = await catalogItems(codes)
  const href = '/' + locale + '/catalogo'
  return <main className={styles.content} data-testid="hts-commercial-compare">
    <Link prefetch={false} className={styles.textLink} href={href + suffix + '#' + (from.success ? from.data : 'resultados')}>← Volver al catálogo</Link>
    <h1 className={styles.compareTitle}>Comparar equipos</h1>
    <details className={styles.chips}><summary>Comparar por código</summary><Form prefetch={false} key={codes.join()} action={href + '/comparar'} className={styles.filters}>
      {Array.from(new URLSearchParams(query), ([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {from.success && <input type="hidden" name="desde" value={from.data} />}
      {[0, 1, 2].map(index => <label key={index}>Código del equipo {index + 1}<input name="equipos" defaultValue={codes[index] ?? ''} placeholder="HT-001" maxLength={40} /></label>)}
      <button className={styles.button}>Comparar</button>
    </Form></details>
    {!products.length&&<p>Selecciona hasta tres equipos desde el catálogo para compararlos aquí.</p>}
    {!!products.length&&<Quote locale={locale} items={products.map(p=>({name:productName(p),brand:p.brand,code:p.code,model:p.model}))}/>}
    {(products.length < codes.length || raw.some(value => value.trim() && !productCode.safeParse(value).success)) && <p className={styles.compareTitle} role="status">Hay códigos que no corresponden a equipos publicados.</p>}
    {products.length > 0 && <div className={styles.table} tabIndex={0} role="region" aria-label="Comparación de equipos">
      <table>
        <thead><tr><th scope="col">Datos del equipo</th>{products.map(product => {
          const image = productImage(product.image_path)
          return <th key={product.code} scope="col"><Link prefetch={false} href={href + '/' + product.code + suffix}>
            {image && <Image className={styles.comparePhoto} src={image} alt="" width={128} height={80} unoptimized />}
            {product.brand} {product.model} · {product.code}
          </Link></th>
        })}</tr></thead>
        <tbody>{rows.map(([label, value]) => <tr key={label}><th scope="row">{label}</th>{products.map(product =>
          <td key={product.code} className={styles.bodyCopy}>{value(product) || '—'}</td>
        )}</tr>)}</tbody>
      </table>
    </div>}
  </main>
}
