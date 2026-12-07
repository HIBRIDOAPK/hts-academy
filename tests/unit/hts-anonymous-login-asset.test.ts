import { describe, expect, it } from 'vitest'
import { anonymousLoginAsset } from '../../scripts/hts/anonymous-login-asset.mjs'

function select(path: string, init?: RequestInit) {
  const url = new URL(path, 'https://hts-academy-preview.megamarket-offcial.workers.dev')
  return anonymousLoginAsset(new Request(url, init), url)
}

describe('HTS public login assets', () => {
  it('selects complete documents for anonymous GET and HEAD only', () => {
    expect(select('/es/auth/login')).toBe('/_hts-public/login-es.html')
    expect(select('/en/auth/login', { method: 'HEAD' })).toBe('/_hts-public/login-en.html')
    expect(select('/es/auth/login', { method: 'POST' })).toBeNull()
    expect(select('/es/dashboard/student')).toBeNull()
    expect(select('/es/auth/login/')).toBeNull()
    expect(select('/es/auth/login?next=/es/catalogo')).toBeNull()
  })

  it.each(['cookie', 'authorization', 'rsc', 'next-router-state-tree', 'next-action', 'cf-access-jwt-assertion'])(
    'leaves %s requests to the existing app',
    header => expect(select('/es/auth/login', { headers: { [header]: 'value' } })).toBeNull(),
  )
})
