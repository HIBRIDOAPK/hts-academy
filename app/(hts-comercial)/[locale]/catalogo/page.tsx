import { publicCatalogIndex } from '@/lib/hts/commercial-queries'
import { catalogSearch } from '@/lib/hts/catalog-search'
import { CatalogResults } from './results'

export const metadata = { title: 'Catálogo de equipos | Híbrido Tech Systems', alternates:{canonical:'https://hts-academy-preview.megamarket-offcial.workers.dev/es/catalogo'} }

export default async function CatalogPage({ params, searchParams }: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [{ locale }, raw] = await Promise.all([params, searchParams])
  const index = await publicCatalogIndex()
  return <CatalogResults locale={locale} index={index} initial={catalogSearch(raw)} openSearch={raw.buscar==='1'} />
}
