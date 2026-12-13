import { createHost } from '../../../framework/host'
export function boot(render: (target: HTMLElement) => () => void) {
  const host = createHost(window)
  const user = host.register('Trial')
  const parent = document.querySelector('main')!
  const attach = () =>
    user.mount({
      id: 'panel',
      parent,
      lifetime: 'passage',
      setup(ctx) {
        ctx.onCleanup(render(ctx.element))
      },
    })
  let panel = attach()
  const trial = {
    destroy() {
      host.invalidateScene()
    },
    mount() {
      host.sceneReady()
      panel = attach()
    },
    inspect: host.getDiagnostics,
  }
  Object.assign(window, { trial })
  window.addEventListener('pagehide', (e) => {
    if (!e.persisted) host.dispose()
  })
}
