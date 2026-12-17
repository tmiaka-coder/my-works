import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative, resolve, sep } from 'node:path'

const outputDirectory = resolve('dist')
const workerPath = join(outputDirectory, 'sw.js')
const template = await readFile(workerPath, 'utf8')
const generator = await readFile(new URL(import.meta.url), 'utf8')

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name)
    return entry.isDirectory() ? listFiles(path) : [path]
  }))
  return files.flat()
}

const assets = (await listFiles(outputDirectory))
  .filter((path) => path !== workerPath)
  .map((path) => relative(outputDirectory, path).split(sep).join('/'))
  .sort()
const urls = ['./', ...assets.map((asset) => `./${asset}`)]
const version = createHash('sha256')
  .update(generator)
  .update(template)
  .update(JSON.stringify(assets))
  .update(Buffer.concat(await Promise.all(assets.map((asset) => readFile(join(outputDirectory, asset))))))
  .digest('hex')
  .slice(0, 12)

const worker = template
  .replace('__CACHE_VERSION__', version)
  .replace('__PRECACHE_URLS__', JSON.stringify(urls))
await writeFile(workerPath, worker, 'utf8')
console.log(`Generated offline worker with ${urls.length} same-origin app assets.`)
