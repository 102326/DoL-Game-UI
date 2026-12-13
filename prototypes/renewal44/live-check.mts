// Run with Node after live.mts. An optional local TTF is previewed only, never distributed.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const dir=resolve(import.meta.dirname,'../../tests/artifacts/renewal44');
declare const DoLGameUI:{destroy():void};
const browser=await chromium.launch(process.platform==='win32'?{channel:'chrome'}:{});
try {
 const phone={width:390,height:700};
 const page=await browser.newPage({viewport:phone,reducedMotion:'reduce'});
 page.setDefaultTimeout(5000);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 const dialog=page.locator('#dol-midnight-controls[open]');
 const launcher=page.locator('#overlayButtons #dol-midnight-sidebar-button');
 const choose=async(name:string)=>dialog.getByRole('button',{name,exact:true}).click();
 const slider=(name:string)=>dialog.getByRole('slider',{name,exact:true});
 const font=dialog.getByLabel('本机字体',{exact:true});
 const color=dialog.getByLabel('强调色',{exact:true});
 const portal=dialog.locator('.dmt-workspace-page');
 const shot=(name:string)=>page.screenshot({path:resolve(dir,name+'.png')});
 const layout=async(value:string)=>dialog.locator('[data-settings-layout="'+value+'"]').waitFor();
 async function checkTop(){
  assert.equal(await portal.evaluate(n=>n.scrollTop),0);
  for(const name of ['字体大小','按钮大小','正文行距']){
   assert.ok(await slider(name).evaluate(n=>{
    const r=n.getBoundingClientRect();
    return r.height>=44 && r.left>=0 && r.right<=innerWidth &&
     [r.top+1,r.bottom-1].every(y=>document.elementFromPoint(r.x+r.width/2,y)===n);
   }),name);
  }
  assert.ok(await portal.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
 }
 await page.goto(pathToFileURL(resolve(dir,'live.html')).href);
 assert.equal(await page.getByRole('button',{name:'界面设置',exact:true}).count(),1);
 await launcher.click();await layout('horizontal');await checkTop();await shot('livephone');
 for(const name of ['字体大小','按钮大小','正文行距']){
  for(let i=0;i<4;i++)await slider(name).press('ArrowRight');
  assert.equal(await slider(name).inputValue(),'120');
 }
 await checkTop();await shot('live120');
 await portal.evaluate(n=>n.scrollTop=n.scrollHeight);
 assert.ok(await portal.evaluate(n=>n.scrollTop)>0);
 await choose('材质');
 assert.equal(await portal.evaluate(n=>n.scrollTop),0);
 const initial=await color.inputValue();
 await color.fill('#33bbaa');
 await font.click();
 for(const letter of 'Georgia'){
  await font.pressSequentially(letter);
  assert.ok(await font.evaluate(node=>node===document.activeElement),'typing keeps focus on the original input');
 }
 assert.equal(await font.inputValue(),'Georgia');
 const ttf=process.env.REVIEW_TTF;
 const faceCount=()=>Array.from(document.fonts).filter(f=>f.family.includes('SoftWet TTF Preview')).length;
 if(ttf){
  await dialog.locator('input[type=file]').setInputFiles(ttf);
  await page.waitForFunction(faceCount);
 }
 await choose('阅读');await checkTop();
 const footer=dialog.locator('.dmt-settings-footer [role=status]');
 assert.match(await footer.innerText(),/颜色或字体尚未保存.*材质/);
 await slider('按钮大小').press('ArrowLeft');
 assert.match(await footer.innerText(),/尚未保存/,'immediate size change must not obscure the unsaved appearance');
 await choose('材质');
 assert.equal(await font.inputValue(),'Georgia');
 assert.equal(await color.inputValue(),'#33bbaa');
 await choose('关闭');await dialog.waitFor({state:'hidden'});
 await launcher.click();
 assert.equal(await font.inputValue(),'Georgia');
 assert.equal(await color.inputValue(),'#33bbaa');
 if(ttf)assert.equal(await page.evaluate(faceCount),1);
 await choose('放弃更改');
 assert.doesNotMatch(await footer.innerText(),/尚未保存/);
 assert.equal(await page.evaluate(faceCount),0);
 assert.equal(await font.inputValue(),'');
 assert.equal(await color.inputValue(),initial);
 await font.fill('Georgia');
 await page.reload();await launcher.click();await choose('材质');
 assert.equal(await font.inputValue(),'','a draft must not be persisted');
 await font.fill('Verdana');await choose('应用并保存');
 await choose('高级');await choose('左右');await layout('horizontal');
 await dialog.locator('[data-settings-layout-choice=vertical]').waitFor();
 await choose('关闭');await dialog.waitFor({state:'hidden'});
 assert.ok(await launcher.evaluate(n=>n===document.activeElement));
 await page.reload();await launcher.click();await layout('horizontal');
 assert.equal(await slider('字体大小').inputValue(),'120');
 assert.equal(await slider('按钮大小').inputValue(),'115');
 assert.equal(await slider('正文行距').inputValue(),'120');
 await page.setViewportSize({width:1366,height:820});
 await layout('vertical');
 const sample=dialog.locator('.dmt-reading-sample');
 assert.equal(await sample.evaluate(n=>getComputedStyle(n).position),'sticky');
 await shot('liveside');
 await portal.evaluate(n=>n.scrollTop=220);
 assert.ok(await portal.evaluate(n=>n.scrollTop)>0);
 assert.ok(await sample.evaluate(n=>{
  const r=n.getBoundingClientRect();
  return n.scrollWidth<=n.clientWidth+1 && n.contains(document.elementFromPoint(r.left+8,r.top+18));
 }));
 await choose('高级');await choose('上下');await layout('horizontal');
 await choose('阅读');await checkTop();
 await choose('高级');await choose('左右');await layout('vertical');
 await choose('材质');assert.equal(await font.inputValue(),'Verdana');
 await choose('阅读');await page.setViewportSize(phone);await layout('horizontal');
 await checkTop();
 await page.setViewportSize({width:700,height:390});
 await choose('材质');
 await font.fill('Georgia');await choose('放弃更改');
 assert.equal(await font.inputValue(),'Verdana');
 if(ttf){
  await dialog.locator('input[type=file]').setInputFiles(ttf);
  await page.waitForFunction(faceCount);
  await choose('阅读');
  assert.equal(await page.evaluate(faceCount),1);
  await page.evaluate(()=>DoLGameUI.destroy());
  assert.equal(await page.evaluate(faceCount),0);
  assert.equal(await page.locator('#dol-midnight-controls').count(),0);
 }
 assert.deepEqual(errors,[]);
 console.log('PASS settings workbench: viewport, 44px hit areas, tab scroll, draft, save, focus, reload, responsive layout. TTF preview:',ttf?'PASS':'not requested');
}finally{await browser.close()}
