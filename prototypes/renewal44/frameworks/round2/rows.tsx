import { For, createSignal, onCleanup } from 'solid-js'
import { render } from 'solid-js/web'
import { matches, observe } from './native'
export function project(el: HTMLElement) {
  return render(() => {
    const [visible, setVisible] = createSignal(matches())
    onCleanup(observe(() => setVisible(matches())))
    return (
      <For each={visible()}>
        {(row) => (
          <div
            class="slot"
            data-row={row.id}
            ref={(n) => {
              n.append(row.node)
            }}
          />
        )}
      </For>
    )
  }, el)
}
