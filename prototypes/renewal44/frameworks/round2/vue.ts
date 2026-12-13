import { createApp } from 'vue'
import Panel from '../App.vue'
import Rows from './Rows.vue'
import { boot } from './host'
boot(
  (el) => {
    const app = createApp(Panel)
    app.mount(el)
    return () => app.unmount()
  },
  (el) => {
    const app = createApp(Rows)
    app.mount(el)
    return () => app.unmount()
  },
)
