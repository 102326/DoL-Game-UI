import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
const out = resolve(
  import.meta.dirname,
  '../../../../tests/artifacts/renewal44/frameworks/round2',
)
const raw = readFileSync(resolve(out, 'device.jsonl'), 'utf8')
const [meta, screen, solid, vue, ...blocks] = raw
  .trim()
  .split(/\r?\n/)
  .map((line) => JSON.parse(line))
assert.equal(screen.start, true)
for (const [file, key] of [
  ['index.html', 'html'],
  ['round2.apk', 'apk'],
]) {
  const digest = createHash('sha256')
    .update(readFileSync(resolve(out, file)))
    .digest('hex')
  assert.equal(meta[key].toLowerCase(), digest)
}
assert.deepEqual([solid.name, vue.name], ['solid', 'vue'])
for (const gate of [solid, vue])
  assert.ok(
    gate.gate && gate.count === 396 && gate.orders === 2 && gate.scroll === 280,
  )
assert.ok(blocks.pop().done)
assert.deepEqual(
  blocks.map((b) => b.name),
  ['solid', 'vue', 'vue', 'solid'],
)
for (const [i, b] of blocks.entries()) {
  assert.equal(b.index, i + 2)
  assert.equal(b.cycles.length, 50)
  assert.equal(b.generation, 51)
  assert.equal(b.events.length, 40)
  for (const pair of [...b.events, ...b.cycles]) {
    assert.ok(
      pair.length === 2 && pair.every((n) => Number.isFinite(n) && n >= 0),
    )
  }
}
function stats(rows: number[][]) {
  const report = (i: number) => {
    const x = rows.map((r) => r[i]).sort((a, b) => a - b)
    return [0.5, 0.9, 1].map((p) => x[Math.ceil(p * x.length) - 1])
  }
  return { n: rows.length, a: report(0), b: report(1) }
}
function group(items: typeof blocks) {
  const events = items.flatMap((b) => b.events.slice(8))
  return {
    first: items.map((b) => [b.initial, b.initialRaf]),
    filter: stats(events.filter((_, i) => i % 8 < 6)),
    restore: stats(events.filter((_, i) => i % 8 === 5)),
    detail: stats(events.filter((_, i) => i % 8 >= 6)),
    cycle: stats(items.flatMap((b) => b.cycles)),
  }
}
const report = {
  meta,
  screen,
  gates: [solid, vue],
  columns:
    'n, a/b = [p50, p90, max] ms, a/b = JS+microtasks / next rAF for actions or mount / dispose for cycle',
  blocks: blocks.map((b) => ({ index: b.index, name: b.name, ...group([b]) })),
  aggregate: Object.fromEntries(
    ['solid', 'vue'].map((n) => [n, group(blocks.filter((b) => b.name === n))]),
  ),
}
console.log(JSON.stringify(report.blocks), JSON.stringify(report.aggregate))
writeFileSync(
  resolve(out, 'summary.json'),
  JSON.stringify(report, null, 2) + '\n',
)
