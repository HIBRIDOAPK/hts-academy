'use client'

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { CompareLink } from '@/components/hts/commercial-controls'
import { catalogPageSize, priceText, productImage } from '@/lib/hts/commercial-catalog'
import { catalogFacets, catalogQuery, catalogSearch, filterCatalog, type CatalogFilters, type IndexedProduct } from '@/lib/hts/catalog-search'
import styles from './catalog.module.css'

export function CatalogResults({ locale, index, initial }: {
  locale: string
  index: IndexedProduct[]
  initial: CatalogFilters
}) {
  const href = `/${locale}/catalogo`
  const [filters, setFilters] = useState(initial)
  const facets = useMemo(() => catalogFacets(index), [index])
  const results = useMemo(() => filterCatalog(index, filters), [index, filters])
  const count = results.length
  const pageCount = Math.max(1, Math.ceil(count / catalogPageSize))
  const current = Math.min(filters.page, pageCount)
  const products = results.slice((current - 1) * catalogPageSize, current * catalogPageSize)
  const query = catalogQuery(filters)
  useEffect(() => {
    function restore() {
      setFilters(catalogSearch(Object.fromEntries(new URLSearchParams(location.search))))
    }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])

  function apply(next: CatalogFilters) {
    const params = catalogQuery(next)
    const target = params ? href + '?' + params : href
    if (location.pathname + location.search !== target) history.pushState(null, '', target)
    setFilters(next)
    requestAnimationFrame(() => document.getElementById('resultados')?.scrollIntoView({ block: 'nearest' }))
  }
  const suffix = query ? '?' + query : ''
  const highlight = products.find(product => product.image_path)
  return <main data-testid="hts-commercial-catalog">
    <section className={styles.hero}>
      <div><span className={styles.accent}>Híbrido Tech Systems</span><h1>Catálogo de equipos</h1><p>Encuentra cámaras, grabadores y equipos de seguridad para tu instalación. Compara características y consulta disponibilidad.</p></div>
      {highlight?.image_path && <div className={styles.heroPhoto}>
        <Image src={productImage(highlight.image_path)!} alt={highlight.model} width={440} height={260} priority unoptimized />
      </div>}
    </section>
    <div className={styles.content}>
      <form key={query} action={href} onSubmit={event => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        apply(catalogSearch(Object.fromEntries(Array.from(data, ([key, value]) => [key, String(value)]))))
      }} className={styles.filters}>
        <label className={styles.wide}>Buscar por marca, modelo, código o característica<input type="search" name="q" defaultValue={filters.q} maxLength={120} placeholder="Ej. cámaras 4 MP, PTZ o HT-001" /></label>
        <label>Categoría<select name="category" defaultValue={filters.category}><option value="">Todas</option>{facets.categories.map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Tecnología<select name="technology" defaultValue={filters.technology}><option value="">Todas</option>{facets.technologies.map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Característica<select name="feature" defaultValue={filters.feature}><option value="">Todas</option>{facets.features.map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Instalación<select name="site" defaultValue={filters.site}><option value="">Todas</option><option value="indoor">Interior</option><option value="outdoor">Exterior</option></select></label>
        {facets.types.length > 0 && <label>Tipo de cámara<select name="type" defaultValue={filters.type}><option value="">Todos</option>{facets.types.map(value => <option key={value}>{value}</option>)}</select></label>}
        {facets.resolutions.length > 0 && <label>Resolución<select name="resolution" defaultValue={filters.resolution}><option value="">Todas</option>{facets.resolutions.map(value => <option key={value}>{value}</option>)}</select></label>}
        <label>Moneda del filtro<select name="currency" defaultValue={filters.currency}><option value="USD">Dólares (USD)</option>{(facets.pen || filters.currency === 'PEN') && <option value="PEN">Soles (PEN)</option>}</select></label>
        <label>Orden<select name="order" defaultValue={filters.order}><option value="">Código</option><option value="asc">Menor precio</option><option value="desc">Mayor precio</option></select></label>
        <label>Precio desde<input type="number" name="min" min="0" step="0.01" defaultValue={filters.min ?? ''} /></label>
        <label>Precio hasta<input type="number" name="max" min="0" step="0.01" defaultValue={filters.max ?? ''} /></label>
        <div className={`${styles.wide} ${styles.filterActions}`}><button className={styles.button}>Aplicar filtros</button><button type="reset" className={styles.textLink} onClick={() => apply(catalogSearch({}))}>Limpiar</button></div>
      </form>
      <div id="resultados" className={styles.toolbar}><p role="status">{count} {count === 1 ? 'equipo' : 'equipos'} · Precios con IGV</p><CompareLink locale={locale} query={query} className={styles.textLink} /></div>
      <div className={styles.grid}>
        {products.map(product => <article id={product.code} key={product.code} className={styles.card}>
          <Link prefetch={false} href={`${href}/${product.code}${suffix}`} className={styles.cardLink}>
            <div className={styles.photo}>{product.image_path ? <Image src={productImage(product.image_path)!} alt={product.model} width={290} height={190} loading="lazy" unoptimized /> : <span>Imagen pendiente</span>}</div>
            <div className={styles.cardBody}><span className={styles.cardCode}>{product.brand} · {product.code}</span><h2>{product.model}</h2><p>{product.subcategory || product.category}</p></div>
            <div className={styles.cardPrice}><strong>{product.price_usd == null ? 'Consultar precio' : priceText(product.price_usd, 'USD')}</strong><small>{product.price_pen == null ? 'S/ consultar' : priceText(product.price_pen, 'PEN')}</small></div>
          </Link>
        </article>)}
      </div>
      {products.length === 0 && <p>{index.length ? 'No encontramos equipos con estos filtros.' : 'Todavía no hay equipos publicados.'}</p>}
      {pageCount > 1 && <nav className={styles.pagination} aria-label="Páginas del catálogo">
        {current > 1 && <button type="button" onClick={() => apply({ ...filters, page: current - 1 })}>← Anterior</button>}
        <span>Página {current} de {pageCount}</span>
        {current < pageCount && <button type="button" onClick={() => apply({ ...filters, page: current + 1 })}>Siguiente →</button>}
      </nav>}
    </div>
  </main>
}
