import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
import solid from 'vite-plugin-solid'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
const out = resolve(
  import.meta.dirname,
  '../../../tests/artifacts/renewal44/frameworks',
)
const coast = readFileSync('../index.html', 'utf8').match(
  /<symbol id="coast"[\s\S]*?<\/symbol>/,
)![0]
const sizes = {}
for (const [name, plugin] of Object.entries({
  solid: solid(),
  vue: vue(),
  svelte: svelte(),
})) {
  const dir = resolve(out, name)
  mkdirSync(dir, { recursive: true })
  const result = await build({
    configFile: false,
    plugins: [plugin],
    resolve: { conditions: ['browser', 'module', 'production'] },
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      target: 'es2022',
      write: false,
      minify: 'esbuild',
      lib: {
        entry: name + (name === 'solid' ? '.tsx' : '.ts'),
        formats: ['iife'],
        name: 'Trial',
      },
    },
  })
  const bundle = (Array.isArray(result) ? result[0] : result).output
  if (bundle.length !== 1 || bundle[0].type !== 'chunk')
    throw Error('Unexpected output')
  const { code, modules } = bundle[0]
  for (const other of ['solid-js', 'vue', 'svelte'])
    if (
      !other.startsWith(name) &&
      Object.keys(modules).some((file) =>
        file.replaceAll('\\', '/').includes('/node_modules/' + other + '/'),
      )
    )
      throw Error('Mixed runtime')
  const html = readFileSync('template.html', 'utf8')
    .replace('@name', name)
    .replace('@coast', () => coast)
    .replace('@css', () => readFileSync('common.css', 'utf8'))
    .replace('@js', () => code)
  writeFileSync(resolve(dir, 'index.html'), html)
  sizes[name] = {
    bytes: Buffer.byteLength(code),
    gzip: gzipSync(code, { level: 9 }).length,
    html: Buffer.byteLength(html),
    sha256: createHash('sha256').update(html).digest('hex'),
  }
}
writeFileSync(resolve(out, 'sizes.json'), JSON.stringify(sizes, null, 2))
console.table(sizes)
