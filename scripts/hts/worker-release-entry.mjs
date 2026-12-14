import { commercialDocument } from './commercial-document.mjs'
import commercialConfig from './commercial-config.mjs'
import { anonymousLoginAsset, signedOutDashboard } from './anonymous-login-asset.mjs'

const host = 'hts-academy-preview.megamarket-offcial.workers.dev'
const worker = 'hts-academy-preview'
const internalHeader = 'x-hts-retained-asset'
const immutablePath = /^\/_next\/static\/(?:chunks|css|media|[\w-]{8,})\/[\w.-]+\.(?:js|css|woff2?|ttf|otf|webp|avif|png|svg|jpe?g|gif|ico)$/

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    // Access authenticates isolated Version URLs before this handler. Its
    // cookie alone does not represent an HTS application session.
    const protectedVersionHost = /^[a-f0-9]{8}-hts-academy-preview\.megamarket-offcial\.workers\.dev$/.test(url.hostname)
    if (url.hostname === host && env.HTS_PRIVATE_PREVIEW === 'true') {
      const redirect = signedOutDashboard(request, url)
      if (redirect) return redirect
    }
    const loginAsset = url.hostname === host || protectedVersionHost
      ? anonymousLoginAsset(request, url, protectedVersionHost) : null
    if (loginAsset) {
      const response = await env.ASSETS.fetch(new Request(new URL(loginAsset, url), {
        method: request.method,
      }))
      if (response.ok) {
        const headers = new Headers(response.headers)
        headers.set('Cache-Control', 'private, no-store')
        headers.set('X-HTS-Login-Asset', '1')
        return new Response(response.body, { headers })
      }
      await response.body?.cancel()
    }
    if (url.hostname === host && url.pathname.startsWith('/es/catalogo')) {
      const document = await commercialDocument(request, url, env, commercialConfig)
      if (document) return document
    }
    const isMissingAsset = url.hostname === host
      && (request.method === 'GET' || request.method === 'HEAD')
      && immutablePath.test(url.pathname)

    if (!isMissingAsset) {
      const { default: app } = await import('./index.js')
      return app.fetch(request, env, ctx)
    }

    // Matching current assets are served before this handler. Send missing
    // versioned paths to the retained build without forwarding user headers.
    if (!request.headers.has(internalHeader)) {
      try {
        const previous = await env.HTS_PREVIOUS_WORKER.fetch(new Request(`https://${host}${url.pathname}`, {
          method: request.method,
          redirect: 'manual',
          headers: {
            [internalHeader]: '1',
            'Cloudflare-Workers-Version-Overrides': `${worker}="${env.HTS_PREVIOUS_VERSION}"`,
          },
        }))
        const cacheControl = previous.headers.get('cache-control') ?? ''
        if (previous.status === 200 && /\bpublic\b/.test(cacheControl) && /\bimmutable\b/.test(cacheControl)
          && !previous.headers.has('set-cookie')) {
          return previous
        }
        await previous.body?.cancel()
      } catch (error) {
        console.warn('Retained static asset unavailable', error instanceof Error ? error.name : 'Error')
      }
    }
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  },
}
