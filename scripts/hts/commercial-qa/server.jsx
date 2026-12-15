import { renderToString, renderToStaticMarkup } from 'react-dom/server'
import Layout from '@/app/(hts-comercial)/[locale]/catalogo/layout'
import Services from '@/app/(hts-comercial)/[locale]/catalogo/servicios/page'
import Contact from '@/app/(hts-comercial)/[locale]/catalogo/contacto/page'
import { view } from './view'

const params = Promise.resolve({ locale: 'es' })
const titles = {
  catalogo: 'Catálogo de equipos', servicios: 'Servicios', contacto: 'Contacto',
  comparar: 'Comparar equipos', login: 'HTS Academy',
}

function Academy() {
  return <main className="content">
    <h1>HTS Academy</h1>
    <section className="specDescription">
      <h2>El aula aún no está conectada</h2>
      <p>El inicio de sesión, los cursos y los paneles no están disponibles en esta prueba comercial.</p>
      <a href="/es/catalogo" className="button">Volver al catálogo</a>
    </section>
  </main>
}

export async function documentFor(page) {
  const staticPage = page === 'servicios' ? await Services({ params }) :
    page === 'contacto' ? <Contact /> : page === 'login' ? <Academy /> : null
  const shell = await Layout({ params, children: <>
    <aside className="qa-note">
      <strong>Prueba privada</strong> · Productos, precios e imágenes ficticios.
      {' '}Sin envíos por WhatsApp. El aula aún no está conectada.
    </aside>
    {staticPage || <div id="qa-catalog" data-page={page}>__QA_CATALOG__</div>}
  </> })
  const title = titles[page] || ('Ficha ' + page)
  const head = <head>
    <meta charSet="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex,nofollow,noarchive" />
    <meta name="referrer" content="no-referrer" />
    <title>{title + ' | Ensayo privado HTS'}</title>
    <link rel="icon" href="/_hts-qa/brand.webp" />
    <link rel="stylesheet" href="/_hts-qa/catalog.css" />
    {!staticPage && <script type="module" src="/_hts-qa/catalog.js" />}
  </head>
  const html = '<!doctype html>' + renderToStaticMarkup(<html lang="es">{head}{shell.props.children}</html>)
  if (staticPage) return html
  const body = renderToString(await view(page, ''))
  return html.replace('__QA_CATALOG__', () => body)
}
