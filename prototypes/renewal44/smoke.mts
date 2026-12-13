import './preview.mts';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const out=resolve(import.meta.dirname,'../../tests/artifacts/renewal44');
const browser=await chromium.launch(process.platform==='win32'?{channel:'chrome'}:{});
try{
  const p=await browser.newPage({viewport:{width:1366,height:820},reducedMotion:'reduce'});
  p.setDefaultTimeout(3000);
  const errors:string[]=[];
  p.on('pageerror',e=>errors.push(e.message));
  const shot=(name:string)=>p.screenshot({path:resolve(out,name+'.png')});
  const click=(s:string)=>p.locator(s).click();
  const drag=async(dx:number,dy:number)=>{
    const r=await p.locator('#launcher').boundingBox();
    assert.ok(r);
    const x=r.x+r.width/2,y=r.y+r.height/2;
    await p.mouse.move(x,y);await p.mouse.down();
    await p.mouse.move(x+dx,y+dy,{steps:6});await p.mouse.up();
  };
  await p.goto(pathToFileURL(resolve(out,'review.html')).href);
  await click('#settings');await shot('desktop');
  for(const [width,height] of [[1024,768],[390,700],[700,390],[390,700]] as const){
    await p.setViewportSize({width,height});
    const info=await p.locator('#editor input').evaluateAll(inputs=>inputs.map(n=>{
      const r=n.getBoundingClientRect();
      return {y:r.y,height:r.height,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===n};
    }));
    assert.equal(info.length,3);
    if(height>=700)assert.ok(info.every(n=>n.hit&&n.height>=44));
    else await p.locator('#editor input').last().scrollIntoViewIfNeeded();
    assert.equal(await p.locator('#editor').evaluate(e=>e.scrollWidth<=e.clientWidth),true);
    console.log(width,height,info.map(n=>Math.round(n.y)));
  }
  await p.locator('#editor').evaluate(e=>e.scrollTop=0);
  await shot('phone');
  const font=p.locator('[data-range="font"]');
  await font.focus();
  for(let n=0;n<4;n++)await p.keyboard.press('ArrowRight');
  assert.equal(await font.inputValue(),'120');
  await click('[data-nav="1"]');await click('[data-accent="2"]');
  await click('#close');await click('#settings');assert.ok(await p.locator('#apply').isVisible());
  await click('#cancel');await click('[data-nav="1"]');await click('[data-accent="1"]');await click('#apply');
  await p.reload();await click('#settings');
  assert.equal(await font.inputValue(),'120');
  await click('[data-nav="1"]');assert.equal(await p.locator('[data-accent="1"]').getAttribute('aria-pressed'),'true');
  await click('[data-nav="3"]');await click('[data-reset="appearance"]');await click('[data-reset="reading"]');await click('#done');
  await drag(-230,-85);assert.ok(await p.locator('#tools').isHidden());
  await click('#launcher');await shot('free');await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(()=>document.activeElement?.id),'launcher');
  await click('#variants [data-mode="1"]');await drag(310,0);await drag(-70,0);
  assert.ok(await p.locator('#tools').isVisible());
  await p.mouse.move(20,20);await shot('edge');
  await click('[data-tool="1"]');await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(()=>document.activeElement?.id),'launcher');
  await click('#launcher');await click('[data-tool="3"]');
  assert.ok(await p.locator('#launcher').isHidden());
  await click('#settings');await click('[data-nav="2"]');await click('[data-reset="position"]');await click('#done');
  assert.ok(await p.locator('#launcher').isVisible());assert.deepEqual([...errors],[]);

  // A rapid swipe can open the menu but suppress the next native click. No retry or synthetic click.
  const mobile=await browser.newPage({viewport:{width:390,height:700},hasTouch:true,isMobile:true});
  mobile.setDefaultTimeout(3000);
  mobile.on('pageerror',e=>errors.push(e.message));
  await mobile.goto(p.url());
  await mobile.locator('#variants [data-mode="1"]').tap();
  const touch=await mobile.context().newCDPSession(mobile);
  const handle=await mobile.locator('#launcher').boundingBox();
  assert.ok(handle);
  for(let i=0;i<=8;i++){
    const x=handle.x+handle.width/2-11*i,y=handle.y+handle.height/2;
    await touch.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x,y}]});
  }
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await mobile.waitForTimeout(220); // Match the observed swipe-to-tap interval.
  const reading=mobile.locator('[data-tool="1"]');
  assert.ok(await reading.isVisible());
  await reading.evaluate(n=>n.addEventListener('click',()=>n.dataset.taps=String(Number(n.dataset.taps||0)+1)));
  await reading.tap();
  await mobile.locator('#preferences[open]').waitFor();
  assert.equal(await reading.getAttribute('data-taps'),'1');
  assert.equal(await mobile.evaluate(()=>document.activeElement?.id),'close');
  await mobile.locator('#done').tap();
  await mobile.locator('#launcher:focus').waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS Chrome touch emulation: fast inward swipe, first tap, focus return');
  // A cancelled edge drag must restore the handle instead of switching sides or opening a tool.
  const before=await mobile.locator('#launcher').boundingBox();
  assert.ok(before);
  for(const [type,x] of [['touchStart',before.x+20],['touchMove',55]] as const){
    await touch.send('Input.dispatchTouchEvent',{type,touchPoints:[{x,y:before.y+25}]});
  }
  await touch.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  await mobile.locator('#launcher:not(.left)').waitFor();
  assert.deepEqual(await mobile.locator('#launcher').boundingBox(),before);
  assert.ok(await mobile.locator('#tools').isHidden());

  await click('#variants [data-mode="0"]');
  const position=()=>p.locator('#launcher').boundingBox();
  const row=await p.locator('#page p').boundingBox();
  const action=await p.locator('#page .choices button').first().boundingBox();
  const start=await position();assert.ok(action&&start);
  await drag(action.x+(action.width-start.width)/2-start.x,action.y+(action.height-start.height)/2-start.y);
  const home=await position();assert.ok(home);
  assert.ok(home.y+home.height<=action.y||home.y>=action.y+action.height||
    home.x+home.width<=action.x||home.x>=action.x+action.width);
  await click('#variants [data-mode="1"]');
  assert.deepEqual(await p.locator('#page p').boundingBox(),row);
  const rail=await position();assert.ok(rail&&rail.width>=44);
  await drag(rail.x>100?-320:320,35);
  const moved=await position();assert.ok(moved&&moved.x!==rail.x);
  await click('#variants [data-mode="0"]');
  assert.deepEqual(await position(),home,'B should not overwrite A');
  await click('#variants [data-mode="1"]');
  assert.deepEqual(await position(),moved);
  await click('#launcher');await click('[data-tool="0"]');await click('#swipe');await click('#done');
  await p.reload();
  assert.deepEqual(await position(),moved);
  await drag(moved.x<100?65:-65,0);assert.ok(await p.locator('#tools').isHidden());
  await click('#launcher');await click('[data-tool="3"]');
  assert.ok(await p.locator('#restore:focus').isVisible());
  await click('#restore');
  assert.ok(await p.locator('#launcher:focus').isVisible());
  assert.deepEqual(await position(),moved);
  assert.deepEqual(errors,[]);
  console.log('PASS independent A/B positions, action clearance, cancelled drag, optional swipe, find and restore');
}finally{await browser.close()}
