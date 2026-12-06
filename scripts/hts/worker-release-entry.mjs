import app from './index.js'

const host = 'hts-academy-preview.megamarket-offcial.workers.dev'
const worker = 'hts-academy-preview'
const internalHeader = 'x-hts-retained-asset'
const immutablePath = /^\/_next\/static\/(?:chunks|css|media|[\w-]{8,})\/[\w.-]+\.(?:js|css|woff2?|ttf|otf|webp|avif|png|svg|jpe?g|gif|ico)$/

export default {
  ...app,
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    const isMissingAsset = url.hostname === host
      && (request.method === 'GET' || request.method === 'HEAD')
      && immutablePath.test(url.pathname)

    if (!isMissingAsset) return app.fetch(request, env, ctx)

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
