import { createHost } from '../../../../framework/host'
import { fallback, list, route } from './native'
import { run } from './run'
type Render = (target: HTMLElement) => () => void
export function boot(panel: Render, project: Render) {
  const host = createHost(window),
    owner = host.register('Trial')
  const parent = document.querySelector('main')!
  function start() {
    host.sceneReady()
    owner.mount({
      id: 'hybrid',
      parent,
      lifetime: 'passage',
      setup(ctx) {
        const shadow = ctx.element.attachShadow({ mode: 'open' })
        const target = document.createElement('div')
        shadow.append(
          document.querySelector('style')!.cloneNode(true),
          document.querySelector('svg')!.cloneNode(true),
          target,
        )
        ctx.onCleanup(() => route(false))
        ctx.onCleanup(panel(target))
        const root = document.createElement('div')
        list.replaceChildren(root)
        ctx.onCleanup(fallback)
        ctx.onCleanup(project(root))
      },
    })
  }
  Object.assign(window, { trial: () => run(start, host) })
  window.addEventListener('pagehide', () => host.dispose(), { once: true })
}
