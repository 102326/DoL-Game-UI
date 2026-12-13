<script setup lang="ts">
import { shallowRef, onUnmounted } from 'vue'
import { matches, observe } from './native'
const visible = shallowRef(matches())
const stop = observe(() => {
  visible.value = matches()
})
onUnmounted(stop)
const vOriginal = {
  mounted(el: HTMLElement, { value }: { value: HTMLButtonElement }) {
    el.append(value)
  },
}
</script>
<template>
  <div
    v-for="row in visible"
    :key="row.id"
    class="slot"
    v-original="row.node"
    :data-row="row.id"
  ></div>
</template>
