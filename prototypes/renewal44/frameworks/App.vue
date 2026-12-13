<script setup lang="ts">
import { reactive, computed, nextTick, onUnmounted, toRefs } from 'vue'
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

const {
  shop,
  theme,
  draft,
  saved,
  size,
  pos,
  query,
  item,
  color,
  receipt,
  detail,
} = toRefs(
  reactive({
    shop: false,
    theme: 0,
    draft: 0,
    saved: 100,
    size: 100,
    pos: initial(),
    query: '',
    item: stock[0],
    color: 0,
    receipt: '',
    detail: false,
  }),
)
const dirty = computed(
  () => theme.value !== draft.value || saved.value !== size.value,
)
const matches = computed(() => filter(query.value))
let composing = false,
  alive = true
const later = (selector: string) =>
  nextTick(() => {
    if (alive) focus(selector)
  })
const g = gestures(
  () => pos.value,
  (p) => {
    pos.value = p
    if (p.open) later('.menu button')
  },
)
onUnmounted(() => {
  alive = false
  g.dispose()
})
function go(active: boolean) {
  shop.value = active
  pos.value = { ...pos.value, open: false }
  later(active ? 'input[type=search]' : '#settings')
}
function apply() {
  theme.value = draft.value
  saved.value = size.value
}
function discard() {
  draft.value = theme.value
  size.value = saved.value
}
function commit(e: Event) {
  composing = false
  query.value = read(e)
}
function input(e: Event) {
  if (!composing && !(e as InputEvent).isComposing) commit(e)
}
function choose(i: number) {
  color.value = i
  receipt.value = ''
}
function select(x: (typeof stock)[number]) {
  item.value = x
  choose(x.id % 4)
  detail.value = true
  later('#back')
}
function back() {
  detail.value = false
  later(
    matches.value.some((x) => x.id === item.value.id)
      ? '[data-id="' + item.value.id + '"]'
      : 'input[type=search]',
  )
}
function purchase() {
  receipt.value = '已模拟购买 · ' + colors[color.value] + item.value.name
}
</script>
<template>
  <article :data-theme="theme">
    <header>
      <strong>Soft &amp; Wet</strong>
      <nav>
        <button id="settings" :aria-pressed="!shop" @click="go(false)">
          设置</button
        ><button id="shop" :aria-pressed="shop" @click="go(true)">
          服装店
        </button>
      </nav>
    </header>
    <section :hidden="shop">
      <h1>外观设置</h1>
      <div class="settings">
        <figure :data-theme="draft">
          <svg aria-hidden="true" viewBox="0 0 480 225">
            <use href="#coast" />
          </svg>
          <figcaption :style="'font-size:' + size + '%'">
            <small>海岸手记 · 18:45</small>
            <h2>灯塔下的傍晚</h2>
            海面泛起了金色的涟漪。
          </figcaption>
        </figure>
        <div class="controls">
          <h3>配色</h3>
          <div class="row">
            <button
              v-for="(t, i) in themes"
              :key="i"
              :aria-pressed="draft === i"
              @click="draft = i"
            >
              {{ t }}
            </button>
          </div>
          <label
            >预览字号 · {{ size }}%<input
              type="range"
              min="90"
              max="130"
              step="10"
              :value="size"
              @input="size = Number(read($event))"
          /></label>
          <p role="status">
            {{
              dirty
                ? '正在预览，应用后生效。'
                : '已应用 · ' + themes[theme] + ' ' + saved + '%'
            }}
          </p>
          <div class="row">
            <button id="discard" :disabled="!dirty" @click="discard()">
              放弃</button
            ><button
              class="primary"
              id="apply"
              :disabled="!dirty"
              @click="apply()"
            >
              应用
            </button>
          </div>
        </div>
      </div>
      <aside>点按或向内滑动工具柄展开，沿边拖动移位，拖过中线换边。</aside>
    </section>
    <section :hidden="!shop" :style="'font-size:' + saved + '%'">
      <h1>海岸服装店</h1>
      <input
        type="search"
        aria-label="搜索服装"
        placeholder="搜索服装"
        @compositionstart="composing = true"
        @compositionend="commit($event)"
        @input="input($event)"
      />
      <div class="store" :data-detail="detail">
        <div class="list">
          <button
            v-for="x in matches"
            :key="x.id"
            class="piece"
            :data-id="x.id"
            :aria-pressed="detail && x.id === item.id"
            @click="select(x)"
          >
            <svg
              aria-hidden="true"
              :style="'color:' + tones[x.id % 4]"
              viewBox="0 0 100 100"
            >
              <use :href="x.shape" /></svg
            ><span>{{ x.name }}</span
            ><small>{{ x.price }}</small>
          </button>
          <p :hidden="matches.length > 0">没有匹配的服装。</p>
        </div>
        <div class="detail">
          <div :hidden="detail" class="empty">
            选择一件服装，查看配色与价格。
          </div>
          <div :hidden="!detail">
            <button id="back" @click="back()">‹ 返回列表</button>
            <svg
              aria-hidden="true"
              :style="'color:' + tones[color]"
              viewBox="0 0 100 100"
            >
              <use :href="item.shape" />
            </svg>
            <h2>{{ item.name }}</h2>
            <div class="row">
              <button
                v-for="(c, i) in colors"
                :key="i"
                :aria-pressed="color === i"
                @click="choose(i)"
              >
                {{ c }}
              </button>
            </div>
            <p role="status">
              {{ receipt || colors[color] + ' · ' + item.price }}
            </p>
            <button
              id="buy"
              class="primary"
              :disabled="item.id === 4"
              @click="purchase()"
            >
              模拟购买 · {{ item.price }}
            </button>
          </div>
        </div>
      </div>
    </section>
    <div class="dock" :data-left="pos.left" :style="'--y:' + pos.y + 'px'">
      <button
        id="handle"
        aria-label="快捷工具"
        :aria-expanded="pos.open"
        @pointerdown="g.down"
        @pointermove="g.move"
        @pointerup="g.up"
        @pointercancel="g.cancel"
        @lostpointercapture="g.cancel"
        @click="g.toggle"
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
      <div class="menu" :hidden="!pos.open">
        <button @click="go(false)">外观设置</button
        ><button @click="go(true)">服装店</button>
      </div>
    </div>
  </article>
</template>
