// Only the Next.js request context is supplied. No DB, Auth, Storage or route mocks.
import assert from 'node:assert/strict'
import {AsyncLocalStorage} from 'node:async_hooks'
import {createRequire, registerHooks} from 'node:module'
import {randomUUID} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'
import {createServerClient} from '@supabase/ssr'

const env = process.env
const local = 'http://127.0.0.1:55321'
assert.equal(env.LAB_DB, local, 'Solo se admite el laboratorio local')
assert(env.LAB_ANON && env.LAB_ADMIN && env.HTS_RESULTS, 'Faltan variables del laboratorio')
const origin = 'http://127.0.0.1:3521'
Object.assign(env, {
  NEXT_PUBLIC_SUPABASE_URL: local,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY: env.LAB_ANON,
  SUPABASE_SERVICE_ROLE_KEY: env.LAB_ADMIN,
  NEXT_PUBLIC_APP_URL: origin,
  HTS_PRIVATE_PREVIEW: 'true'
})
const realFetch = globalThis.fetch
globalThis.fetch = (input, init) => {
  const target = new URL(input.url ?? input)
  // The PDF renderer loads its embedded Yoga WASM from a data: URL.
  if (target.protocol !== 'data:') assert.equal(target.origin, local, 'Solicitud externa bloqueada')
  return realFetch(input, {...init, redirect: 'error'})
}
globalThis.AsyncLocalStorage ??= AsyncLocalStorage
const require = createRequire(import.meta.url)
// Match the Next server alias and the import-only PDF dependency under Node 24.
registerHooks({resolve(specifier, context, next) {
  if (specifier.startsWith('@react-pdf/hyphenate')) {
    return next(specifier, {...context, conditions: [...context.conditions, 'import']})
  }
  return next(specifier === 'server-only' ? 'next/dist/compiled/server-only/empty.js' : specifier, context)
}})
require('tsx/cjs')
const {NextRequest} = require('next/server')
const {workAsyncStorage} = require('next/dist/server/app-render/work-async-storage.external')
const {workUnitAsyncStorage} = require('next/dist/server/app-render/work-unit-async-storage.external')
export const routes = {
  submitGrade: require('../../../app/api/exams/[examId]/grade/route.ts').POST,
  resource: require('../../../app/api/lessons/[lessonId]/resources/[resourceId]/url/route.ts').GET,
  upload: require('../../../app/actions/teacher/lesson-resources.ts').uploadLessonResource,
  roles: require('../../../app/actions/admin/users.ts').updateUserRoles,
  deactivate: require('../../../app/actions/admin/users.ts').deactivateUser,
  reactivate: require('../../../app/actions/admin/users.ts').reactivateUser,
  joinSchool: require('../../../lib/tenant/join-school.ts').joinSchool,
  verify: require('../../../app/api/certificates/verify/[code]/route.ts').GET,
  certificate: require('../../../app/api/certificates/[id]/route.ts').GET,
}
export const tenant_id = randomUUID()
export const service = createClient(local, env.LAB_ADMIN, {auth: {persistSession: false, autoRefreshToken: false}})
export const client = jar => createServerClient(local, env.LAB_ANON, {
  cookies: {
    getAll: () => [...jar].map(([name, value]) => ({name, value})),
    setAll: entries => entries.forEach(({name, value}) => value ? jar.set(name, value) : jar.delete(name))
  }
})

export function dispatch(actor, path, handler, params={}, json) {
  const headers = new Headers({'x-forwarded-for': '127.0.0.1', 'x-tenant-id': tenant_id})
  if (actor) {
    headers.set('cookie', [...actor.jar].map(([k, v]) => k+'='+encodeURIComponent(v)).join('; '))
    headers.set('x-user-id', actor.id)
  }
  const req = new NextRequest(origin+path, {
    headers,
    ...(json === undefined ? {} : {method: 'POST', body: JSON.stringify(json)})
  })
  const unit = {type: 'request', phase: path.startsWith('/api/') ? 'render' : 'action',
    headers: req.headers, cookies: req.cookies, userspaceMutableCookies: req.cookies}
  return workAsyncStorage.run({route: path, page: path, incrementalCache: {}}, () => workUnitAsyncStorage.run(unit, () =>
    handler(req, {params: Promise.resolve(params)})))
}

export function data(result) {
  if (result.error) {
    const code = result.error.code || result.error.status || 'unknown'
    const message = result.error.message || ''
    throw new Error(String(code)+' '+message.replace(/[^a-zA-Z0-9 :,_.()-]/g, '').slice(0, 105))
  }
  return result.data
}
