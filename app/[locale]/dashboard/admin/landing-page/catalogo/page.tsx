import { SearchForm } from './search-form'
import { catalogSearch, filterCatalog, indexProduct } from '@/lib/hts/catalog-search'
import { fetchAllRows } from '@/lib/supabase/fetch-all-rows'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { importCatalogCsv, saveCatalogProduct } from '@/app/actions/admin/commercial-catalog'
import { canManageCatalog } from '@/lib/hts/commercial-admin'
import { catalogBucket, catalogFields, catalogProduct, catalogTable, productCode, type CatalogProduct } from '@/lib/hts/commercial-catalog'
import { createAdminClient } from '@/lib/supabase/admin'

type Row = CatalogProduct & { published: boolean }
const fieldClass = 'mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm'
const buttonClass = 'inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground'
const messages: Record<string, string> = {
  guardado: 'Equipo guardado.',
  importado: 'Importación completada. Los equipos nuevos quedan en borrador.',
  datos: 'Revisa los campos obligatorios y los precios.',
  imagen: 'Selecciona una imagen WebP de hasta 256 KiB.',
  csv: 'Verifica la plantilla, la codificación UTF-8 y los códigos únicos. Se admiten hasta 500 filas y 750 KB.',
  guardar: 'No se pudo guardar. Revisa el archivo o vuelve a intentar.',
}
const csvHeader = 'code,brand,model,category,subcategory,description,installation,recommended,site,technology,features,price_usd,price_pen,availability'

