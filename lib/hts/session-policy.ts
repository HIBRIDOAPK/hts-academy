import type { CookieOptions } from '@supabase/ssr'

// This preference only limits browser storage. Auth and membership are always
// verified by the server, even if the preference has been modified.
export const rememberCookie = 'hts-remember-until'
export const rememberSeconds = 30 * 24 * 60 * 60

export function sessionOptions(options: CookieOptions, until?: string, now = Date.now()): CookieOptions {
  if (options.maxAge === 0 || process.env.HTS_PRIVATE_PREVIEW !== 'true') return options
  const next = { ...options }
  delete next.maxAge
  delete next.expires
  const remaining = Math.floor((Number(until) - now) / 1000)
  if (Number.isFinite(remaining) && remaining > 0 && remaining <= rememberSeconds) {
    next.maxAge = remaining
  }
  return next
}

export function rememberDevice(enabled: boolean) {
  if (process.env.HTS_PRIVATE_PREVIEW !== 'true') return
  const until = enabled ? Date.now() + rememberSeconds * 1000 : ''
  document.cookie = rememberCookie + '=' + until + '; Path=/; SameSite=Lax; Max-Age=' +
    (enabled ? rememberSeconds : 0) + (location.protocol === 'https:' ? '; Secure' : '')
}
