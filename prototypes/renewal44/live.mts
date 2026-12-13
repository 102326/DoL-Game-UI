// Offline UI workbench only. No experiment switches in the shipped UI or its preferences.
import './preview.mts';
import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {build,normalizePath} from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';

const dir=import.meta.dirname, root=resolve(dir,'../..');
const output=join(root,'tests/artifacts/renewal44');
const read=(file:string)=>readFileSync(join(dir,file),'utf8');
const panel=normalizePath(join(root,'src/theme/SettingsPanel.vue'));
const appearance=normalizePath(join(root,'src/theme/AppearanceControls.vue'));
const floating=normalizePath(join(root,'src/floating/Settings.vue'));
const hub=normalizePath(join(root,'framework/official-ui/hub.ts'));
const edgeImport="import {edgeReview,selectEdge} from '/prototypes/renewal44/edge.ts';\n";
function hubReview(source:string){
  assert.ok(source.includes('const selected=toolLayout??p.mode;')&&source.includes('props:{host,toolLayout,'));
  return edgeImport+source
   .replace('const selected=toolLayout??p.mode;', "const selected=edgeReview.enabled?'edge':toolLayout??p.mode;")
   .replace('props:{host,toolLayout,','props:{host,edge:edgeReview.enabled?edgeReview:undefined,toolLayout:edgeReview.enabled?undefined:toolLayout,')
   .replace("const visual=isolate('Hub visual'", "if(edgeReview.enabled)return ()=>{};const visual=isolate('Hub visual'");
}

// Fail the preview build if an upstream control moves. Keep the actual bindings and draft owner.
function between(source:string,start:string,end:string){
  const from=source.indexOf(start), to=source.indexOf(end,from+start.length);
  assert.ok(from>=0&&from===source.lastIndexOf(start)&&to>from,start);
  return source.slice(from,to);
}
const original=readFileSync(appearance,'utf8').replaceAll('\r','');
const actions=between(original,'<div class="dmt-workspace-actions sw-appearance-actions">','\n  </div>');
const reset=between(actions,'<GameButton :disabled="saving" @click="applyDraft(true)">','</GameButton>')+'</GameButton>';

function appearanceReview(){
  const preview=between(original,'<div class="sw-appearance-sample"','\n  </div>')+'\n  </div>';
  const correction=between(preview,'<small v-if="sample.adjusted"','</small>')+'</small>';
  return original.replace(preview,'').replace(actions+'\n  </div>',`
   <details class="lab-reset">
    <summary>恢复默认外观</summary>
    <p>确认后会重置颜色、清除导入字体和字体名称，并放弃外观草稿。字号、间距和玻璃设置会保留。</p>
    ${reset.replace('恢复默认外观','确认恢复')}
   </details>`)
   .replace('<div class="sw-appearance-fields">',preview
    .replace(correction,'')
    .replace('<strong>外观预览</strong>',`<svg aria-hidden="true" viewBox="0 0 480 225"><use href="#coast"/></svg>`)
    .replace('阅读与操作 · Soft &amp; Wet','灯塔下的傍晚')
    .replace('中文、Latin 123 与次要文字','海岸手记 · Coast 18:45')
    .replace('部分颜色已校正，以保持表面和文字对比。','已校正对比度')+'\n  <div class="sw-appearance-fields">')
   .replace('<h3>颜色与字体</h3>',`<div class="lab-colors"><h3>配色</h3>${correction.replace('部分颜色已校正，以保持表面和文字对比。','已校正对比度')}</div>`)
   .replace('<GameButton v-if="presets[preset.id]"',`<GameButton v-if="presets[preset.id]"
     :aria-pressed="colorRoles.every(role=>(draft.colors[role]??colorDefaults[role])===presets[preset.id][role])"`)
   .replace('选好文件后先看右侧或下方预览，应用后字体保存在当前浏览器。缺少的字形沿用本机字体。','应用后，字体只保存在当前浏览器。')
   .replace('填写已安装的字体名称。缺少字体或字形时会使用系统字体。','填写本机已安装的字体，缺字时沿用系统字体。');
}

