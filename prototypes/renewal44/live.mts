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
  return lines.join('\n');
}

async function bundle(entry:string){
  const result=await build({root,configFile:false,logLevel:'error',
    plugins:[{name:'review-reading-order',enforce:'pre',transform(code,id){
      if(normalizePath(id)===panel)return arrange(code);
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
