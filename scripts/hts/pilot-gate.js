import {accessGranted} from '../../lib/hts/light/cloudflare'

// The QA hostname must also be behind a host-wide Cloudflare Access policy.
// Do not trust the presence of an Access cookie, even on signed-out pages.
export default {
  async fetch(request, env, context) {
    const url = new URL(request.url)
    if (url.origin !== env.ORIGIN || env.HTS_PRIVATE_PREVIEW !== 'true' ||
        !await accessGranted(request, env.ACCESS_ISSUER, env.ACCESS_AUD)) {
      return new Response(null, {status:403, headers:{'Cache-Control':'private, no-store'}})
    }
    if (url.pathname.startsWith('/_hts-public/')) return new Response(null,{status:404})
    if (/^\/(es|en)\/auth\/login$/.test(url.pathname) || url.pathname.startsWith('/es/catalogo')) {
      // A valid Access assertion is not an application login. Keep all HTS
      // cookies and request metadata when selecting the anonymous fast path.
      const headers = new Headers(request.headers)
      headers.delete('cf-access-jwt-assertion')
      const cookies = (headers.get('cookie') || '').split(';').filter(c=>c.trim()&&!/^\s*CF_Authorization=/.test(c))
      if(cookies.length) headers.set('cookie',cookies.join(';'))
      else headers.delete('cookie')
      request = new Request(request,{headers})
    }
    const {default:app} = await import('./hts-light-entry.mjs')
    return app.fetch(request,env,context)
  }
}