// Keep the real floating preference reader, change event and layout writer.
function toolReview(source:string){
  const start=source.indexOf('<template>');
  assert.ok(start>0&&source.includes('function selectLayout('));
  const toggle=between(source,'<label class="dgu-setting-row"><span>启用悬浮球','</label>')+'</label>';
  return source.slice(0,start).replace('<script setup lang="ts">',`<script setup lang="ts">
${edgeImport}
import ToolPicker from '/prototypes/renewal44/ToolPicker.vue';
defineProps<{master:boolean}>();
const toggleRow=ref<HTMLElement>();
function resetEntry(){
 if(edgeReview.enabled)document.dispatchEvent(new Event('dol-floating-reset'));
 else api()?.resetPosition();
}`)+`
<template>
 <div class="lab-tools">
  <div ref="toggleRow" class="lab-tools-head">
   ${toggle.replaceAll('启用悬浮球','启用快捷入口')}
   <div v-if="master && p.hidden" class="lab-hidden">
    <p>快捷入口已暂时隐藏。</p>
    <GameButton @click="api()?.show();$nextTick(()=>toggleRow?.querySelector('input')?.focus())">{{p.enabled?'找回入口':'启用并找回入口'}}</GameButton>
   </div>
   <p v-else>{{edgeReview.enabled?'点按开合，上下拖动，拖过中线换边。':'点按展开，拖动移位，靠边停靠。'}}</p>
   <label class="dgu-setting-row"><span>使用贴边工具柄</span><input type="checkbox" :checked="edgeReview.enabled" @change="selectEdge('enabled',$event)"/></label>
   <label v-if="edgeReview.enabled" class="dgu-setting-row"><span>允许内滑展开</span><input type="checkbox" :checked="edgeReview.swipe" @change="selectEdge('swipe',$event)"/></label>
  </div>
  <ToolPicker v-if="!edgeReview.enabled" :value="p.hubLayout ?? p.mode" @select="selectLayout"/>
  <div class="lab-location">
   <h3>显示与位置</h3>
   <p role="status">{{!master?'当前使用原版界面。请先到「页面与恢复」重新启用新版界面。':!p.enabled||p.hidden?'位置和展开方式已保留。':'两种入口分别记住位置。隐藏后可在这里找回。'}}</p>
   <GameButton :disabled="!master || p.hidden || !p.enabled" @click="resetEntry">恢复默认位置</GameButton>
  </div>
 </div>
</template>`;
}

