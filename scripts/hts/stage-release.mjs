import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { captureAnonymousLogin } from './capture-anonymous-login.mjs'

const [outputDirectory, stagingDirectory, previousVersion] = process.argv.slice(2)
if (!outputDirectory || !stagingDirectory || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(previousVersion ?? '')) {
  throw new Error('Usage: stage-release.mjs <worker-output> <new-staging-directory> <retained-version>')
}

const worker = 'hts-academy-preview'
const output = resolve(outputDirectory)
const stage = resolve(stagingDirectory)
const manifest = JSON.parse(await readFile(join(output, 'worker.config.json'), 'utf8'))
if (manifest.name !== worker || manifest.previewUrls !== false || !manifest.workersDev) {
  throw new Error('Expected the private HTS Worker build')
}

// Preserve Worker-first handling for the existing public files. Asset-first
// handles hashed files directly, falling through only for an unmatched path.
const entries = await readdir(join(output, 'assets'), { withFileTypes: true })
const publicRoutes = entries.filter(entry => entry.name !== '_next' && !entry.name.startsWith('.')
  && !['_headers', '_redirects'].includes(entry.name))
  .map(entry => `/${entry.name}${entry.isDirectory() ? '/*' : ''}`)
  .sort()

await mkdir(stage)
await Promise.all(['bundle', 'assets'].map(directory => cp(join(output, directory), join(stage, directory), { recursive: true })))
await cp(new URL('./worker-release-entry.mjs', import.meta.url), join(stage, 'bundle', 'hts-release.js'))
await cp(new URL('./anonymous-login-asset.mjs', import.meta.url), join(stage, 'bundle', 'anonymous-login-asset.mjs'))
await cp(new URL('./commercial-document.mjs', import.meta.url), join(stage, 'bundle', 'commercial-document.mjs'))
await captureAnonymousLogin(stage, manifest)

const config = {
  name: worker,
  main: 'bundle/hts-release.js',
  compatibility_date: manifest.compatibilityDate,
  compatibility_flags: manifest.compatibilityFlags,
  workers_dev: true,
  preview_urls: false,
  no_bundle: true,
  find_additional_modules: true,
  rules: [
    { type: 'ESModule', globs: ['**/*.js', '**/*.mjs'], fallthrough: true },
    { type: 'CompiledWasm', globs: ['**/*.wasm'], fallthrough: true },
    { type: 'Text', globs: ['**/*.css'] },
  ],
  vars: {
    HTS_PRIVATE_PREVIEW: 'true',
    HTS_ADMISSIONS_ENABLED: 'true',
    HTS_MANUAL_ACTIVATION_ENABLED: 'true',
    HTS_PREVIOUS_VERSION: previousVersion,
  },
  services: [{ binding: 'HTS_PREVIOUS_WORKER', service: worker }],
  assets: {
    directory: 'assets', binding: 'ASSETS', html_handling: 'none', not_found_handling: 'none',
    run_worker_first: publicRoutes,
  },
}

await writeFile(join(stage, 'wrangler.jsonc'), `${JSON.stringify(config, null, 2)}\n`)
