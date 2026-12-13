import type { Host } from '../../../../framework/contracts'
import { shop, input, list, rows, status, back, buy, matches } from './native'
const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))
const time = () => performance.now()
const ms = (start: number) => Number((time() - start).toFixed(2))
function check(ok: unknown, where: string) {
  if (!ok) throw Error(where)
}
const shadow = () => document.querySelector('main>div')!.shadowRoot!
function inner(selector: string) {
  return shadow().querySelector<HTMLElement>(selector)!
}
function edit(value: string, composing = false) {
  input.value = value
  input.dispatchEvent(
    new InputEvent('input', {
      bubbles: true,
      data: value,
      isComposing: composing,
    }),
  )
}
function working(host: Host, n: number) {
  const d = host.getDiagnostics()
  check(
    !d.errors.length &&
      d.mounts.length === n &&
      document.querySelectorAll('main>div').length === n,
    'ownership ' + n,
  )
  check(
    input === document.querySelector('input') &&
      input.getRootNode() === document,
    'search identity',
  )
  check(
    list.querySelectorAll('.slot').length === n * matches().length,
    'slot count',
  )
  check(
    list.querySelectorAll('button').length === matches().length,
    'button count',
  )
}
function settings() {
  check(inner('#handle').getRootNode() === shadow(), 'open root')
  inner('.controls button:nth-child(2)').click()
}
async function gate(start: () => void, host: Host) {
  start()
  await frame()
  working(host, 1)
  settings()
  await frame()
  check(
    inner('figure').dataset.theme === '1' &&
      inner('article').dataset.theme === '0',
    'preview',
  )
  inner('#discard').click()
  await frame()
  check(inner('figure').dataset.theme === '0', 'discard')
  inner('.controls button:nth-child(3)').click()
  await frame()
  inner('#apply').click()
  await frame()
  check(inner('article').dataset.theme === '2', 'apply')
  let path = false
  document.addEventListener(
    'click',
    (e) => {
      path =
        e.composedPath().includes(inner('#handle')) &&
        e.target === shadow().host
    },
    { once: true },
  )
  inner('#handle').click()
  await frame()
  check(
    path && shadow().activeElement === inner('.menu button'),
    'composed focus',
  )
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  await frame()
  check(
    shadow().activeElement === inner('#handle') && inner('.menu').hidden,
    'escape',
  )
  inner('#handle').click()
  await frame()
  inner('.menu button:last-child').click()
  await frame()
  check(!shop.hidden && document.activeElement === input, 'external focus')
  for (const outcome of ['', '海']) {
    input.dispatchEvent(
      new CompositionEvent('compositionstart', { bubbles: true }),
    )
    input.dispatchEvent(
      new CompositionEvent('compositionupdate', { data: 'hai', bubbles: true }),
    )
    edit('hai', true)
    await frame()
    check(list.querySelectorAll('button').length === 396, 'composition')
    input.value = outcome
    input.dispatchEvent(
      new CompositionEvent('compositionend', { data: outcome, bubbles: true }),
    )
    edit(outcome)
    await frame()
    working(host, 1)
    check(
      document.activeElement === input &&
        matches().length === (outcome ? 66 : 396),
      'commit',
    )
  }
  edit('海岸')
  await frame()
  check(matches().length === 33, 'continuation')
  edit('')
  await frame()
  list.scrollTop = 280
  const y = list.scrollTop
  check(y > 0, 'scroll')
  rows[4].node.click()
  buy.click()
  check(buy.disabled && !status().orders, 'disabled')
  back.click()
  rows[7].node.click()
  check(document.activeElement === back, 'detail focus')
  buy.click()
  check(status().orders === 1, 'single order')
  back.click()
  check(
    document.activeElement === rows[7].node && list.scrollTop === y,
    'return',
  )
  inner('#settings').click()
  await frame()
  check(
    shop.hidden && shadow().activeElement === inner('#settings'),
    'return shadow',
  )
  inner('#shop').click()
  host.invalidateScene()
  await frame()
  working(host, 0)
  check(document.activeElement !== input, 'stale focus')
  shop.hidden = false
  edit('海')
  check(
    list.children.length === 66 && list.firstElementChild === rows[0].node,
    'native fallback',
  )
  edit('')
  rows[0].node.click()
  buy.click()
  back.click()
  check(status().orders === 2, 'native action')
  return { gate: true, count: rows.length, scroll: y, orders: status().orders }
}
export async function run(start: () => void, host: Host) {
  if (window.name === 'gate') return gate(start, host)
  await frame()
  const begin = time()
  start()
  await Promise.resolve()
  const initial = ms(begin)
  await frame()
  const initialRaf = ms(begin)
  working(host, 1)
  inner('#shop').click()
  await frame()
  check(document.activeElement === input, 'before series')
  const events: number[][] = []
  async function sample(fn: () => void, done: () => boolean) {
    await frame()
    const t = time()
    fn()
    await Promise.resolve()
    await Promise.resolve()
    const dom = ms(t)
    check(done(), 'sample ' + events.length)
    await frame()
    events.push([dom, ms(t)])
  }
  // Same sequence every block. First cycle is recorded as warmup.
  for (let i = 0; i < 5; i++) {
    for (const [q, n] of [
      ['海', 66],
      ['海岸', 33],
      ['海岸短袖 0', 9],
      ['海岸', 33],
      ['海', 66],
      ['', 396],
    ] as const) {
      await sample(
        () => edit(q),
        () =>
          list.querySelectorAll('.slot').length === n &&
          document.activeElement === input,
      )
    }
    await sample(
      () => rows[1].node.click(),
      () => status().selected === 1 && document.activeElement === back,
    )
    await sample(
      () => back.click(),
      () => status().selected === -1 && document.activeElement === rows[1].node,
    )
    input.focus({ preventScroll: true })
  }
  host.invalidateScene()
  await frame()
  working(host, 0)
  const cycles: number[][] = []
  for (let i = 0; i < 50; i++) {
    await frame()
    const t = time()
    start()
    await Promise.resolve()
    const mount = ms(t)
    working(host, 1)
    await frame()
    const u = time()
    host.invalidateScene()
    await Promise.resolve()
    const release = ms(u)
    working(host, 0)
    cycles.push([mount, release])
  }
  check(
    rows.every(({ node }, id) => node === list.children[id]),
    'identity',
  )
  return {
    initial,
    initialRaf,
    events,
    cycles,
    generation: host.getDiagnostics().generation,
  }
}
