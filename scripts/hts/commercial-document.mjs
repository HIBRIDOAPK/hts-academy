const pages = new Map([
  ['/es/catalogo', 'catalogo'],
  ['/es/catalogo/contacto', 'contacto'],
  ['/es/catalogo/servicios', 'servicios'],
])

export async function commercialDocument(request, url, env, config, read = fetch) {
  const page = pages.get(url.pathname)
  if (!page || env.HTS_PRIVATE_PREVIEW !== 'true' || url.search ||
    !['GET', 'HEAD'].includes(request.method) ||
    ['cookie', 'authorization', 'rsc', 'next-action', 'next-router-state-tree', 'cf-access-jwt-assertion']
      .some(name => request.headers.has(name)) ||
    !request.headers.get('accept')?.includes('text/html')) return null

  // The empty document is safe only on a fresh, successful anonymous RLS read.
  // Never infer emptiness from an error, a redirect, or an absent count.
  if (page === 'catalogo') {
    try {
      const result = await read(config.endpoint, {
        method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(2500),
        headers: { apikey: config.publishable, Prefer: 'count=exact', 'Cache-Control': 'no-store' },
      })
      if (result.status !== 200 || result.headers.get('content-range') !== '*/0') return null
    } catch {
      return null
    }
  }
  const asset = new URL('/_hts-public/' + page + '-es.html', url)
  const response = await env.ASSETS.fetch(new Request(asset, { method: request.method }))
  if (response.status !== 200 || !response.headers.get('content-type')?.startsWith('text/html')) {
    await response.body?.cancel()
    return null
  }
  const headers = new Headers(response.headers)
  for (const [name, value] of Object.entries(config.headers[page])) headers.set(name, value)
  headers.set('Cache-Control', 'private, no-store')
  headers.set('X-HTS-Commercial-Asset', page)
  headers.set('X-Robots-Tag', 'noindex, nofollow')
  return new Response(response.body, { headers })
}
