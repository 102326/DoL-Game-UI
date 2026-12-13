// Offline UI workbench only. No experiment switches in the shipped UI or its preferences.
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
  const arranged=lines.join('\n');
  const heading=between(arranged,'<div class="dmt-workspace-intro"><p class="dmt-eyebrow">材质','</div>');
  const status=between(arranged,'<p role="status">{{dirty','</p>');
  return arranged.replace("label:'材质'","label:'外观'")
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
<style>${read('live.css')}</style>
</body></html>`;
mkdirSync(output,{recursive:true});
writeFileSync(join(output,'live.html'),page);
console.log('Wrote tests/artifacts/renewal44/live.html');
