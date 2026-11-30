import { admissionsEnabled } from '@/lib/hts/admissions'

export function activationEnabled() {
  return admissionsEnabled() && process.env.HTS_MANUAL_ACTIVATION_ENABLED === 'true'
}

export function parseActivation(form: FormData) {
  const hash = form.get('hash')
  const invite = form.get('invite')
  const password = form.get('password')
  if (typeof hash !== 'string' || !/^[A-Za-z0-9_-]{32,256}$/.test(hash) ||
      typeof invite !== 'string' || !/^[a-f0-9]{32,128}$/i.test(invite) ||
      typeof password !== 'string' || password.length < 12 || password.length > 128) return null
  return { hash, invite: invite.toLowerCase(), password }
}

/** Keep both credentials out of server access logs, referrers and prefetch requests. */
export function activationUrl(joinUrl: string, hash: string) {
  const join = new URL(joinUrl)
  const invite = join.searchParams.get('invite')
  if (!invite || !/^[a-f0-9]{32,128}$/i.test(invite) || !/^[A-Za-z0-9_-]{32,256}$/.test(hash)) throw new Error('Invalid activation')
  const url = new URL('/es/auth/activar-cuenta', join.origin)
  url.hash = new URLSearchParams({hash,invite}).toString()
  return url.toString()
}
