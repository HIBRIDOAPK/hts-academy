import { describe, expect, it, vi } from 'vitest'
import { commercialDocument } from '../../scripts/hts/commercial-document.mjs'

const url = new URL('https://example.invalid/es/catalogo')
const config = { endpoint: 'https://example.invalid/rows', publishable: 'public', headers: { catalogo: {}, contacto: {} } }
const assets = { fetch: async () => new Response('empty', { headers: { 'content-type': 'text/html' } }) }
const env = { HTS_PRIVATE_PREVIEW: 'true', ASSETS: assets }
const request = (headers = {}) => new Request(url, { headers: { accept: 'text/html', ...headers } })

describe('HTS anonymous commercial documents', () => {
  it('requires a fresh empty count and never forwards identity', async () => {
    const read = vi.fn(async () => new Response(null, { headers: { 'content-range': '*/0' } }))
    const result = await commercialDocument(request(), url, env, config, read)
    expect(read).toHaveBeenCalledWith(config.endpoint, expect.objectContaining({
      method: 'HEAD', redirect: 'manual', headers: { apikey: 'public', Prefer: 'count=exact', 'Cache-Control': 'no-store' },
    }))
    expect(result?.headers.get('cache-control')).toBe('private, no-store')
    expect(await result?.text()).toBe('empty')
  })
  it.each(['0-0/327','*/1','*/*',''])('defers on nonempty or unknown count %s', async count => {
    const read = async () => new Response(null, { headers: { 'content-range': count } })
    expect(await commercialDocument(request(), url, env, config, read)).toBeNull()
  })
  it('does not mask errors or expose assets outside preview', async () => {
    const read = vi.fn(async () => { throw Error('timeout') })
    expect(await commercialDocument(request(), url, env, config, read)).toBeNull()
    expect(await commercialDocument(request(), url, env, config, async () => new Response(null, {status:503,headers:{'content-range':'*/0'}}))).toBeNull()
    expect(await commercialDocument(request(), url, {}, config, read)).toBeNull()
    expect(read).toHaveBeenCalledTimes(1)
  })
  it.each(['cookie','authorization','rsc','next-action','next-router-state-tree','cf-access-jwt-assertion'])('bypasses %s', async name => {
    const read = vi.fn()
    expect(await commercialDocument(request({[name]:'test'}), url, env, config, read)).toBeNull()
    expect(read).not.toHaveBeenCalled()
  })
  it('leaves filters, details, dashboard and mutations to the application', async () => {
    const read = vi.fn()
    for (const path of ['?q=audio','/es/catalogo/HT-001','/es/dashboard/admin']) {
      const target = new URL(path,url)
      expect(await commercialDocument(new Request(target,{headers:{accept:'text/html'}}), target, env, config, read)).toBeNull()
    }
    expect(await commercialDocument(new Request(url,{method:'POST',headers:{accept:'text/html'}}), url, env, config, read)).toBeNull()
    expect(read).not.toHaveBeenCalled()
  })
})