function taskPages(source:string){
  const old=between(source,`<section v-else-if="category==='entry'"`,'</Transition>');
  const rows=old.split('\n');
  function row(marker:string){
    const matches=rows.filter(line=>line.includes(marker));
    assert.equal(matches.length,1,marker);
    return matches[0]!.trim();
  }
  const switches=rows.filter(line=>line.includes('<SettingsToggle ')&&
   (line.includes('onPanel(')||/on(Social|Characteristics|Combat)"/.test(line)||line.includes("'combatFocused'")));
  const experiments=between(old,'<details class="dmt-setting-card dmt-control-sheet dmt-experiments"','</details>');
  const recovery=between(old,'<div class="dmt-recovery ','</div>')+'</div>';
  const debug=row('class="dmt-setting-card dmt-debug"');
  const result=`<section v-else-if="category==='entry'" class="lab-tools-page" aria-label="快捷工具">
    <FloatingSettings/>
   </section>
   <section v-else class="lab-pages" aria-label="页面与恢复">
    <div>
     <h3>常用页面</h3>
     ${row('@change="onShop"')}
     ${row('for="dmt-wardrobe"')}
     ${row("'wardrobePaged'")}
     ${row('@change="onSaves"')}
     ${row("'savesV2'")}
     <details><summary>角色、战斗与其他页面</summary>${switches.join('\n')}</details>
    </div>
    <div>
     <h3>布局</h3>
     ${row('class="dmt-layout-choice"')}
     ${row("'layout'")}
     <h3>恢复与排查</h3>
     <details><summary>切回原版或重新启用</summary>
      <p>切回原版后保留页面选择和显示偏好。</p>
      ${recovery}
     </details>
     <details><summary>实验选项</summary>${experiments.split('</summary>')[1]}</details>
     <details><summary>问题诊断</summary>${debug.split('</summary>')[1]}
    </div>
   </section>
   `;
  // Match every original control, including conditional ones. Never silently drop a new binding.
  const controls=(s:string)=>s.match(/<(?:SettingsToggle|GameButton|FloatingSettings|select)\b[^>]*>/g)?.sort();
  assert.deepEqual(controls(result),controls(old));
  return source.replace(old,result)
   .replace('<FloatingSettings/>','<FloatingSettings :master="state.preferences.enabled"/>')
   .replace("'pages'|'advanced'","'pages'")
   .replace("{id:'entry',label:'入口'},{id:'pages',label:'页面'},{id:'advanced',label:'高级'}",
     "{id:'entry',label:'快捷工具'},{id:'pages',label:'页面与恢复'}");
}

// Reorder the real Vue controls before compilation. No runtime reparenting or CSS tab-order tricks.
function arrange(source:string){
  const lines=source.split(/\r?\n/);
  function moveBefore(selector:string,target:string){
    const indices=lines.flatMap((line,i)=>line.includes(selector)?[i]:[]);
    assert.equal(indices.length,1,selector);
    const [row]=lines.splice(indices[0]!,1);
    const destination=lines.findIndex(line=>line.includes(target));
    assert.ok(destination>=0,target);
    lines.splice(destination,0,row!);
  }
  moveBefore('class="dmt-layout-choice"', 'dmt-control-sheet dmt-experiments');
  const first=lines.findIndex(line=>line.includes('dmt-reading-controls'));
  const size=lines.findIndex(line=>line.includes('<SizeControls'));
  assert.ok(first>0&&size>first&&size<lines.findIndex(line=>line.includes('<ReadingSample')));
  const [slider]=lines.splice(size,1);
  lines.splice(first+1,0,slider!);
  moveBefore('<AppearanceControls','<div class="dmt-workspace-intro"><p class="dmt-eyebrow">材质');
  const arranged=taskPages(lines.join('\n'));
  const sizeReset=between(arranged,'<div class="dmt-workspace-actions"><GameButton @click="onPreference(\'fontScale\'', '</div>')+'</div>';
  const resetButton=between(sizeReset,'<GameButton','</GameButton>')+'</GameButton>';
  const readingIntro=between(arranged,'<div class="dmt-workspace-intro"><p class="dmt-eyebrow">阅读','</div>')+'</div>';
  const heading=between(arranged,'<div class="dmt-workspace-intro"><p class="dmt-eyebrow">材质','</div>');
  const status=between(arranged,'<p role="status">{{dirty','</p>');
  return arranged.replace("label:'材质'","label:'外观'")
   .replace(sizeReset,'')
   .replace(readingIntro,`<div class="dmt-workspace-intro lab-reading-title">
    <h3 id="dmt-reading-heading">阅读大小</h3>
    ${resetButton.replace('恢复 100%','字号与按钮恢复 100%')}
   </div>`)
   .replace('const {dirty}=editor;', `const {dirty,saving,loading,fontValid,applyDraft,cancelDraft}=editor;
    watch(()=>dirty.value||loading.value,active=>{
     const heading=workspace.value?.querySelector<HTMLElement>('#dmt-material-heading');
     if(!active && heading?.closest('dialog')?.querySelector('.sw-appearance-actions :focus'))heading.focus();
    });`)
   .replace('resize.observe(workspace.value)',`resize.observe(workspace.value);
    const page=workspace.value.querySelector('.dmt-workspace-page');
    if(page)resize.observe(page)`)
   .replace('workspaceWidth.value=width;shortWindow.value=short;',`workspaceWidth.value=width;shortWindow.value=short;
    workspace.value?.querySelector<HTMLElement>('.sw-appearance-font input:focus')?.scrollIntoView({block:'nearest'});`)
   .replace('<AppearanceControls',`<div class="lab-heading"><h3 id="dmt-material-heading" tabindex="-1">颜色与字体</h3>
     <GameButton @click="workspace?.querySelector('h3.lab-glass')?.focus()">玻璃与动效 ↓</GameButton></div>
    <AppearanceControls`)
   .replace(heading,'<div class="lab-heading"><h3 class="lab-glass" tabindex="-1">玻璃与动效</h3><small>调整后自动保存</small>')
   .replace(status+'</p>',`<p role="status">{{dirty ? (category==='material' ? '预览中，尚未保存' : '颜色或字体尚未保存，可回「外观」继续。') :
     category==='material' && state.message==='设置自动保存，立即生效。' ? '配色和字体需应用后保存' : layoutMessage||state.message}}</p>
    ${actions.replace(reset,'').replace('<div ',`<div v-if="category==='material' && (dirty || loading)" `)}
    </div>`);
}

async function bundle(entry:string){
  const result=await build({root,configFile:false,logLevel:'error',
    plugins:[{name:'review-reading-order',enforce:'pre',transform(code,id){
      if(normalizePath(id)===panel)return arrange(code);
      if(normalizePath(id)===appearance)return appearanceReview();
      if(normalizePath(id)===floating)return toolReview(code);
      if(normalizePath(id)===hub)return hubReview(code);
    }},vue(),tailwindcss()],
    define:{__STONE_FREE_CONSUMER__:true,__OFFICIAL_PRISM_ONLY__:true,
      'process.env.NODE_ENV':'"production"',__VUE_OPTIONS_API__:false,
      __VUE_PROD_DEVTOOLS__:false,__VUE_PROD_HYDRATION_MISMATCH_DETAILS__:false},
    build:{write:false,target:'es2022',lib:{entry:join(root,'framework',entry),name:'Review',formats:['iife']}}});
  const bundle=Array.isArray(result)?result[0]:result;
  assert.ok(bundle&&'output' in bundle);
  return bundle.output.map(file=>{
    if(file.type==='chunk')return '<script>'+file.code.replace(/<\/script/gi,'<\\/script')+'</script>';
    assert.ok(file.fileName.endsWith('.css'));
    return '<style>'+file.source+'</style>';
  }).join('\n');
}
const host=await bundle('boot.ts'),ui=await bundle('official-ui/main.ts');
const landscape=read('index.html').match(/<svg width="0"[\s\S]*?<\/svg>/)?.[0];
assert.ok(landscape);
const page=`<!doctype html><html lang="zh-CN" data-stone-free data-reading-lab>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Soft &amp; Wet · 设置工作台</title>
<body>${landscape}
<main id="story"><div id="passages"><article class="passage" data-passage="Coast" id="coast-reading">
<svg viewBox="0 0 480 225" aria-hidden="true"><use href="#coast"/></svg>
<p class="book">海岸手记　 /　18:45</p><h1>灯塔下的傍晚</h1>
<p>最后一班船还没有来。风从海上吹过来，远处的灯塔亮了，光掠过礁石，又转向薄雾里的海面。</p>
<p>岸边传来一阵脚步声。<span class="orange" style="color:#efb971">潮水正在上涨。</span></p>
<div id="overlayButtons"></div>
</article></div></main>
${host}<script>window.DoLUiHost.sceneReady()</script>${ui}
<style>${read('live.css')}${read('controls.css')}</style>
</body></html>`;
mkdirSync(output,{recursive:true});
writeFileSync(join(output,'live.html'),page);
const shop=buildSync({entryPoints:[join(dir,'shop.ts')],bundle:true,format:'iife',write:false,target:'es2022'}).outputFiles[0]!.text;
const scene=between(page,'<main id="story">','</main>')+'</main>';
writeFileSync(join(output,'shop.html'),page.replace(scene,()=>`
<main id="story"><div id="passages"><article class="passage" data-passage="Clothing Shop" id="review-shop">
 <header><strong>海岸衣铺</strong><small>模拟选购</small><div id="overlayButtons"></div></header>
 <div id="clothingShop-div"><div id="clothes-list">
  <div class="optionsBar"><div class="searchGroup"><label class="searchBar"><input type="text" id="textbox--shopnamefiltertextbox" aria-label="搜索服装" placeholder="搜索服装，例如夹克"></label></div><span role="status" id="shop-message"></span></div>
  <div id="shop-list-pages"></div>
  <div class="clothing-details"><section class="review-description"></section><div class="buy-buttons"></div></div>
 </div></div>
</article></div></main>
<script>${shop}</script>`));
writeFileSync(join(output,'sizes.html'),read('sizes.html'));
console.log('Wrote tests/artifacts/renewal44/{live,shop,sizes}.html');
