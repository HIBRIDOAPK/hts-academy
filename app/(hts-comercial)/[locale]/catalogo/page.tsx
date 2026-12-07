import Image from 'next/image'
import Link from 'next/link'
import Form from 'next/form'
import { catalogPageSize, priceText, productImage } from '@/lib/hts/commercial-catalog'
import { catalogFacets, catalogSearch, listCatalog } from '@/lib/hts/commercial-queries'
import styles from './catalog.module.css'

export const metadata = { title: 'Catálogo de equipos | Híbrido Tech Systems' }

export default async function CatalogPage({ params, searchParams }: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [{ locale }, raw] = await Promise.all([params, searchParams])
  const filters = catalogSearch(raw)
  const [{ products, count }, facets] = await Promise.all([listCatalog(filters), catalogFacets()])
  const pageCount = Math.max(1, Math.ceil(count / catalogPageSize))
  const href = `/${locale}/catalogo`
  function page(number: number) {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(filters)) {
      if (key !== 'page' && value !== null && value !== '') query.set(key, String(value))
    }
    query.set('page', String(number))
    return `${href}?${query}`
  }
  const highlight = products.find(product => product.image_path)
  return <main data-testid="hts-commercial-catalog">
    <section className={styles.hero}>
      <div><span className={styles.accent}>Híbrido Tech Systems</span><h1>Catálogo de equipos</h1><p>Encuentra cámaras, grabadores y equipos de seguridad para tu instalación. Compara características y consulta disponibilidad.</p></div>
      {highlight?.image_path && <div className={styles.heroPhoto}>
        <Image src={productImage(highlight.image_path)!} alt={highlight.model} width={440} height={260} priority unoptimized />
      </div>}
    </section>
    <div className={styles.content}>
      <Form action={href} prefetch={false} className={styles.filters}>
        <label className={styles.wide}>Buscar por marca, modelo o código<input type="search" name="q" defaultValue={filters.q} maxLength={120} placeholder="Modelo o código HT" /></label>
        <label>Categoría<select name="category" defaultValue={filters.category}><option value="">Todas</option>{facets.categories.map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Tecnología<select name="technology" defaultValue={filters.technology}><option value="">Todas</option>{facets.technologies.map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Característica<select name="feature" defaultValue={filters.feature}><option value="">Todas</option>{facets.features.map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Instalación<select name="site" defaultValue={filters.site}><option value="">Todas</option><option value="indoor">Interior</option><option value="outdoor">Exterior</option></select></label>
        <label>Moneda del filtro<select name="currency" defaultValue={filters.currency}><option value="USD">Dólares (USD)</option><option value="PEN">Soles (PEN)</option></select></label>
        <label>Orden<select name="order" defaultValue={filters.order}><option value="">Código</option><option value="asc">Menor precio</option><option value="desc">Mayor precio</option></select></label>
        <label>Precio desde<input type="number" name="min" min="0" step="0.01" defaultValue={filters.min ?? ''} /></label>
        <label>Precio hasta<input type="number" name="max" min="0" step="0.01" defaultValue={filters.max ?? ''} /></label>
        <div className={`${styles.wide} ${styles.filterActions}`}><button className={styles.button}>Aplicar filtros</button><Link prefetch={false} href={href} className={styles.textLink}>Limpiar</Link></div>
      </Form>
      <div className={styles.toolbar}><p>{count} {count === 1 ? 'equipo' : 'equipos'} · Precios con IGV</p><Link prefetch={false} href={`${href}/comparar`} className={styles.textLink}>Comparar equipos</Link></div>
      <div className={styles.grid}>
        {products.map(product => <article key={product.code} className={styles.card}>
          <Link prefetch={false} href={`${href}/${product.code}`} className={styles.cardLink}>
            <div className={styles.photo}>{product.image_path ? <Image src={productImage(product.image_path)!} alt={product.model} width={290} height={190} loading="lazy" unoptimized /> : <span>Imagen pendiente</span>}</div>
            <div className={styles.cardBody}><span className={styles.cardCode}>{product.brand} · {product.code}</span><h2>{product.model}</h2><p>{product.subcategory || product.category}</p></div>
            <div className={styles.cardPrice}><strong>{product.price_usd == null ? 'Consultar precio' : priceText(product.price_usd, 'USD')}</strong><small>{product.price_pen == null ? 'S/ consultar' : priceText(product.price_pen, 'PEN')}</small></div>
          </Link>
        </article>)}
      </div>
      {products.length === 0 && <p>No encontramos equipos con estos filtros.</p>}
      {pageCount > 1 && <nav className={styles.pagination} aria-label="Páginas del catálogo">
        {filters.page > 1 && <Link prefetch={false} href={page(filters.page - 1)}>← Anterior</Link>}
        <span>Página {filters.page} de {pageCount}</span>
        {filters.page < pageCount && <Link prefetch={false} href={page(filters.page + 1)}>Siguiente →</Link>}
      </nav>}
    </div>
  </main>
}
