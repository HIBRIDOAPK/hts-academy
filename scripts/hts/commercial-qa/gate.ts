import {accessGranted} from '../../../lib/hts/light/cloudflare'

type Bindings = {
  ASSETS: {fetch: (request: Request) => Promise<Response>}
  ACCESS_AUD: string
  ACCESS_ISSUER: string
}

const host = 'hts-academy-cpu-qa.megamarket-offcial.workers.dev'
const headers = {
  'Cache-Control': 'private, no-store',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
}
export default {
  async fetch(request: Request, env: Bindings) {
    const url = new URL(request.url)
    if (url.origin !== 'https://' + host || !['GET','HEAD'].includes(request.method) ||
        !await accessGranted(request,env.ACCESS_ISSUER,env.ACCESS_AUD)) {
      return new Response(null,{status:403,headers})
    }
    if (url.pathname === '/' || url.pathname === '/es') {
      return new Response(null,{status:302,headers:{...headers,Location:'/es/catalogo'}})
    }
    if (url.pathname === '/favicon.ico') return new Response(null,{status:204,headers})
    if (!/^\/(?:es\/(?:auth\/login|catalogo(?:\/(?:HT-\d{3}|contacto|servicios|comparar))?)|_hts-qa\/[a-zA-Z0-9_-]+\.(?:webp|js|css))$/.test(url.pathname)) {
      return new Response(null,{status:404,headers})
    }
    // Never forward identity, cookies or search terms to the asset fetch.
    const asset = await env.ASSETS.fetch(new Request(url.origin + url.pathname, {method: request.method}))
    if (!asset.ok) return new Response(null,{status:404,headers})
    const type = asset.headers.get('content-type') || 'application/octet-stream'
    return new Response(asset.body,{headers:{...headers,'Content-Type':type}})
  },
}
