import { rememberCookie, sessionOptions } from '@/lib/hts/session-policy'
import { createServerClient } from '@supabase/ssr'
import { accessTokenFromCookies, jwtClaims } from './session-cookie'
import { NextResponse, type NextRequest } from 'next/server'
import { cookieDomainForHost } from '@/lib/tenant/cookie-domain'

export async function updateSession(request: NextRequest, dashboardTenant?: string) {
  // Callers only copy cookies from this response. The final middleware response
  // forwards request headers after validation.
  const supabaseResponse = NextResponse.next()

  // The anonymous path does not need a Supabase client or its auth machinery.
  // Keep token validation and refresh identical for requests with a session.
  if (!request.cookies.getAll().some(cookie => cookie.name.startsWith('sb-'))) {
    return { response: supabaseResponse, user: null, supabase: null }
  }

  const cookieDomain = cookieDomainForHost(request.headers.get('x-forwarded-host') || request.headers.get('host'))

  // With Fluid compute, don't put this client in a global environment
  // variable. Always create a new one on each request.
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, {
              ...sessionOptions(options, request.cookies.get(rememberCookie)?.value),
              ...(cookieDomain ? { domain: cookieDomain } : {}),
            })
          )
        },
      },
    }
  )

  // Do not run code between createServerClient and
  // supabase.auth.getUser(). A simple mistake could make it very hard to debug
  // issues with users being randomly logged out.

  const validation = supabase.auth.getUser()
  // Speculate only a self-read with RLS. The hint is never authority.
  // Keep refresh serial near expiry, and reject any ID mismatch.
  const jwt = dashboardTenant && accessTokenFromCookies(request.cookies.getAll())
  const claims = jwt ? jwtClaims(jwt) : null
  const hint = claims?.sub
  const lookup = dashboardTenant && typeof hint === 'string'
    && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(hint)
    && typeof claims?.exp === 'number' && claims.exp > Date.now() / 1000 + 120
    ? supabase.from('tenant_users').select('id, role, user_id')
      .eq('user_id', hint).eq('tenant_id', dashboardTenant).eq('status', 'active').maybeSingle()
    : null
  const [{ data, error }, result] = await Promise.all([validation, lookup])
  const user = error ? null : data.user
  // A successful empty read means the user is not an active member. Only
  // missing speculation or an error should trigger another membership read.
  const activeMember = user && result && !result.error && hint === user.id
    && (!result.data || result.data.user_id === user.id) ? result.data : undefined

  // When the refresh token is invalid/expired, getUser() returns an error with no user.
  // The @supabase/ssr setAll callback may have already fired with the failed session,
  // but we need to explicitly clear all sb-* cookies from the response so the browser
  // deletes them. Without this, the browser's Supabase client will see stale cookies
  // and start an infinite refresh_token retry loop (400 → 429 → 400...).
  if (error && !user && error.status !== 429 && (error.status ?? 0) >= 400 && (error.status ?? 0) < 500) {
    // Clear cookies from both the request (for downstream server components)
    // and the response (for the browser via Set-Cookie headers).
    const sbCookies = request.cookies.getAll().filter(c => c.name.startsWith('sb-'))
    for (const { name } of sbCookies) {
      request.cookies.delete(name)
      supabaseResponse.cookies.set(name, '', {
        maxAge: 0,
        path: '/',
        ...(cookieDomain ? { domain: cookieDomain } : {}),
      })
    }
  }

  return { response: supabaseResponse, user, supabase, activeMember }
}
