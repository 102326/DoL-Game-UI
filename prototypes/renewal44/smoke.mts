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
  assert.ok(await p.locator('#launcher').isVisible());assert.deepEqual(errors,[]);
}finally{await browser.close()}
