import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
import solid from 'vite-plugin-solid'
import { buildSync } from 'esbuild'
import { resolve } from 'node:path'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
const out = resolve(
  import.meta.dirname,
  '../../../../tests/artifacts/renewal44/frameworks/round2',
)
mkdirSync(out, { recursive: true })
const read = (s: string) =>
  readFileSync(resolve(import.meta.dirname, '..', s), 'utf8')
const coast = read('../index.html').match(
  /<symbol id="coast"[\s\S]*?<\/symbol>/,
)![0]
const sources = {}
function swap(s: string, a: string, b: string) {
  if (!s.includes(a)) throw Error(a)
  return s.replace(a, b)
}
// Reuse the first-round settings and dock. Remove the entire owned shop and its handlers.
function transform(source: string, id: string) {
  if (id.endsWith('/frameworks/shared.ts'))
    return source
      .replace(
        "document.getElementById('handle')",
        "document.querySelector('main>div')?.shadowRoot?.querySelector<HTMLElement>('#handle')",
      )
      .replace(
        'document.querySelector<HTMLElement>(selector)?.focus',
        "(document.querySelector('main>div')?.shadowRoot?.querySelector<HTMLElement>(selector)??document.querySelector<HTMLElement>(selector))?.focus",
      )
  const jsx = id.endsWith('/frameworks/solid.tsx')
  if (!jsx && !id.endsWith('/frameworks/App.vue')) return
  const start = source.lastIndexOf('<section ', source.indexOf('海岸服装店')),
    end = source.indexOf('<div class="dock"')
  if (
    start < 0 ||
    end <= start ||
    !source.slice(start, end).includes('type="search"')
  )
    throw Error('shape')
  let s = source.slice(0, start) + source.slice(end)
  const a = s.indexOf('function commit('),
    b = jsx ? s.indexOf('return (\n    <article', a) : s.indexOf('</script>', a)
  if (a < 0 || b <= a) throw Error('handlers')
  s = s.slice(0, a) + s.slice(b)
  s = swap(
    s,
    'function go(active: boolean) {',
    'function go(active: boolean) {route(active);',
  )
  if (jsx) {
    s = swap(
      s,
      "import { boot } from './host'",
      "import {boot} from './round2/host';import {project} from './round2/rows';import {route} from './round2/native'",
    )
    s = swap(s, '<Panel />, target))', '<Panel />, target),project)')
    s = s.replace(/  const \[query,[\s\S]*?  const dirty =/, '  const dirty =')
  } else {
    s = swap(
      s,
      '<script setup lang="ts">',
      `<script setup lang="ts">import {route} from './round2/native';`,
    )
    s = s
      .replace(/  query,\s+item,\s+color,\s+receipt,\s+detail,/, '')
      .replace(/    query: '',[\s\S]*?detail: false,/, '')
  }
  return s
    .replace(/const matches = .*\n/, '')
    .replace(/let composing = false,\s+alive = true/, 'let alive = true')
}
for (const [name, plugin] of Object.entries({ solid: solid(), vue: vue() })) {
  const result = await build({
    configFile: false,
    plugins: [
      {
        name: 'hybrid',
        enforce: 'pre',
        transform(s, id) {
          return transform(s.replaceAll('\r', ''), id)
        },
      },
      plugin,
    ],
    resolve: { conditions: ['browser', 'module', 'production'] },
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      target: 'es2022',
      write: false,
      minify: 'esbuild',
      lib: {
        entry: name === 'solid' ? 'solid.tsx' : 'round2/vue.ts',
        formats: ['iife'],
        name: 'Hybrid',
      },
    },
  })
  const output = (Array.isArray(result) ? result[0] : result).output
  if (output.length !== 1 || output[0].type !== 'chunk')
    throw Error('unexpected bundle')
  const css =
    read('common.css') +
    '#shop-native{max-width:950px;padding:0 56px;margin:auto}.list,.detail{height:clamp(300px,100dvh - 340px,680px)}@media(max-width:700px){#shop-native{padding:0 20px}}'
  sources[name] = read('template.html')
    .replace('@name', name)
    .replace('@coast', () => coast)
    .replace('@css', () => css)
    .replace('@js', () => output[0].code)
}
const js = buildSync({
  entryPoints: ['round2/driver.ts'],
  bundle: true,
  write: false,
  format: 'iife',
  target: 'es2022',
}).outputFiles[0].text
const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#10161e;color:white}iframe{display:block;width:100vw;height:100vh;border:0}</style><body><script>const sources=${JSON.stringify(sources).replaceAll('<', '\\u003c')};${js}</script></body></html>`
writeFileSync(resolve(out, 'index.html'), html)
console.log(createHash('sha256').update(html).digest('hex'))
