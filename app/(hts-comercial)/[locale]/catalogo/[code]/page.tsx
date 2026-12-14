import { catalogQuery, catalogSearch } from '@/lib/hts/catalog-search'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ComparePicker, ShareProduct } from '@/components/hts/commercial-controls'
import { priceText, productCode, productImage } from '@/lib/hts/commercial-catalog'
import { catalogItems } from '@/lib/hts/commercial-queries'
import styles from '../catalog.module.css'

const contacts = [
  { number: '51972472781', label: 'Cotizar por WhatsApp' },
  { number: '51921628359', label: 'Segundo contacto' },
]

export default async function CatalogProductPage({ params, searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
  params: Promise<{ locale: string; code: string }>
}) {
  const { locale, code } = await params
  const parsed = productCode.safeParse(code)
  if (!parsed.success) notFound()
  const [product] = await catalogItems([parsed.data])
  if (!product) notFound()
  const query = catalogQuery(catalogSearch(await searchParams))
  const back = '/' + locale + '/catalogo' + (query ? '?' + query : '') + '#' + product.code
  const image = productImage(product.image_path)
  const site = { indoor: 'Interior', outdoor: 'Exterior', both: 'Interior y exterior' }
  const specs = [
    ['Categoría', product.subcategory ? product.category + ' · ' + product.subcategory : product.category],
    ['Instalación', product.installation || (product.site && site[product.site])],
    ['Zonas recomendadas', product.recommended],
    ['Tecnología', product.technology.join(', ')],
    ['Características', product.features.join(', ')],
  ]
  const message = encodeURIComponent('Hola, quisiera cotizar ' + product.brand + ' ' + product.model + ' (' + product.code + ').')
  return <main className={styles.content} data-testid="hts-commercial-product">
    <Link prefetch={false} className={styles.textLink} href={back}>← Volver al catálogo</Link>
    <div className={styles.detail}>
      <div className={styles.detailPhoto}>
        {image ? <Image src={image} alt={product.model} width={480} height={480} priority unoptimized /> : <span>Imagen pendiente</span>}
      </div>
      <div className={styles.detailInfo}>
        <p className={styles.cardCode}>{product.brand} · {product.code}</p>
        <h1>{product.model}</h1>
        <div>
          <p className={styles.detailPrice}>{product.price_usd == null ? 'Consultar precio' : priceText(product.price_usd, 'USD')}</p>
          <p>{product.price_pen == null ? 'S/ consultar' : priceText(product.price_pen, 'PEN')} · Precios con IGV</p>
          {product.availability && <p>{product.availability === 'available' ? 'Disponible' : 'No disponible'}</p>}
        </div>
        <div className={styles.actions}>
          {contacts.map(({ number, label }) => <a key={number} className={styles.button} href={'https://wa.me/' + number + '?text=' + message} target="_blank" rel="noopener noreferrer">{label}</a>)}
        </div>
        <div className={styles.actions}><ComparePicker query={query} code={product.code} locale={locale} /><ShareProduct /></div>
        <dl className={styles.specs}>
          {specs.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      </div>
    </div>
    {product.description && <section className={styles.specDescription}>
      <h2>Especificaciones del equipo</h2>
      <p className={styles.bodyCopy}>{product.description}</p>
    </section>}
  </main>
}
