export const themes = ['潮汐', '琥珀', '丁香']
export const names = [
  '海岸短袖',
  '灯塔夹克',
  '条纹套头衫',
  '海风风衣',
  '帆布外套',
  '码头衬衣',
  '落日短袖',
  '云杉夹克',
  '细纹套头衫',
  '深蓝风衣',
  '薄雾外套',
  '亚麻衬衣',
]
export const colors = ['海蓝', '陶棕', '松绿', '暮紫']
export const tones = ['#80b4d3', '#d59168', '#87b39e', '#aa96ce']
export const stock = names.map((name, id) => ({
  name,
  id,
  price: id === 4 ? '缺货' : '£' + [18, 42, 24, 56, 38, 28][id % 6],
  shape: '#shirt' + (id % 3),
}))
export const filter = (s: string) =>
  stock.filter((x) => x.name.includes(s.trim()))
export const read = (e: Event) => (e.target as HTMLInputElement).value
export const initial = () => ({
  left: false,
  y: Math.round(innerHeight * 0.62),
  open: false,
})
type Position = ReturnType<typeof initial>
// Match MotionHub's 8px drag threshold, 28px inward stroke and midpoint docking.
export function gestures(get: () => Position, set: (value: Position) => void) {
  let drag:
      | { x: number; y: number; id: number; saved: Position; moved: boolean }
      | undefined,
    skip = false
  function down(e: PointerEvent) {
    if (e.button || !e.isPrimary || drag) return
    skip = false
    drag = {
      x: e.clientX,
      y: e.clientY,
      id: e.pointerId,
      saved: {
        ...get(),
        y: (e.currentTarget as HTMLElement).getBoundingClientRect().top,
      },
      moved: false,
    }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!drag.moved && Math.hypot(dx, dy) < 8) return
    drag.moved = true
    const left = (drag.saved.left ? 22 : innerWidth - 22) + dx < innerWidth / 2
    set({
      left,
      y: Math.max(8, Math.min(innerHeight - 92, drag.saved.y + dy)),
      open: false,
    })
  }
  function up(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return
    const { saved, moved, x, y } = drag
    drag = undefined
    skip = moved
    const inward = (e.clientX - x) * (saved.left ? 1 : -1)
    if (
      moved &&
      get().left === saved.left &&
      inward >= 28 &&
      inward > Math.abs(e.clientY - y)
    )
      set({ ...saved, open: true })
  }
  function cancel(e?: PointerEvent) {
    if (!drag || (e && e.pointerId !== drag.id)) return
    set(drag.saved)
    drag = undefined
    skip = true
  }
  function toggle(e: MouseEvent) {
    if (skip && e.detail) {
      skip = false
      return
    }
    set({ ...get(), open: !get().open })
  }
  const escape = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && get().open) {
      set({ ...get(), open: false })
      document.getElementById('handle')?.focus()
    }
  }
  const resize = () => {
    cancel()
  }
  window.addEventListener('resize', resize)
  window.addEventListener('keydown', escape)
  return {
    down,
    move,
    up,
    cancel,
    toggle,
    dispose() {
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', escape)
    },
  }
}
export function focus(selector: string) {
  document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true })
}
