<script setup lang="ts">
import type {Preferences} from './preferences';
const sizes=[{key:'fontScale',label:'字体',description:'调整正文与自有界面的字号，图片保持原大小。'},
             {key:'buttonScale',label:'按钮',description:'调整按钮文字与留白，保留触控区域。'}] as const;
defineProps<{preferences:Preferences}>();
const emit=defineEmits<{change:[key:typeof sizes[number]['key'],value:number]}>();
</script>
<template>
 <label v-for="item in sizes" :key="item.key" class="dgu-setting-row">
  <span><strong>{{item.label}} {{preferences[item.key]}}%</strong><small>{{item.description}}</small></span>
  <input type="range" min="50" max="150" step="5" :aria-label="item.label+'大小'" :value="preferences[item.key]"
   @input="emit('change',item.key,($event.target as HTMLInputElement).valueAsNumber)"/>
 </label>
</template>
