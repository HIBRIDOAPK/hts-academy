import { rememberCookie, sessionOptions } from '@/lib/hts/session-policy'
import { createBrowserClient, parseCookieHeader, serializeCookieHeader } from '@supabase/ssr'
import { cookieDomainForHost } from '@/lib/tenant/cookie-domain'

export function createClient() {
  const cookieDomain =
    typeof window === 'undefined' ? undefined : cookieDomainForHost(window.location.host)

  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY!,
    {
      cookies: process.env.HTS_PRIVATE_PREVIEW === 'true' && typeof document !== 'undefined' ? {
        getAll: () => parseCookieHeader(document.cookie),
        setAll(items) {
          const until = parseCookieHeader(document.cookie).find(c => c.name === rememberCookie)?.value
          for (const { name, value, options } of items) {
            document.cookie = serializeCookieHeader(name, value, {
              ...sessionOptions(options, until), secure: location.protocol === 'https:',
            })
          }
        },
      } : undefined,
      cookieOptions: cookieDomain
        ? { domain: cookieDomain, path: '/' }
        : undefined,
    }
  )
}
