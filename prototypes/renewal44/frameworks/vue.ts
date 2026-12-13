import { createApp } from 'vue'
import Component from './App.vue'
import { boot } from './host'
boot((target) => {
  const app = createApp(Component)
  app.mount(target)
  return () => app.unmount()
})
