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
 const preview=dialog.locator('.sw-appearance-sample');
 const discard=dialog.getByRole('button',{name:'放弃更改',exact:true});
 const save=dialog.getByRole('button',{name:'应用并保存',exact:true});
 async function visibleHit(control:typeof font,focused=false){
  await page.waitForFunction(([node,focus])=>{
   if(!(node instanceof HTMLElement)||focus&&node!==document.activeElement)return false;
   const b=node.getBoundingClientRect();
   return b.height>=44 && b.width>=44 && b.left>=0 && b.right<=innerWidth &&
    [b.top+3,b.bottom-3].every(y=>node.contains(document.elementFromPoint(b.left+b.width/2,y)));
  },[await control.elementHandle(),focused] as const);
 }
 const previewVisible=()=>preview.evaluate(n=>{
  const b=n.getBoundingClientRect();
  return n.scrollWidth<=n.clientWidth+1&&[b.top+6,b.bottom-6].every(y=>n.contains(document.elementFromPoint(b.left+b.width/2,y)));
 });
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
 const sizeReset=dialog.getByRole('button',{name:'字号与按钮恢复 100%'});
 await visibleHit(sizeReset);await sizeReset.click();
 assert.equal(await slider('正文行距').inputValue(),'120');
 for(const name of ['字体大小','按钮大小']){
  assert.equal(await slider(name).inputValue(),'100');
  for(let i=0;i<4;i++)await slider(name).press('ArrowRight');
 }
 await portal.evaluate(n=>n.scrollTop=n.scrollHeight);
 assert.ok(await portal.evaluate(n=>n.scrollTop)>0);
 await choose('外观');
 assert.equal(await portal.evaluate(n=>n.scrollTop),0);
 const initial=await color.inputValue();
 const sampleAccent=()=>preview.evaluate(n=>getComputedStyle(n).getPropertyValue('--sample-accent'));
 const originalAccent=await sampleAccent();
 await choose('青灰');
 assert.notEqual(await sampleAccent(),originalAccent);
 assert.equal(await dialog.getByRole('button',{name:'青灰',pressed:true}).count(),1);
 await visibleHit(save);await visibleHit(discard);await shot('appearance-phone');
 assert.ok(await portal.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
 await color.fill('#33bbaa');
 assert.equal(await dialog.locator('[aria-label="颜色预设"] [aria-pressed=true]').count(),0);
 await font.click();
 await visibleHit(font,true);
 await page.setViewportSize({width:390,height:444});
 await visibleHit(font,true);await visibleHit(discard);await visibleHit(save);
 assert.notEqual(await preview.evaluate(n=>getComputedStyle(n).position),'sticky');
 await shot('appearance-short');
 await page.setViewportSize(phone);
 await visibleHit(font,true);
 await portal.evaluate(n=>n.scrollTop=220);
 assert.ok(await previewVisible(),'pinned mobile sample remains visible');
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
 assert.match(await footer.innerText(),/颜色或字体尚未保存.*外观/);
 await slider('按钮大小').press('ArrowLeft');
 assert.match(await footer.innerText(),/尚未保存/,'immediate size change must not obscure the unsaved appearance');
 await choose('外观');
 assert.equal(await font.inputValue(),'Georgia');
 assert.equal(await color.inputValue(),'#33bbaa');
 await choose('关闭');await dialog.waitFor({state:'hidden'});
 await launcher.click();
 assert.equal(await font.inputValue(),'Georgia');
 assert.equal(await color.inputValue(),'#33bbaa');
 if(ttf)assert.equal(await page.evaluate(faceCount),1);
 await choose('放弃更改');
 assert.equal(await page.evaluate(()=>document.activeElement?.id),'dmt-material-heading');
 assert.doesNotMatch(await footer.innerText(),/尚未保存/);
 assert.equal(await page.evaluate(faceCount),0);
 assert.equal(await font.inputValue(),'');
 assert.equal(await color.inputValue(),initial);
 await font.fill('Georgia');
 await page.reload();await launcher.click();await choose('外观');
 assert.equal(await font.inputValue(),'','a draft must not be persisted');
 await font.fill('Verdana');await color.fill('#33bbaa');await choose('应用并保存');
 assert.match(await footer.innerText(),/已保存/);
 await choose('页面与恢复');await choose('左右');await layout('horizontal');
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
 await choose('页面与恢复');await choose('上下');await layout('horizontal');
 await choose('阅读');await checkTop();
 await choose('页面与恢复');await choose('左右');await layout('vertical');
 await choose('外观');assert.equal(await font.inputValue(),'Verdana');
 assert.equal(await color.inputValue(),'#33bbaa');
 await choose('青灰');
 await visibleHit(discard);await visibleHit(save);
 assert.ok(await preview.evaluate(n=>getComputedStyle(n).position==='sticky'&&
  n.getBoundingClientRect().left>=document.querySelector('.sw-appearance-fields')!.getBoundingClientRect().right));
 await shot('appearance-wide');
 await portal.evaluate(n=>n.scrollTop=165);
 assert.ok(await previewVisible(),'desktop sample remains visible while editing');
 await choose('放弃更改');
 await choose('玻璃与动效 ↓');
 assert.ok(await dialog.locator('.lab-glass').evaluate(n=>document.activeElement===n&&n.getBoundingClientRect().bottom<innerHeight));
 await choose('阅读');await page.setViewportSize(phone);await layout('horizontal');
 await checkTop();
 await page.setViewportSize({width:700,height:390});
 await choose('外观');
 await font.fill('Georgia');await choose('放弃更改');
 assert.equal(await font.inputValue(),'Verdana');
 await page.setViewportSize({width:320,height:568});
 await font.fill('Georgia');
 await visibleHit(save);await visibleHit(discard);
 assert.ok(await portal.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
 await choose('放弃更改');
 const reset=dialog.locator('.lab-reset summary');
 await reset.click();
 assert.equal(await font.inputValue(),'Verdana','opening the confirmation does not reset settings');
 await choose('确认恢复');
 await page.waitForFunction(()=>document.querySelector<HTMLInputElement>('.sw-appearance-font input')?.value==='');
 await page.reload();await launcher.click();await layout('horizontal');
 assert.equal(await slider('字体大小').inputValue(),'120');
 assert.equal(await slider('按钮大小').inputValue(),'115');
 await choose('外观');
 assert.equal(await font.inputValue(),'');
 assert.equal(await color.inputValue(),initial);
 const hub=page.locator('.sf-motion-hub[data-official]');
 const modes=dialog.getByRole('radio');
 const mode=(name:string)=>dialog.getByRole('radio',{name,exact:true});
 const nav=dialog.getByRole('navigation',{name:'设置分类'});
 assert.deepEqual(await nav.getByRole('button').allTextContents(),['阅读','外观','快捷工具','页面与恢复']);
 for(const item of await nav.getByRole('button').all())await visibleHit(item);
 await choose('快捷工具');
 assert.equal(await modes.count(),4);
 for(const option of await modes.all())await visibleHit(option);
 assert.ok(await portal.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
 await mode('列表').check();
 await hub.locator('.sf-motion-ball').waitFor({state:'attached'});
 assert.equal(await hub.getAttribute('data-tool-layout'),'list');
 await mode('列表').press('ArrowRight');
 assert.ok(await mode('弧线抽屉').isChecked());
 assert.equal(await hub.getAttribute('data-tool-layout'),'drawer');
 await shot('tools-compact');
 await page.setViewportSize(phone);
 await visibleHit(mode('网格'));await visibleHit(dialog.getByRole('button',{name:'恢复默认位置'}));await shot('tools-phone');
 await page.reload();await launcher.click();await choose('快捷工具');
 assert.ok(await mode('弧线抽屉').isChecked());
 for(const name of ['网格','扇形','列表']){
  await mode(name).check();assert.ok(await mode(name).isChecked());
  assert.equal(await hub.count(),1);
  assert.equal(await hub.getAttribute('data-tool-layout'),name==='列表'?'list':null);
 }
 await choose('关闭');await dialog.waitFor({state:'hidden'});
 await hub.locator('.sf-motion-ball').click();
 await hub.getByRole('button',{name:'隐藏工具'}).click();
 await hub.waitFor({state:'detached'});
 await launcher.click();await choose('快捷工具');
 await visibleHit(dialog.getByRole('button',{name:'找回入口'}));
 await choose('找回入口');
 assert.ok(await dialog.getByRole('checkbox',{name:'启用快捷入口'}).evaluate(n=>n===document.activeElement));
 assert.equal(await hub.count(),1);assert.ok(await mode('列表').isChecked());
 await choose('页面与恢复');
 const recovery=dialog.getByText('切回原版或重新启用',{exact:true});
 await recovery.click();await choose('回退原版界面');await hub.waitFor({state:'detached'});
 await choose('快捷工具');
 assert.match(await dialog.locator('.lab-location').innerText(),/当前使用原版界面/);
 assert.ok(await dialog.getByRole('button',{name:'恢复默认位置'}).isDisabled());
 await choose('页面与恢复');await recovery.click();await choose('启用新版界面');
 assert.equal(await hub.count(),1);assert.equal(await hub.getAttribute('data-tool-layout'),'list');
 await page.setViewportSize({width:1366,height:820});await layout('vertical');
 await choose('上下');await layout('horizontal');
 assert.ok(await nav.evaluate(n=>{
  const box=n.getBoundingClientRect(),buttons=n.querySelectorAll('button');
  return box.right-buttons[3]!.getBoundingClientRect().right < box.width*.05;
 }),'four categories fill the wide header');
 await choose('左右');await layout('vertical');
 await choose('阅读');await choose('页面与恢复');
 await shot('pages-wide');
 const other=dialog.getByText('角色、战斗与其他页面',{exact:true});
 await other.click();
 const journal=dialog.getByRole('checkbox',{name:'启用新版日志与笔记'});
 const before=await journal.isChecked();await journal.click();assert.equal(await journal.isChecked(),!before);
 await choose('快捷工具');await choose('页面与恢复');await other.click();
 assert.equal(await journal.isChecked(),!before);await journal.click();
 await choose('外观');
 if(ttf){
  await dialog.locator('input[type=file]').setInputFiles(ttf);
  await page.waitForFunction(faceCount);
  await choose('阅读');
  assert.equal(await page.evaluate(faceCount),1);
  await page.evaluate(()=>DoLGameUI.destroy());
  assert.equal(await page.evaluate(faceCount),0);
  assert.equal(await page.locator('#dol-midnight-controls').count(),0);
 }
 // Resize the same open dialog in the owner's offline comparison page.
 await page.setViewportSize({width:1280,height:900});
 await page.goto(pathToFileURL(resolve(dir,'sizes.html')).href);
 const embed=page.frameLocator('iframe[title="界面设置试用"]');
 await embed.getByRole('button',{name:'界面设置',exact:true}).click();
 await embed.getByRole('button',{name:'快捷工具',exact:true}).click();
 await embed.getByRole('checkbox',{name:'使用贴边工具柄'}).uncheck();
 await embed.getByRole('radio',{name:'弧线抽屉'}).check();
 const originalDialog=await embed.locator('#dol-midnight-controls[open]').elementHandle();
 for(const [name,width,height] of [['小屏',320,568],['手机',390,700],['平板',768,1024],['旋转',1024,768],['桌面',1366,820]] as const){
  await page.getByRole('button',{name}).click();
  assert.deepEqual(await originalDialog.evaluate(n=>[n.isConnected,innerWidth,innerHeight]),[true,width,height]);
  assert.ok(await embed.getByRole('radio',{name:'弧线抽屉'}).isChecked());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }
 await page.setViewportSize({width:1024,height:850});
 await page.getByRole('button',{name:'手机',exact:true}).click();
 await page.getByRole('button',{name:'入口 A/B'}).click();
 const entries=['A','B'].map(name=>page.frameLocator('iframe[title^="'+name+' "]'));
 for(const frame of entries)await frame.locator('#launcher').waitFor();
 await shot('review-both');
 for(const frame of entries)await frame.locator('#launcher').click();
 await shot('review-tools');
 for(const frame of entries){
  const handle=frame.locator('#launcher');
  for(const button of await frame.locator('#tools button, #page button').all()){
   assert.ok(await button.evaluate(n=>{
    const r=n.getBoundingClientRect();
    return r.width>=44&&r.height>=44&&n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
   }),await button.innerText());
  }
  await handle.click({clickCount:1});
  assert.ok(await frame.locator('#tools').isHidden());
  assert.ok(await handle.isVisible());
 }
 await page.getByRole('button',{name:'设置',exact:true}).click();
 await embed.getByRole('radio',{name:'弧线抽屉'}).waitFor();
 assert.ok(await originalDialog.evaluate(n=>n.isConnected));
 assert.deepEqual(errors,[]);
 console.log('PASS settings workbench: hit targets, resize and focus, draft, save, reset, reload, 4 tool modes, hide and recover, master toggle, page switches. TTF preview:',ttf?'PASS':'not requested');
}finally{await browser.close()}
