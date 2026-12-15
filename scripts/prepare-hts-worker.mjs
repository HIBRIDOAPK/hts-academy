import { readFile, rename, writeFile } from 'node:fs/promises'

const mode = process.argv[2]
const pilot = mode === '--isolated-qa' || mode === '--isolated-local'
const local = mode === '--isolated-local'
if (!pilot && mode !== '--smoke' && mode !== '--preview') {
  throw new Error('Use --smoke for local CI or --preview for the private Cloudflare Worker')
}

const preview = pilot || mode === '--preview'
// Explicit release switches only. Smoke builds and unset flags remain closed.
const admissionsEnabled = preview && process.env.HTS_ADMISSIONS_ENABLED === 'true'
const activationEnabled = preview && process.env.HTS_MANUAL_ACTIVATION_ENABLED === 'true'
if (activationEnabled && !admissionsEnabled) throw new Error('HTS activation requires admissions to be enabled')
const workerName = pilot ? 'hts-academy-cpu-qa' : preview ? 'hts-academy-preview' : 'hts-academy-test'
const host = local ? '127.0.0.1:3521' : pilot ? 'hts-academy-cpu-qa.megamarket-offcial.workers.dev' : preview ? 'hts-academy-preview.megamarket-offcial.workers.dev' : '127.0.0.1:8787'
const appUrl = `${preview && !local ? 'https' : 'http'}://${host}`
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY

if (!supabaseUrl || !publishableKey) throw new Error('Missing public Supabase configuration')
if (pilot) {
  const claims = local ? JSON.parse(Buffer.from(publishableKey.split('.')[1], 'base64url')) : null
  if (local ? (supabaseUrl !== 'http://127.0.0.1:55321' || claims?.role !== 'anon')
    : (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(supabaseUrl) ||
       supabaseUrl === 'https://yaygrlfqfkjamlvbdhjq.supabase.co' ||
       !/^sb_publishable_[\w-]{20,}$/.test(publishableKey))) {
    throw Error('Isolated staging requires the QA database and its public browser key')
  }
}
if (preview && !pilot && supabaseUrl !== 'https://yaygrlfqfkjamlvbdhjq.supabase.co') {
  throw new Error('The private Worker must use the HTS Academy Supabase project')
}

const config = await readFile('vite.config.ts', 'utf8')
if (!config.includes('vinext') || !config.includes('@cloudflare/vite-plugin')) {
  throw new Error('Run vinext init for Cloudflare before preparing the Worker')
}
await rename('vite.config.ts', 'vite.generated.ts')

await writeFile('worker-badge-disabled.mjs', `
// PDF and QR stay enabled. PNG badges use native Node addons.
export async function generateAndUploadBadge() {
  return null;
}
`)

await writeFile('vite.config.ts', `
import { createRequire } from 'node:module'
import { dirname, join, relative } from 'node:path'
import { defineConfig, mergeConfig, type UserConfigFn } from 'vite'
import generatedConfig from './vite.generated.ts'
import { htsDisabledPath } from './lib/hts/features'

const require = createRequire(import.meta.url)
const rpcWebSockets = join(dirname(require.resolve('rpc-websockets')), 'index.browser.mjs')
const appDirectory = join(import.meta.dirname, 'app')

const disabledRouteModules = {
  page: 'import { notFound } from "next/navigation"; export default function DisabledPage() { notFound() }',
  api: 'function disabled() { return Response.json({ error: "Not found" }, { status: 404 }) } export { disabled as GET, disabled as POST, disabled as PUT, disabled as PATCH, disabled as DELETE, disabled as OPTIONS, disabled as HEAD }',
}

export default defineConfig(async (env) => {
  const base = typeof generatedConfig === 'function'
    ? await (generatedConfig as UserConfigFn)(env)
    : await generatedConfig
  return mergeConfig(base, {
    plugins: [{
      name: 'hts-prune-disabled-routes',
      enforce: 'pre',
      load(id) {
        const file = relative(appDirectory, id.split('?')[0]).replaceAll('\\\\', '/')
        if (file.startsWith('../')) return
        const entry = file.match(/^(.*)\\/(page|route)\\.tsx?$/)
        if (!entry) return
        const path = '/' + entry[1].replaceAll('[locale]', 'es')
        const kind = htsDisabledPath(path)
        if (kind && (entry[2] === 'page' ? kind === 'page' : kind === 'api')) return disabledRouteModules[kind]
      },
    }],
    // Cloudflare uploads every map emitted by a cf build. The full Next.js
    // server graph exceeds the platform's independent 60 MiB encoded-map
    // limit, while maps are not required to execute the production Worker.
    build: {
      sourcemap: false,
    },
    environments: {
      rsc: {
        build: { sourcemap: false },
      },
      ssr: {
        build: { sourcemap: false },
      },
    },
    define: {
      'process.env.HTS_PRIVATE_PREVIEW': JSON.stringify('true'),
      'process.env.HTS_ADMISSIONS_ENABLED': ${JSON.stringify(JSON.stringify(String(admissionsEnabled)))},
      'process.env.HTS_MANUAL_ACTIVATION_ENABLED': ${JSON.stringify(JSON.stringify(String(activationEnabled)))},
      'process.env.NEXT_PUBLIC_SUPABASE_URL': ${JSON.stringify(JSON.stringify(supabaseUrl))},
      'process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY': ${JSON.stringify(JSON.stringify(publishableKey))},
      'process.env.NEXT_PUBLIC_PLATFORM_DOMAIN': ${JSON.stringify(JSON.stringify(host))},
      'process.env.NEXT_PUBLIC_APP_URL': ${JSON.stringify(JSON.stringify(appUrl))},
    },
    resolve: {
      alias: [
        { find: /^rpc-websockets$/, replacement: rpcWebSockets },
        { find: /^\\.\\/badge-generator$/, replacement: join(import.meta.dirname, 'worker-badge-disabled.mjs') },
      ],
    },
  })
})
`)

await writeFile('cloudflare.config.ts', `
import { bindings, defineConfig, defineWorker } from 'cf/config'

export default defineConfig({
  worker: defineWorker({
    name: ${JSON.stringify(workerName)},
    entrypoint: 'vinext/server/fetch-handler',
    compatibilityDate: '2026-11-29',
    compatibilityFlags: ['nodejs_compat'],
    workersDev: ${preview},
    previewUrls: false,
    assets: {
      htmlHandling: 'none',
      notFoundHandling: 'none',
      runWorkerFirst: ['/*', '!/_next/static/*', '!/*/_next/static/*'],
    },
    env: {
      ASSETS: bindings.assets(),
      HTS_PRIVATE_PREVIEW: bindings.text('true'),
      HTS_ADMISSIONS_ENABLED: bindings.text(${JSON.stringify(String(admissionsEnabled))}),
      HTS_MANUAL_ACTIVATION_ENABLED: bindings.text(${JSON.stringify(String(activationEnabled))}),
      ${preview ? 'SUPABASE_SERVICE_ROLE_KEY: bindings.secret(),' : ''}
    },
  }),
})
`)
