import { mount, unmount } from 'svelte'
import Component from './App.svelte'
import { boot } from './host'
boot((target) => {
  const app = mount(Component, { target })
  return () => {
    void unmount(app)
  }
})
