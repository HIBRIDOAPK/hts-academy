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
  searchParams: Promise<{ equipos?: string | string[] }>
}) {
  const [{ locale }, { equipos }] = await Promise.all([params, searchParams])
  const raw = Array.isArray(equipos) ? equipos.slice(0, 3) : (equipos ?? '').slice(0, 130).split(',')
  const codes = [...new Set(raw.flatMap(value => {
    const parsed = productCode.safeParse(value)
    return parsed.success ? [parsed.data] : []
  }))].slice(0, 3)
  const products = await catalogItems(codes)
  const href = '/' + locale + '/catalogo'
  return <main className={styles.content} data-testid="hts-commercial-compare">
    <Link prefetch={false} className={styles.textLink} href={href}>← Volver al catálogo</Link>
    <h1 className={styles.compareTitle}>Comparar equipos</h1>
    <form method="get" action={href + '/comparar'} className={styles.filters}>
      {[0, 1, 2].map(index => <label key={index}>Código del equipo {index + 1}<input name="equipos" defaultValue={codes[index] ?? ''} placeholder="HT-001" maxLength={40} /></label>)}
      <button className={styles.button}>Comparar</button>
    </form>
    {products.length < codes.length && <p className={styles.compareTitle} role="status">Hay códigos que no corresponden a equipos publicados.</p>}
    {products.length > 0 && <div className={styles.table} tabIndex={0} role="region" aria-label="Comparación de equipos">
      <table>
        <thead><tr><th scope="col">Datos del equipo</th>{products.map(product => {
          const image = productImage(product.image_path)
          return <th key={product.code} scope="col"><Link prefetch={false} href={href + '/' + product.code}>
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
