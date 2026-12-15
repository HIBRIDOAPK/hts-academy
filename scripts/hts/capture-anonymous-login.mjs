import { writeFile, mkdir, readdir } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { Response as WorkerResponse, Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { loginShell, writeLoginEntry } from './light-login.mjs'

const previewOrigin = 'https://hts-academy-preview.megamarket-offcial.workers.dev'
const moduleTypes = { '.js': 'ESModule', '.wasm': 'CompiledWasm', '.css': 'Text' }

export async function captureAnonymousLogin(stage, manifest, target) {
  const origin = target?.origin ?? previewOrigin
  const bundle = join(stage, 'bundle')
  const files = (await readdir(bundle, { recursive: true, withFileTypes: true })).filter(file =>
    file.isFile() && join(file.parentPath, file.name) !== join(bundle, 'index.js') && moduleTypes[extname(file.name)])
  const modules = [
    { path: join(bundle, 'index.js'), type: 'ESModule' },
    ...files.map(file => ({ path: join(file.parentPath, file.name), type: moduleTypes[extname(file.name)] })),
  ]
  const endpoint = (target?.database ?? 'https://yaygrlfqfkjamlvbdhjq.supabase.co') + '/rest/v1/hts_commercial_catalog?select=code&published=eq.true&limit=1'
  const runtime = new Miniflare(convertV4MiniflareOptions({
    host: '127.0.0.1',
    port: 0,
    cf: false,
    workers: [{
      name: 'hts-public-login',
      routes: [new URL(origin).hostname + '/*'],
      modules,
      modulesRoot: bundle,
      compatibilityDate: manifest.compatibilityDate,
      compatibilityFlags: manifest.compatibilityFlags,
      bindings: { HTS_PRIVATE_PREVIEW: 'true' },
      assets: { directory: join(stage, 'assets'), binding: 'ASSETS', htmlHandling: 'none', notFoundHandling: 'none', hasUserWorker: true },
      outboundService(request) {
        const url = new URL(request.url)
        if (request.method === 'GET' && url.origin + url.pathname === endpoint.split('?')[0] &&
          url.searchParams.get('published') === 'eq.true') {
          return new WorkerResponse('[]', { headers: { 'Content-Type': 'application/json', 'Content-Range': '*/0' } })
        }
        throw new Error('The anonymous snapshot cannot fetch external data')
      },
    }],
  }))
  try {
    await runtime.ready
    const snapshots = []
    const { entry, publishable } = await writeLoginEntry(stage, target)
    for (const locale of ['es', 'en']) {
      const response = await runtime.dispatchFetch(origin + '/' + locale + '/auth/login', {
        headers: { Accept: 'text/html', 'Accept-Language': locale },
        redirect: 'manual',
      })
      const html = await response.text()
      if (response.status !== 200 || !response.headers.get('content-type')?.startsWith('text/html')
        || response.headers.has('set-cookie') || !html.includes('data-testid="login-submit"')
        || !html.includes('</html>') || !html.includes('/_next/static/')) {
        throw new Error('Unusable anonymous HTS login snapshot: ' + locale + ' (' + response.status + ')')
      }
      snapshots.push({ locale, html: loginShell(html,locale,entry) })
    }
    const directory = join(stage, 'assets', '_hts-public')
    await mkdir(directory)
    await Promise.all(snapshots.map(({ locale, html }) => writeFile(join(directory, 'login-' + locale + '.html'), html)))
    const headers = {}
    for (const [page, path, marker] of [
      ['contacto', '/contacto', 'Contacto y cotizaciones'],
      ['servicios', '/servicios', 'Selección de equipos'],
      ['catalogo', '', 'Todavía no hay equipos publicados.'],
    ]) {
      const response = await runtime.dispatchFetch(origin + '/es/catalogo' + path, {
        headers: { Accept: 'text/html', 'Accept-Language': 'es' }, redirect: 'manual',
      })
      const html = await response.text()
      if (response.status !== 200 || response.headers.has('set-cookie') ||
        !html.includes(marker) || !html.includes('</html>') || !html.includes('/_next/static/') ||
        html.includes('digest":') || /<article\b|sb_secret_|service_role|nonce=/i.test(html)) {
        throw Error('Invalid anonymous snapshot for ' + page + ' (' + response.status + ')')
      }
      headers[page] = Object.fromEntries([...response.headers].filter(([name]) =>
        /^(content-security-policy|x-frame-options|x-content-type-options|referrer-policy|permissions-policy|strict-transport-security)$/i.test(name)))
      await writeFile(join(directory, page + '-es.html'), html)
    }
    const config = { endpoint, publishable, headers }
    await writeFile(join(bundle, 'commercial-config.mjs'), 'export default ' + JSON.stringify(config) + '\n')
  } finally {
    await runtime.dispose()
  }
}
