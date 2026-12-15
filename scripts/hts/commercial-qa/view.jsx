import Catalog from '@/app/(hts-comercial)/[locale]/catalogo/page'
import Product from '@/app/(hts-comercial)/[locale]/catalogo/[code]/page'
import Compare from '@/app/(hts-comercial)/[locale]/catalogo/comparar/page'

export async function view(page, search) {
  const query = new URLSearchParams(search)
  const raw = Object.fromEntries(query)
  const codes = query.getAll('equipos')
  if (codes.length > 1) raw.equipos = codes
  const props = {
    params: Promise.resolve({ locale: 'es', code: page }),
    searchParams: Promise.resolve(raw),
  }
  return page === 'catalogo' ? Catalog(props) : page === 'comparar' ? Compare(props) : Product(props)
}
