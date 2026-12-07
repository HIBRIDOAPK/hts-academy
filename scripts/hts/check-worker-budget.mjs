import assert from 'node:assert/strict'
import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

const [output] = process.argv.slice(2)
if (!output) throw new Error('Pass the Cloudflare Worker output directory.')

async function inventory(path) {
  const entries = await readdir(path, { recursive: true, withFileTypes: true })
  return Promise.all(entries.filter(entry => entry.isFile()).map(async entry => ({
    name: entry.name,
    bytes: (await stat(join(entry.parentPath, entry.name))).size,
  })))
}

const [worker, assets] = await Promise.all([
  inventory(join(output, 'bundle')),
  inventory(join(output, 'assets', '_next', 'static')),
])
const sumBytes = files => files.reduce((total, file) => total + file.bytes, 0)
const stats = {
  workerBytes: sumBytes(worker),
  staticBytes: sumBytes(assets),
  largestCssBytes: Math.max(0, ...assets.filter(file => file.name.endsWith('.css')).map(file => file.bytes)),
}
assert.ok(worker.length > 0 && assets.length > 0, 'Build inventory missing')
assert.ok(worker.every(file => !file.name.endsWith('.map')), 'Unexpected Worker source maps')
const budget = { workerBytes: 40 * 1024 ** 2, staticBytes: 24 * 1024 ** 2, largestCssBytes: 390 * 1024 }
console.log(JSON.stringify({ stats, budget }))
for (const [metric, limit] of Object.entries(budget)) {
  assert.ok(stats[metric] > 0 && stats[metric] <= limit, metric + ' outside its budget')
}
