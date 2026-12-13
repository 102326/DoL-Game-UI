import { stock, tones } from '../shared'
// A separate, native-shaped fixture, created before Host and before either UI mounts.
// The shop owns controls, event listeners, filtering rules, selection and orders.
export const shop = document.createElement('section')
shop.id = 'shop-native'
shop.dataset.theme = '0'
shop.hidden = true
shop.innerHTML = `<h1>海岸服装店</h1><input id="textbox--shopnamefiltertextbox" aria-label="搜索服装" type="search" placeholder="搜索服装">
<div class="store" data-detail="false"><div class="list" id="shop-list-pages"></div>
<div class="detail clothing-details"><div class="empty">选择服装</div><div hidden id="chosen">
<button id="back">‹ 返回列表</button><h2></h2><button id="buy" class="primary">模拟购买</button><p role="status"></p></div></div></div>`
document.body.append(shop)
export const input = shop.querySelector('input')!
export const list = shop.querySelector<HTMLDivElement>('.list')!
export const back = shop.querySelector<HTMLButtonElement>('#back')!
export const buy = shop.querySelector<HTMLButtonElement>('#buy')!
const store = shop.querySelector<HTMLElement>('.store')!
const chosen = shop.querySelector<HTMLElement>('#chosen')!
let composing = false,
  selected = -1,
  orders = 0,
  query = ''
const controls = Array.from({ length: 396 }, (_, id) => {
  const x = stock[id % 12],
    name = x.name + ' ' + String(id + 1).padStart(3, '0')
  const node = document.createElement('button')
  node.className = 'piece clothing-item'
  node.dataset.id = String(id)
  node.innerHTML = `<svg aria-hidden="true" viewBox="0 0 100 100" style="color:${tones[id % 4]}"><use href="${x.shape}"/></svg><span>${name}</span><small>${x.price}</small>`
  node.addEventListener('click', () => {
    selected = id
    chosen.hidden = false
    store.dataset.detail = 'true'
    shop.querySelector<HTMLElement>('.empty')!.hidden = true
    chosen.querySelector('h2')!.textContent = name
    chosen.querySelector('p')!.textContent = ''
    buy.disabled = id % 12 === 4
    back.focus({ preventScroll: true })
  })
  return { node, id, name }
})
export const rows = controls
buy.addEventListener('click', () => {
  if (selected < 0 || buy.disabled) return
  chosen.querySelector('p')!.textContent = '已模拟购买 · ' + rows[selected].name
  orders++
})
back.addEventListener('click', () => {
  chosen.hidden = true
  store.dataset.detail = 'false'
  shop.querySelector<HTMLElement>('.empty')!.hidden = false
  const source = rows[selected]?.node
  ;(source?.isConnected ? source : input).focus({ preventScroll: true })
  selected = -1
})
export const status = () => ({ orders, selected, query })
export const matches = () => rows.filter((x) => x.name.includes(query))
export function fallback() {
  list.replaceChildren(...matches().map((x) => x.node))
}
fallback()
function commit() {
  const text = input.value.trim()
  if (text === query) return
  query = text
  // A registered presenter may take over only the list. Missing UI retains native fallback.
  if (list.dispatchEvent(new Event('project', { cancelable: true }))) fallback()
}
input.addEventListener('compositionstart', () => {
  composing = true
})
input.addEventListener('compositionend', () => {
  composing = false
  commit()
})
input.addEventListener('input', (e) => {
  if (!composing && !(e as InputEvent).isComposing) commit()
})
export function observe(refresh: () => void) {
  function update(e: Event) {
    e.preventDefault()
    refresh()
  }
  list.addEventListener('project', update)
  return () => list.removeEventListener('project', update)
}
export function route(active: boolean) {
  shop.hidden = !active
}
