import { createSignal, createMemo, For, onCleanup } from 'solid-js'
import { render } from 'solid-js/web'
import { boot } from './host'
import {
  themes,
  colors,
  tones,
  stock,
  filter,
  read,
  initial,
  gestures,
  focus,
} from './shared'
function Panel() {
  const [shop, setShop] = createSignal(false)
  const [theme, setTheme] = createSignal(0)
  const [draft, setDraft] = createSignal(0)
  const [saved, setSaved] = createSignal(100)
  const [size, setSize] = createSignal(100)
  const [pos, setPos] = createSignal(initial())
  const [query, setQuery] = createSignal('')
  const [item, setItem] = createSignal(stock[0])
  const [color, setColor] = createSignal(0)
  const [receipt, setReceipt] = createSignal('')
  const [detail, setDetail] = createSignal(false)
  const dirty = createMemo(() => theme() !== draft() || saved() !== size())
  const matches = createMemo(() => filter(query()))
  let composing = false,
    alive = true
  const later = (selector: string) =>
    queueMicrotask(() => {
      if (alive) focus(selector)
    })
  const g = gestures(
    () => pos(),
    (p) => {
      setPos(p)
      if (p.open) later('.menu button')
    },
  )
  onCleanup(() => {
    alive = false
    g.dispose()
  })
  function go(active: boolean) {
    setShop(active)
    setPos({ ...pos(), open: false })
    later(active ? 'input[type=search]' : '#settings')
  }
  function apply() {
    setTheme(draft())
    setSaved(size())
  }
  function discard() {
    setDraft(theme())
    setSize(saved())
  }
  function commit(e: Event) {
    composing = false
    setQuery(read(e))
  }
  function input(e: Event) {
    if (!composing && !(e as InputEvent).isComposing) commit(e)
  }
  function choose(i: number) {
    setColor(i)
    setReceipt('')
  }
  function select(x: (typeof stock)[number]) {
    setItem(x)
    choose(x.id % 4)
    setDetail(true)
    later('#back')
  }
  function back() {
    setDetail(false)
    later(
      matches().some((x) => x.id === item().id)
        ? '[data-id="' + item().id + '"]'
        : 'input[type=search]',
    )
  }
  function purchase() {
    setReceipt('已模拟购买 · ' + colors[color()] + item().name)
  }
  return (
    <article data-theme={theme()}>
      <header>
        <strong>Soft &amp; Wet</strong>
        <nav>
          <button
            id="settings"
            aria-pressed={!shop()}
            onClick={() => go(false)}
          >
            设置
          </button>
          <button id="shop" aria-pressed={shop()} onClick={() => go(true)}>
            服装店
          </button>
        </nav>
      </header>
      <section hidden={shop()}>
        <h1>外观设置</h1>
        <div class="settings">
          <figure data-theme={draft()}>
            <svg aria-hidden="true" viewBox="0 0 480 225">
              <use href="#coast" />
            </svg>
            <figcaption style={'font-size:' + size() + '%'}>
              <small>海岸手记 · 18:45</small>
              <h2>灯塔下的傍晚</h2>海面泛起了金色的涟漪。
            </figcaption>
          </figure>
          <div class="controls">
            <h3>配色</h3>
            <div class="row">
              <For each={themes}>
                {(t, i) => (
                  <button
                    aria-pressed={draft() === i()}
                    onClick={() => setDraft(i())}
                  >
                    {t}
                  </button>
                )}
              </For>
            </div>
            <label>
              预览字号 · {size()}%
              <input
                type="range"
                min="90"
                max="130"
                step="10"
                value={size()}
                onInput={(e) => setSize(Number(read(e)))}
              />
            </label>
            <p role="status">
              {dirty()
                ? '正在预览，应用后生效。'
                : '已应用 · ' + themes[theme()] + ' ' + saved() + '%'}
            </p>
            <div class="row">
              <button
                id="discard"
                disabled={!dirty()}
                onClick={() => discard()}
              >
                放弃
              </button>
              <button
                class="primary"
                id="apply"
                disabled={!dirty()}
                onClick={() => apply()}
              >
                应用
              </button>
            </div>
          </div>
        </div>
        <aside>点按或向内滑动工具柄展开，沿边拖动移位，拖过中线换边。</aside>
      </section>
      <section hidden={!shop()} style={'font-size:' + saved() + '%'}>
        <h1>海岸服装店</h1>
        <input
          type="search"
          aria-label="搜索服装"
          placeholder="搜索服装"
          onCompositionStart={() => (composing = true)}
          onCompositionEnd={(e) => commit(e)}
          onInput={(e) => input(e)}
        />
        <div class="store" data-detail={detail()}>
          <div class="list">
            <For each={matches()}>
              {(x) => (
                <button
                  class="piece"
                  data-id={x.id}
                  aria-pressed={detail() && x.id === item().id}
                  onClick={() => select(x)}
                >
                  <svg
                    aria-hidden="true"
                    style={'color:' + tones[x.id % 4]}
                    viewBox="0 0 100 100"
                  >
                    <use href={x.shape} />
                  </svg>
                  <span>{x.name}</span>
                  <small>{x.price}</small>
                </button>
              )}
            </For>
            <p hidden={matches().length > 0}>没有匹配的服装。</p>
          </div>
          <div class="detail">
            <div hidden={detail()} class="empty">
              选择一件服装，查看配色与价格。
            </div>
            <div hidden={!detail()}>
              <button id="back" onClick={() => back()}>
                ‹ 返回列表
              </button>
              <svg
                aria-hidden="true"
                style={'color:' + tones[color()]}
                viewBox="0 0 100 100"
              >
                <use href={item().shape} />
              </svg>
              <h2>{item().name}</h2>
              <div class="row">
                <For each={colors}>
                  {(c, i) => (
                    <button
                      aria-pressed={color() === i()}
                      onClick={() => choose(i())}
                    >
                      {c}
                    </button>
                  )}
                </For>
              </div>
              <p role="status">
                {receipt() || colors[color()] + ' · ' + item().price}
              </p>
              <button
                id="buy"
                class="primary"
                disabled={item().id === 4}
                onClick={() => purchase()}
              >
                模拟购买 · {item().price}
              </button>
            </div>
          </div>
        </div>
      </section>
      <div class="dock" data-left={pos().left} style={'--y:' + pos().y + 'px'}>
        <button
          id="handle"
          aria-label="快捷工具"
          aria-expanded={pos().open}
          onPointerDown={g.down}
          onPointerMove={g.move}
          onPointerUp={g.up}
          onPointerCancel={g.cancel}
          onLostPointerCapture={g.cancel}
          onClick={g.toggle}
        >
          <svg viewBox="0 0 32 44" aria-hidden="true">
            <path
              d="M16 4L28 19L16 34L4 19Z M16 13L21 19L16 25L11 19Z M10 40H22"
              stroke="currentColor"
              fill="none"
              stroke-width="2"
            />
          </svg>
        </button>
        <div class="menu" hidden={!pos().open}>
          <button onClick={() => go(false)}>外观设置</button>
          <button onClick={() => go(true)}>服装店</button>
        </div>
      </div>
    </article>
  )
}
boot((target) => render(() => <Panel />, target))
