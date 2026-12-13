import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright'
const out = resolve(
  import.meta.dirname,
  '../../../tests/artifacts/renewal44/frameworks',
)
const functional = JSON.parse(
  readFileSync(resolve(out, 'functional.json'), 'utf8'),
)
const browser = await chromium.launch(
  process.platform === 'win32' ? { channel: 'chrome' } : {},
)
const order = ['solid', 'svelte', 'vue']
const raw = []
const errors: string[] = []
try {
  assert.equal(functional.chrome, browser.version())
  for (let round = 0; round < 3; round++) {
    for (const name of order) {
      const file = resolve(out, name, 'index.html')
      assert.equal(
        createHash('sha256').update(readFileSync(file)).digest('hex'),
        functional.sizes[name].sha256,
      )
      const page = await browser.newPage({
        viewport: { width: 390, height: 780 },
        hasTouch: true,
        reducedMotion: 'reduce',
      })
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(pathToFileURL(file).href)
      const result = await page.evaluate(async () => {
        const el = (s: string) => document.querySelector<HTMLElement>(s)!
        const click = (s: string) => () => el(s).click()
        const filter = (value: string) => () => {
          const input = el('[type=search]') as HTMLInputElement
          input.value = value
          input.dispatchEvent(new InputEvent('input', { bubbles: true }))
        }
        const frame = () =>
          new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
        const data = []
        async function sample(
          task: string,
          action: () => void,
          done: () => boolean,
        ) {
          if (done()) throw Error(task + ' stale')
          await frame()
          let resolve!: () => void
          const changed = new Promise<void>((r) => (resolve = r))
          const observer = new MutationObserver(() => {
            if (done()) resolve()
          })
          observer.observe(el('article'), {
            childList: true,
            subtree: true,
            attributes: true,
          })
          const start = performance.now()
          action()
          const timeout = setTimeout(() => resolve(), 1000)
          await changed
          const dom = performance.now() - start
          clearTimeout(timeout)
          observer.disconnect()
          if (!done() || dom >= 1000) throw Error(task + ' failed')
          await frame()
          data.push({ task, dom, raf: performance.now() - start })
        }
        for (let i = 0; i < 5; i++) {
          await sample(
            'preview',
            click('.controls .row:first-of-type button:nth-child(2)'),
            () => el('figure').dataset.theme === '1',
          )
          await sample(
            'discard',
            click('#discard'),
            () => el('figure').dataset.theme === '0',
          )
          await sample('open', click('#handle'), () => !el('.menu').hidden)
          await sample(
            'shop',
            click('.menu button:last-child'),
            () => !el('.store').parentElement!.hidden,
          )
          await sample(
            'filter',
            filter('海'),
            () => document.querySelectorAll('.piece').length === 2,
          )
          await sample(
            'clear',
            filter(''),
            () => document.querySelectorAll('.piece').length === 12,
          )
          await sample(
            'detail',
            click('[data-id="1"]'),
            () => el('.store').dataset.detail === 'true',
          )
          await sample(
            'back',
            click('#back'),
            () => el('.store').dataset.detail === 'false',
          )
          click('#settings')()
          await frame()
        }
        return data
      })
      raw.push({ round, name, result })
      await page.close()
    }
    order.push(order.shift()!)
  }
  assert.deepEqual(errors, [])
  const summary = {}
  for (const name of order) {
    const samples = raw
      .filter((x) => x.name === name)
      .flatMap((x) => x.result.slice(8))
    const stats = (rows: any[]) =>
      Object.fromEntries(
        ['dom', 'raf'].map((key) => {
          const v = rows.map((x) => x[key]).sort((a, b) => a - b)
          return [
            key,
            [0.5, 0.9].map((p) =>
              Number(v[Math.ceil(v.length * p) - 1].toFixed(2)),
            ),
          ]
        }),
      )
    summary[name] = {
      count: samples.length,
      ...stats(samples),
      tasks: Object.fromEntries(
        [...new Set(samples.map((x) => x.task))].map((t) => [
          t,
          stats(samples.filter((x) => x.task === t)),
        ]),
      ),
    }
  }
  console.log(JSON.stringify(summary))
  writeFileSync(
    resolve(out, 'bench.json'),
    JSON.stringify(
      { chrome: browser.version(), sizes: functional.sizes, summary, raw },
      null,
      2,
    ),
  )
} finally {
  await browser.close()
}
