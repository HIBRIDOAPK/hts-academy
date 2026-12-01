import {afterEach,describe,expect,it,vi} from 'vitest'
import {activationEnabled,activationUrl,parseActivation} from '@/lib/hts/activation'
afterEach(()=>vi.unstubAllEnvs())
describe('HTS private activation',()=>{
  it('requires all three explicit release flags',()=>{
    vi.stubEnv('HTS_PRIVATE_PREVIEW','true');vi.stubEnv('HTS_ADMISSIONS_ENABLED','true');vi.stubEnv('HTS_MANUAL_ACTIVATION_ENABLED','false')
    expect(activationEnabled()).toBe(false)
    vi.stubEnv('HTS_MANUAL_ACTIVATION_ENABLED','true')
    expect(activationEnabled()).toBe(true)
    vi.stubEnv('HTS_ADMISSIONS_ENABLED','false')
    expect(activationEnabled()).toBe(false)
  })
  it('places secrets only in the URL fragment',()=>{
    const hash='a'.repeat(64), invite='b'.repeat(64)
    const url=new URL(activationUrl('https://example.test/es/join-school?invite='+invite,hash))
    expect(url.pathname).toBe('/es/auth/activar-cuenta');expect(url.search).toBe('')
    expect(new URLSearchParams(url.hash.slice(1)).get('hash')).toBe(hash)
    expect(new URLSearchParams(url.hash.slice(1)).get('invite')).toBe(invite)
    expect(new URLSearchParams(url.hash.slice(1)).get('kind')).toBe('invite')
  })
  it('carries the safe link kind and keeps legacy links redeemable',()=>{
    const hash='a'.repeat(64),invite='b'.repeat(64)
    const url=new URL(activationUrl('https://example.test/es/join-school?invite='+invite,hash,'recovery'))
    expect(new URLSearchParams(url.hash.slice(1)).get('kind')).toBe('recovery')
    const legacy=new FormData();legacy.set('hash',hash);legacy.set('invite',invite);legacy.set('password','SyntheticPassword123!')
    expect(parseActivation(legacy)?.kind).toBe('invite')
    legacy.set('kind','invalid');expect(parseActivation(legacy)).toBeNull()
  })
  it('rejects malformed tokens and short passwords',()=>{
    const f=new FormData();f.set('hash','a'.repeat(64));f.set('invite','b'.repeat(64));f.set('password','short')
    expect(parseActivation(f)).toBeNull();f.set('password','SyntheticPassword123!')
    expect(parseActivation(f)?.invite).toBe('b'.repeat(64));f.set('hash','invalid')
    expect(parseActivation(f)).toBeNull()
  })
})
