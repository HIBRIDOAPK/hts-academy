import { productName, catalogQuery, catalogSearch } from '@/lib/hts/catalog-search'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ComparePicker, ShareProduct, Quote } from '@/components/hts/commercial-controls'
import { priceText, productCode, productImage } from '@/lib/hts/commercial-catalog'
import { publishedProduct, relatedItems } from '@/lib/hts/commercial-queries'
import styles from '../catalog.module.css'

export async function generateMetadata({params}:{params:Promise<{locale:string;code:string}>}){
 const {locale,code}=await params
 const parsed=productCode.safeParse(code)
 if(!parsed.success)return {}
 const p=await publishedProduct(parsed.data)
 return p?{title:p.brand+' '+p.model+' | Híbrido Tech Systems',description:(p.description||p.subcategory||p.category).slice(0,155),alternates:{canonical:'https://hts-academy-preview.megamarket-offcial.workers.dev/'+locale+'/catalogo/'+p.code}}:{}
}

export default async function CatalogProductPage({ params, searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
  params: Promise<{ locale: string; code: string }>
}) {
  const { locale, code } = await params
  const parsed = productCode.safeParse(code)
  if (!parsed.success) notFound()
  const product = await publishedProduct(parsed.data)
  if (!product) notFound()
  const query = catalogQuery(catalogSearch(await searchParams))
  const suffix = query ? '?' + query : ''
  const back = '/' + locale + '/catalogo' + suffix + '#' + product.code
  const image = productImage(product.image_path)
  const site = { indoor: 'Interior', outdoor: 'Exterior', both: 'Interior y exterior' }
  const specs = [
    ['Categoría', product.subcategory ? product.category + ' · ' + product.subcategory : product.category],
    ['Instalación', product.installation || (product.site && site[product.site])],
    ['Zonas recomendadas', product.recommended],
    ['Tecnología', product.technology.join(', ')],
    ['Características', product.features.join(', ')],
  ]
  const related=await relatedItems(product)
  const name=productName(product)
  return <main className={styles.content} data-testid="hts-commercial-product">
    <Link prefetch={false} className={styles.textLink} href={back}>← Volver al catálogo</Link>
    <div className={styles.detail}>
      <div className={styles.detailPhoto}>
        {image ? <Image src={image} alt={product.model} width={480} height={480} priority unoptimized /> : <span>Imagen pendiente</span>}
      </div>
      <div className={styles.detailInfo}>
        <p className={styles.cardCode}>{product.brand} · {product.code}</p>
        <h1>{name}</h1><p>Modelo {product.model}</p>
        <div>
          <p className={styles.detailPrice}>{product.price_usd == null ? 'Consultar precio' : priceText(product.price_usd, 'USD')}</p>
          <p>{product.price_pen == null ? 'S/ consultar' : priceText(product.price_pen, 'PEN')} · Precios con IGV</p>
          {product.availability && <p>{product.availability === 'available' ? 'Disponible' : 'No disponible'}</p>}
        </div>
        <div id="cotizar"><Quote locale={locale} items={[{name,code:product.code,brand:product.brand,model:product.model}]}/></div>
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
    {related.length>0&&<section className={styles.specDescription}><h2>Más de la misma categoría</h2>
      <div className={styles.chips}>{related.map(p=><Link key={p.code} prefetch={false} href={'/'+locale+'/catalogo/'+p.code+suffix}>{p.brand} · {p.model}</Link>)}</div>
    </section>}
  </main>
}
