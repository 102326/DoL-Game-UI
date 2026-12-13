// Offline study. The real adapter receives local stand-ins for native shop actions.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium,type Locator} from 'playwright';

const output=resolve(import.meta.dirname,'../../tests/artifacts/renewal44');
const browser=await chromium.launch(process.platform==='win32'?{channel:'chrome'}:{});
try{
 const phone={width:390,height:700};
 const page=await browser.newPage({viewport:phone,hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(3500);
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 const go=(name:string)=>page.goto(pathToFileURL(resolve(output,name+'.html')).href+'?edge');
 const shot=(name:string)=>page.screenshot({path:resolve(output,name+'.png')});
 const q=(s:string)=>page.locator(s);
 const button=(name:string)=>page.getByRole('button',{name,exact:true});
 const checkbox=(name:string)=>page.getByRole('checkbox',{name,exact:true});
 async function hit(el:Locator){
  await el.waitFor();
  assert.ok(await el.evaluate(node=>{
   const r=node.getBoundingClientRect();
   return r.width>=44&&r.height>=44&&node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  }),el.toString());
 }
 const focused=(el:Locator)=>el.evaluate(n=>n===document.activeElement);
 const ball=q('.sf-motion-ball'),menu=q('.sf-motion-orbit.is-expanded');
 const entry=q('[data-motion-view$=":interface-settings"]');
 const side=(side:string)=>page.waitForFunction(side=>{
  const el=document.querySelector('.sf-motion-hub[data-edge-side="'+side+'"] .sf-motion-ball');
  if(!el)return false;
  const box=el.getBoundingClientRect();
  return box.width===44&&(side==='left'?box.left===0:box.right===innerWidth);
 },side);
 const cdp=await page.context().newCDPSession(page);
 async function swipe(dx:number,dy:number,cancel=false){
  const r=await ball.boundingBox();assert.ok(r);
  const x=r.x+r.width/2,y=r.y+r.height/2;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(const scale of [.5,1])await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*scale,y:y+dy*scale}]});
  await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
 }
 await go('live');
 await side('right');
 const key='SoftWet.MotionHub.freePosition.v1';
 const position=JSON.stringify({version:1,x:.35,y:.25,side:'left',docked:false});
 await page.evaluate(({key,position})=>localStorage.setItem(key,position),{key,position});
 await hit(ball);
 const origin=await ball.boundingBox();
 await swipe(-300,-120,true);
 assert.deepEqual(await ball.boundingBox(),origin);
 await swipe(-65,0);
 await menu.waitFor();
 assert.equal(await focused(entry),true);
 let last=-1;
 for(const item of await menu.locator('button').all()){
  await hit(item);
  const r=await item.boundingBox();assert.ok(r&&r.y>last);last=r.y;
  assert.ok(await item.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 }
 await shot('edge-menu');
 await page.setViewportSize({width:568,height:270});
 await side('right');
 const hide=button('隐藏入口');
 await hide.focus();await hit(hide);
 assert.ok(await menu.evaluate(el=>el.scrollHeight>el.clientHeight&&el.scrollTop>0));
 await page.keyboard.press('Escape');
 assert.ok(await focused(ball));
 await page.setViewportSize(phone);await side('right');
 await swipe(-284,-170);
 await side('left');
 const moved=await ball.boundingBox();assert.ok(moved&&origin&&moved.y<origin.y-140);
 await page.reload();await side('left');
 assert.deepEqual(await ball.boundingBox(),moved);
 await ball.tap();await hit(entry);
 await entry.tap();
 await button('快捷工具').click();
 await checkbox('允许内滑展开').uncheck();
 await button('关闭').click();
 await q('#dol-midnight-controls[open]').waitFor({state:'hidden'});
 assert.ok(await focused(ball));
 await swipe(68,0);assert.equal(await menu.count(),0);
 await ball.tap();await button('隐藏入口').tap();
 await ball.waitFor({state:'detached'});
 await q('#dol-midnight-sidebar-button').click();await button('快捷工具').click();
 await button('找回入口').click();
 await q('[data-edge-side=left]').waitFor({state:'attached'});
 await checkbox('使用贴边工具柄').uncheck();
 await q('.sf-motion-hub:not([data-edge-side])').waitFor({state:'attached'});
 await button('关闭').click();
 await q('#dol-midnight-controls[open]').waitFor({state:'hidden'});
 await hit(ball);
 await q('#dol-midnight-sidebar-button').click();await button('快捷工具').click();
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),position);
 await checkbox('使用贴边工具柄').check();
 await q('[data-edge-side=left]').waitFor({state:'attached'});await checkbox('允许内滑展开').check();
 await button('恢复默认位置').click();
 await button('关闭').click();
 await q('#dol-midnight-controls[open]').waitFor({state:'hidden'});
 await side('right');assert.deepEqual(await ball.boundingBox(),origin);
 await ball.press('ArrowLeft');await side('left');
 await ball.press('ArrowRight');await side('right');
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),position);
 console.log('PASS edge: touch emulation, cancel, sides, reload, swipe off, real settings, hide, recovery, independent position, keyboard');

 await go('shop');
 const list=q('.clothing-item a'),panel=q('.clothing-details');
 const buy=q('[data-order]'),preview=q('[data-preview]'),back=button('返回商品列表');
 const search=q('#textbox--shopnamefiltertextbox');
 await q('.dgshop-content.dgshop-narrow').waitFor();
 await search.fill('夹克');assert.equal(await q('.clothing-item:visible').count(),2);
 await search.fill('没有');assert.match(await q('#shop-message').innerText(),/没有匹配/);
 await search.fill('');
 await list.nth(2).click();await hit(back);
 await page.keyboard.press('Tab');await page.keyboard.press('Enter');
 assert.equal(await panel.getAttribute('data-item'),'2');
 assert.equal(await q('[data-color-name]').innerText(),'海蓝');
 await page.keyboard.press('Shift+Tab');await page.keyboard.press('Shift+Tab');
 assert.ok(await focused(buy));
 await page.keyboard.press('Escape');assert.ok(await focused(list.nth(2)));
 await list.nth(1).tap();await hit(back);
 assert.ok(await focused(back));
 await button('松绿').tap();
 assert.equal(await q('[data-color-name]').innerText(),'松绿');
 assert.equal(await q('.review-garment svg').getAttribute('fill'),'#749687');
 await hit(buy);await hit(preview);await shot('shop-sheet');
 await preview.tap();assert.equal(await panel.getAttribute('data-actions'),'1');
 await buy.tap();assert.equal(await panel.getAttribute('data-actions'),'2');
 assert.match(await q('.review-response').innerText(),/模拟购买 · 松绿灯塔夹克/);
 await page.keyboard.press('Escape');await back.waitFor({state:'hidden'});
 assert.ok(await focused(list.nth(1)));
 await q('#dol-midnight-sidebar-button').click();await button('阅读').click();
 for(const name of ['字体大小','按钮大小']){
  const slider=page.getByRole('slider',{name,exact:true});
  for(let i=0;i<4;i++)await slider.press('ArrowRight');
  assert.equal(await slider.inputValue(),'120');
 }
 await button('关闭').click();
 await q('#dol-midnight-controls[open]').waitFor({state:'hidden'});
 for(const size of [{width:320,height:568},{width:390,height:444}]){
  await page.setViewportSize(size);
  await list.nth(4).click();await hit(back);
  assert.ok(await buy.isDisabled());await hit(preview);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.ok(await buy.evaluate(el=>el.getBoundingClientRect().height>=52));
  await back.click();assert.ok(await focused(list.nth(4)));
 }
 await search.fill('夹克');await list.nth(1).click();await hit(back);
 await page.setViewportSize({width:700,height:390});
 await hit(back);await hit(buy);
 assert.equal(await panel.getAttribute('data-item'),'1');
 await back.click();assert.equal(await search.inputValue(),'夹克');
 await search.fill('');
 await page.setViewportSize({width:1024,height:720});
 await q('.dgshop-content:not(.dgshop-narrow)').waitFor();
 await list.nth(0).click();await list.nth(2).click();
 assert.equal(await q('.review-description h3').innerText(),'条纹套头衫');
 const a=await list.nth(2).boundingBox(),b=await panel.boundingBox();
 assert.ok(a&&b&&a.x+a.width<=b.x);
 await hit(buy);await hit(preview);
 await page.mouse.move(0,0);
 await shot('shop-wide');
 await page.emulateMedia({reducedMotion:'no-preference'});
 await go('sizes');await button('服装店').click();
 const frame=page.frameLocator('iframe[title="服装店试用"]');
 await frame.locator('.dgshop-catalog').waitFor();
 await frame.locator('.clothing-item a').first().click();
 await frame.getByRole('button',{name:'返回商品列表'}).click();
 assert.ok(await focused(frame.locator('.clothing-item a').first()));
 assert.deepEqual(errors,[]);
 console.log('PASS shop: search, swatches, native-shaped action replacements, disabled, drawer and return focus, desktop side panel, workbench');
}finally{await browser.close()}
