import { writeFile, mkdir, readdir } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { loginShell, writeLoginEntry } from './light-login.mjs'

const origin = 'https://hts-academy-preview.megamarket-offcial.workers.dev'
const moduleTypes = { '.js': 'ESModule', '.wasm': 'CompiledWasm', '.css': 'Text' }

export async function captureAnonymousLogin(stage, manifest) {
  const bundle = join(stage, 'bundle')
  const files = (await readdir(bundle, { recursive: true, withFileTypes: true })).filter(file =>
    file.isFile() && join(file.parentPath, file.name) !== join(bundle, 'index.js') && moduleTypes[extname(file.name)])
  const modules = [
    { path: join(bundle, 'index.js'), type: 'ESModule' },
    ...files.map(file => ({ path: join(file.parentPath, file.name), type: moduleTypes[extname(file.name)] })),
  ]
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
      outboundService() { throw new Error('The anonymous login snapshot cannot fetch external data') },
    }],
  }))
  try {
    await runtime.ready
    const snapshots = []
    const entry = await writeLoginEntry(stage)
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
  } finally {
    await runtime.dispose()
  }
}
