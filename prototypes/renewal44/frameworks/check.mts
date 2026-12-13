import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
const out = resolve(
  import.meta.dirname,
  '../../../tests/artifacts/renewal44/frameworks',
)
const sizes = JSON.parse(readFileSync(resolve(out, 'sizes.json'), 'utf8'))
const names = ['solid', 'svelte', 'vue']
const phone = { width: 390, height: 780 },
  wide = { width: 1280, height: 800 }
const browser = await chromium.launch(
  process.platform === 'win32' ? { channel: 'chrome' } : {},
)
const errors: string[] = []
async function open(name: string) {
  const page = await browser.newPage({
    viewport: phone,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(3000)
  page.on('pageerror', (e) => {
    errors.push(name + ': ' + e.message)
    console.error(e.message)
  })
  const file = resolve(out, name, 'index.html')
  assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), sizes[name].sha256)
  await page.goto(pathToFileURL(file).href)
  await page.locator('#settings').waitFor()
  return page
}
async function run(name: string) {
  const p = await open(name)
  const q = (s: string) => p.locator(s),
    click = (s: string) => q(s).click()
  const focused = (s: string) =>
    q(s).evaluate((n) => n === document.activeElement)
  const shot = async (suffix: string) => {
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    await p.screenshot({ path: resolve(out, name + '-' + suffix + '.png') })
  }
  await click('.controls .row:first-of-type button:nth-child(2)')
  await q('input[type=range]').press('ArrowRight')
  await q('input[type=range]').press('ArrowRight')
  assert.equal(await q('figure').getAttribute('data-theme'), '1')
  assert.equal(await q('article').getAttribute('data-theme'), '0')
  await click('#discard')
  assert.equal(await q('input[type=range]').inputValue(), '100')
  assert.equal(await q('figure').getAttribute('data-theme'), '0')
  await click('.controls .row:first-of-type button:nth-child(3)')
  await q('input[type=range]').press('ArrowRight')
  await q('input[type=range]').press('ArrowRight')
  await click('#apply')
  assert.equal(await q('article').getAttribute('data-theme'), '2')
  await shot('settings')
  const cdp = await p.context().newCDPSession(p)
  const handle = q('#handle')
  const origin = await handle.boundingBox()
  assert.ok(origin && origin.width === 44 && origin.height === 84)
  async function drag(dx: number, dy: number, cancel = false) {
    const r = (await handle.boundingBox())!
    const x = r.x + 22,
      y = r.y + 42
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y }],
    })
    for (const d of [0.5, 1])
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x + d * dx, y: y + d * dy }],
      })
    await cdp.send('Input.dispatchTouchEvent', {
      type: cancel ? 'touchCancel' : 'touchEnd',
      touchPoints: [],
    })
  }
  await handle.tap()
  await q('.menu').waitFor()
  await handle.tap()
  await q('.menu').waitFor({ state: 'hidden' })
  await drag(-290, -100, true)
  assert.deepEqual(await handle.boundingBox(), origin)
  await drag(-60, 0)
  await q('.menu').waitFor()
  assert.ok(await focused('.menu button:first-child'))
  await shot('edge')
  await p.keyboard.press('Escape')
  assert.ok(await focused('#handle'))
  await drag(0, -85)
  assert.equal((await handle.boundingBox())!.y, origin.y - 85)
  await drag(-310, 0)
  assert.equal((await handle.boundingBox())!.x, 0)
  assert.ok(await q('.menu').isHidden())
  await drag(70, 0)
  await click('.menu button:last-child')
  const input = q('[type=search]')
  assert.ok(await focused('[type=search]'))
  const node = await input.elementHandle()
  await input.evaluate((n) => {
    const w = window as any
    w.trace = []
    for (const e of [
      'compositionstart',
      'compositionupdate',
      'compositionend',
      'input',
    ])
      n.addEventListener(e, () => w.trace.push(e))
  })
  const compose = (text: string) =>
    cdp.send('Input.imeSetComposition', {
      text,
      selectionStart: text.length,
      selectionEnd: text.length,
    })
  await compose('hai')
  assert.equal(await q('.piece').count(), 12)
  await compose('')
  assert.equal(await input.inputValue(), '')
  await compose('hai')
  await cdp.send('Input.insertText', { text: '海' })
  assert.equal(await q('.piece').count(), 2)
  assert.ok(await node!.evaluate((n) => n === document.activeElement))
  const trace = await p.evaluate(() => (window as any).trace)
  assert.ok(trace.filter((x) => x === 'compositionupdate').length >= 2)
  for (const e of ['compositionstart', 'compositionend'])
    assert.equal(trace.filter((x) => x === e).length, 2)
  await p.keyboard.insertText('岸')
  assert.equal(await q('.piece').count(), 1)
  await input.fill('')
  await click('[data-id="4"]')
  assert.ok(await q('#buy').isDisabled())
  await click('#back')
  const scroll = await q('.list').evaluate((n) => {
    n.scrollTop = 285
    return n.scrollTop
  })
  assert.ok(scroll > 0)
  await click('[data-id="7"]')
  assert.ok(await q('.list').isHidden())
  await click('.detail .row button:nth-child(3)')
  await click('#buy')
  assert.equal(await q('.detail p').textContent(), '已模拟购买 · 松绿云杉夹克')
  await shot('detail')
  await p.setViewportSize(wide)
  assert.ok(await q('.list').isVisible())
  assert.equal(await q('.detail h2').textContent(), '云杉夹克')
  await shot('wide')
  await p.setViewportSize(phone)
  await click('#back')
  assert.ok(await focused('[data-id="7"]'))
  assert.equal(await q('.list').evaluate((n) => n.scrollTop), scroll)
  assert.ok(
    await node!.evaluate((n) => n === document.querySelector('[type=search]')),
  )
  await shot('list')
  for (let i = 0; i < 3; i++) {
    const diagnostics = await p.evaluate(async () => {
      const t = (window as any).trial
      document.querySelector<HTMLButtonElement>('#shop')!.click()
      t.destroy()
      const before = t.inspect()
      t.mount()
      await new Promise(requestAnimationFrame)
      if (document.activeElement !== document.body) throw Error('stale focus')
      return [before, t.inspect()]
    })
    assert.equal(diagnostics[0].mounts.length, 0)
    assert.equal(diagnostics[1].mounts.length, 1)
    assert.deepEqual(diagnostics[1].errors, [])
    assert.equal(await q('article').count(), 1)
    assert.equal(await q('article').getAttribute('data-theme'), '0')
    await handle.tap()
    await q('.menu').waitFor()
  }
  await p.close()
  return { trace, scroll, remounts: 3 }
}
try {
  const functional = {}
  for (const n of names) {
    console.log(n)
    functional[n] = await run(n)
  }
  assert.deepEqual(errors, [])
  writeFileSync(
    resolve(out, 'functional.json'),
    JSON.stringify({ chrome: browser.version(), sizes, functional }, null, 2),
  )
  console.log('PASS', functional)
} finally {
  await browser.close()
}