export default async function ManageCatalog({ params, searchParams }: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ editar?: string; q?: string; page?: string; resultado?: string }>
}) {
  if (!await canManageCatalog()) notFound()
  const [{ locale }, search] = await Promise.all([params, searchParams])
  const href = '/' + locale + '/dashboard/admin/landing-page/catalogo'
  const q = typeof search.q === 'string' ? search.q.trim().slice(0, 100).replace(/[%_\\]/g, ' ').trim() : ''
  const page = typeof search.page === 'string' && /^\d{1,3}$/.test(search.page) ? Math.max(1, Number(search.page)) : 1
  const edit = productCode.safeParse(search.editar)
  const db = createAdminClient()
  async function searchProducts() {
    const offset = (page - 1) * 24
    if (!q) return db.from(catalogTable).select('code,brand,model,published', { count: 'exact' })
      .order('code').range(offset, offset + 23)
    // Keep this private projection on the server, behind canManageCatalog().
    const rows = await fetchAllRows(catalogTable, (from, to) =>
      db.from(catalogTable).select(catalogFields + ',published', { count: 'exact' })
        .order('code').range(from, to).returns<Row[]>())
    const matches = filterCatalog(rows.map(indexProduct), catalogSearch({ q }))
    const codes = new Set(matches.slice(offset, offset + 24).map(row => row.code))
    return { data: rows.filter(row => codes.has(row.code)), count: matches.length, error: null }
  }
  const [list, selected] = await Promise.all([
    searchProducts(),
    edit.success ? db.from(catalogTable).select(catalogFields + ',published').eq('code', edit.data).maybeSingle<Row>() : null,
  ])
  if ((list.error && list.error.code !== 'PGRST103') || selected?.error) throw new Error('No fue posible cargar la administración del catálogo')
  const product = selected?.data ?? null
  // Only the authorized editor sees this one image. No reusable storage URL.
  let preview: string | null = null
  if (product?.image_path && catalogProduct.shape.image_path.safeParse(product.image_path).success) {
    const { data } = await db.storage.from(catalogBucket).download(product.image_path)
    if (data?.type === 'image/webp' && data.size > 0 && data.size <= 262144) {
      preview = 'data:image/webp;base64,' + Buffer.from(await data.arrayBuffer()).toString('base64')
    }
  }
  const message = typeof search.resultado === 'string' && Object.hasOwn(messages, search.resultado) ? messages[search.resultado] : null
  const pagination = (n: number) => href + '?' + new URLSearchParams({ q, page: String(n) })
  return <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
    <nav className="flex flex-wrap gap-4 text-sm">
      <Link prefetch={false} href={'/' + locale + '/dashboard/admin/landing-page'}>← Sitio Web</Link>
      <Link prefetch={false} href={'/' + locale + '/catalogo'} className="underline">Ver catálogo público</Link>
    </nav>
    <h1 className="text-2xl font-semibold">Catálogo comercial</h1>
    {message && <p role="status" className="rounded border p-3">{message}</p>}
    <div className="grid gap-6 lg:grid-cols-[1fr_1.25fr]">
      <section className="space-y-3">
        <SearchForm key={JSON.stringify([q, page, product?.code])} q={q} href={href} />
        <p role="status" className="text-sm">{list.count ?? 0} equipos{q && !list.count ? ' · Sin coincidencias' : ''}</p>
        <ul className="divide-y rounded-lg border">
          {(list.data ?? []).map(row => <li key={row.code}><Link prefetch={false} href={href + '?' + new URLSearchParams({ editar: row.code, q, page: String(page) })} className="block p-3 text-sm hover:underline">
            <strong>{row.code}</strong> · {row.brand} {row.model} <span className="block text-xs text-muted-foreground">{row.published ? 'Publicado' : 'Borrador'}</span>
          </Link></li>)}
        </ul>
        <nav className="flex gap-3 text-sm" aria-label="Páginas de equipos">
          {page > 1 && <Link prefetch={false} href={pagination(page - 1)}>← Anterior</Link>}
          {page * 24 < (list.count ?? 0) && <Link prefetch={false} href={pagination(page + 1)}>Siguiente →</Link>}
        </nav>
      </section>
      <div className="space-y-4">
        <form action={saveCatalogProduct} key={product?.code ?? 'new'} className="space-y-4 rounded-lg border p-4">
          <div className="flex flex-wrap justify-between gap-2"><h2 className="font-semibold">{product ? 'Editar ' + product.code : 'Nuevo equipo'}</h2>{product && <Link prefetch={false} href={href} className="text-sm underline">Nuevo equipo</Link>}</div>
          <input type="hidden" name="locale" value={locale} />
          <div className="grid gap-3 sm:grid-cols-2">
            <label>Código<input className={fieldClass} name="code" required maxLength={40} defaultValue={product?.code} readOnly={!!product} /></label>
            <label>Marca<input className={fieldClass} name="brand" required maxLength={100} defaultValue={product?.brand} /></label>
            <label>Modelo<input className={fieldClass} name="model" required maxLength={150} defaultValue={product?.model} /></label>
            <label>Categoría<input className={fieldClass} name="category" required maxLength={120} defaultValue={product?.category} /></label>
            <label>Subcategoría<input className={fieldClass} name="subcategory" maxLength={160} defaultValue={product?.subcategory ?? ''} /></label>
            <label>Disponibilidad<select name="availability" className={fieldClass} defaultValue={product?.availability ?? ''}><option value="">Sin confirmar</option><option value="available">Disponible</option><option value="unavailable">No disponible</option></select></label>
            <label>USD con IGV<input className={fieldClass} type="number" min="0" step=".01" name="price_usd" defaultValue={product?.price_usd ?? ''} /></label>
            <label>PEN con IGV (solo autorizado)<input className={fieldClass} type="number" min="0" step=".01" name="price_pen" defaultValue={product?.price_pen ?? ''} /></label>
            <label>Instalación<input className={fieldClass} name="installation" maxLength={100} defaultValue={product?.installation ?? ''} /></label>
            <label>Entorno<select className={fieldClass} name="site" defaultValue={product?.site ?? ''}><option value="">Sin especificar</option><option value="indoor">Interior</option><option value="outdoor">Exterior</option><option value="both">Ambos</option></select></label>
          </div>
          <label className="block">Zonas recomendadas<input className={fieldClass} name="recommended" maxLength={250} defaultValue={product?.recommended ?? ''} /></label>
          <label className="block">Tecnologías separadas por |<input className={fieldClass} name="technology" maxLength={551} defaultValue={product?.technology.join(' | ') ?? ''} /></label>
          <label className="block">Características separadas por |<input className={fieldClass} name="features" maxLength={735} defaultValue={product?.features.join(' | ') ?? ''} /></label>
          <label className="block">Descripción y especificaciones<textarea className={fieldClass} name="description" rows={6} maxLength={8000} defaultValue={product?.description ?? ''} /></label>
          {product?.image_path && (preview
            ? <Image unoptimized src={preview} width={240} height={160} className="object-contain" alt={'Vista privada de ' + product.code} />
            : <p role="status">No se pudo cargar la vista previa privada.</p>)}
          <label className="block">Imagen WebP (hasta 256 KiB)<input className={fieldClass} type="file" name="image" accept="image/webp" /></label>
          <label className="flex gap-2"><input type="checkbox" name="published" defaultChecked={product?.published ?? false} /> Publicado</label>
          <button className={buttonClass}>Guardar equipo</button>
        </form>
        <form action={importCatalogCsv} className="space-y-3 rounded-lg border p-4">
          <h2 className="font-semibold">Importar desde Excel o CSV</h2>
          <p className="text-sm">Exporta el Excel como CSV UTF-8 separado por comas. Se actualiza por código. Incluye al menos code, brand, model y category.</p>
          <a download="plantilla-catalogo-hts.csv" className="text-sm underline" href={'data:text/csv;charset=utf-8,' + encodeURIComponent(csvHeader + '\r\n')}>Descargar plantilla</a>
          <input type="hidden" name="locale" value={locale} />
          <label className="block">Archivo CSV<input className={fieldClass} type="file" name="csv" accept=".csv,text/csv" required /></label>
          <button className={buttonClass}>Importar CSV</button>
        </form>
      </div>
    </div>
  </main>
}
