<script setup lang="ts">
import type {FloatingPreferences} from '../../src/floating/preferences';

type Mode = NonNullable<FloatingPreferences['hubLayout']> | FloatingPreferences['mode'];
defineProps<{value:Mode}>();
defineEmits<{select:[mode:Mode]}>();
const modes=[
 {id:'list',label:'列表',hint:'工具名称逐行排列。',path:'M14 9h25 M14 17h25 M14 25h25'},
 {id:'drawer',label:'弧线抽屉',hint:'从球的上方或下方展开，逐级弯向屏幕内侧。',path:'M32 28h9 M29 21h9 M23 14h9 M13 8h9'},
 {id:'fan',label:'扇形',hint:'工具围绕入口排成一圈弧线。',path:'M28 6h3 M19 11h3 M16 19h3 M21 26h3 M30 29h3'},
 {id:'grid',label:'网格',hint:'工具分列排列，方便对照查找。',path:'M14 9h8 M31 9h8 M14 17h8 M31 17h8 M14 25h8 M31 25h8'}
] as const;
</script>

<template>
 <fieldset class="lab-picker">
  <legend>展开方式</legend>
  <div>
   <label v-for="mode in modes" :key="mode.id">
    <input type="radio" name="lab-tool-layout" :value="mode.id" :checked="value===mode.id" @change="$emit('select',mode.id)">
    <svg aria-hidden="true" viewBox="0 0 54 36" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round">
     <path :d="mode.path"/>
    </svg>
    <span>{{mode.label}}</span>
   </label>
  </div>
  <p>{{modes.find(m=>m.id===value)?.hint}}</p>
 </fieldset>
</template>

<style scoped>
.lab-picker{margin:0;padding:0;min-width:0;border:0}
.lab-picker legend{margin-bottom:10px;font-weight:600}
.lab-picker>div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.lab-picker label{position:relative;display:grid;place-items:center;gap:6px;padding:10px 0;border:1px solid #ffffff1f;border-radius:12px;background:#0d121932;cursor:pointer}
.lab-picker svg{width:54px;height:36px;color:#becbd6}
.lab-picker input[type=radio]{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.lab-picker label:hover{background:#cdeaff0e}
.lab-picker label:has(:checked){color:#d6f1ff;background:#9fdfff18;border-color:#98d6f577}
.lab-picker label:has(:checked) svg{color:#b2e1f5}
.lab-picker label:has(:checked)::after{content:"";position:absolute;top:10px;right:10px;width:7px;height:7px;border-radius:50%;background:#b2e1f5;pointer-events:none}
.lab-picker label:has(:focus-visible){outline:2px solid #c4efff;outline-offset:2px}
.lab-picker p{margin:10px 0 0}
@media(max-height:620px){
 .lab-picker label{display:flex;justify-content:center;min-height:54px;padding:0;gap:4px}
 .lab-picker svg{width:32px}
 .lab-picker label:has(:checked)::after{top:5px;right:5px;width:5px;height:5px}
 .lab-picker span{font-size:.88em}
}
</style>
