import { getSafeNextPath } from '@/lib/auth/safe-next-path'

export function htsLoginTarget(next: string | null, role: unknown, locale: string) {
  const base = '/' + locale + '/dashboard'
  if (role !== 'teacher' && role !== 'student' && role !== 'admin') return base
  const home = base + '/' + role
  const target = getSafeNextPath(next, '')
  if (!target) return home
  // Never send a regular member to an Access challenge via a stale return URL.
  const url = new URL(target, 'https://hts.invalid')
  const path = url.pathname.replace(/^\/(es|en)(?=\/)/, '')
  if (path !== '/dashboard/' + role && !path.startsWith('/dashboard/' + role + '/')) return home
  if (/%(?:25|2e|2f|5c)/i.test(path)) return home
  return '/' + locale + path + url.search + url.hash
}
