import {chromium,type Page} from 'playwright'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir=path.resolve('../../../tests/artifacts/renewal44/graphics')
const url=pathToFileURL(dir+'/index.html').href+'?paused'
async function check(page:Page,platform:string){
  const errors:string[]=[]
  page.on('pageerror',e=>{console.log(e);errors.push(e.message)})
  page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text());if(m.type()==='error')errors.push(m.text())})
  const ready=async()=>{await page.waitForSelector('body[data-ready=true]');await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))}
  async function choose(id:string,i:number){
    await page.locator('#'+id+' button').nth(i).click()
    await ready()
  }
  await ready()
  await choose('modes',3)
  const screens=[];let pointerChanged=false
  for(let i=0;i<3;i++){
    if(i)await choose('scenes',i)
    const sample=await page.evaluate(()=>{
      return [...document.querySelectorAll('.screen')].map((node,index)=>{
        const canvas=node.querySelector('canvas')!
        const pixels=new Uint8Array(960*540*4)
        if(index){
          const gl=canvas.getContext('webgl2')!
          gl.readPixels(0,0,960,540,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
          if(gl.getError())throw Error('Read failed')
        }else pixels.set(canvas.getContext('2d')!.getImageData(0,0,960,540).data)
        let hash=0,min=255,max=0
        for(let j=0;j<pixels.length;j++){
          hash=Math.imul(hash^pixels[j],16777619)
          if(j%4===0){min=Math.min(min,pixels[j]);max=Math.max(max,pixels[j])}
        }
        return {gpu:(node as HTMLElement).dataset.gpu,min,max,hash}
      })
    })
    screens.push(sample)
    console.log(sample)
    await page.screenshot({path:dir+'/'+platform+'-compare-'+i+'.png',fullPage:true})
    assert.equal(sample.length,3)
    for(const s of sample)assert(s.max-s.min>30)
    assert.equal(sample[1].hash,sample[2].hash)
    if(i===2){
      const target=page.locator('.stage').last(); const initial=await target.screenshot(); const r=await page.locator('.stage').first().boundingBox()
      await page.mouse.move(r!.x+r!.width*.24,r!.y+r!.height*.31);pointerChanged=!initial.equals(await target.screenshot());assert(pointerChanged)
    }
    for(let m=0;m<3;m++){
      await choose('modes',m)
      await page.locator('.stage').screenshot({path:dir+'/'+platform+'-'+i+'-'+m+'.png'})
    }
    await choose('modes',3)
  }
  await choose('scenes',0)
  const ticks=()=>page.locator('body').getAttribute('data-tick')
  const start=Number(await ticks())
  await page.locator('#step').click()
  assert.equal(Number(await ticks()),start+1)
  await page.locator('#play').click()
  await page.waitForFunction(t=>Number(document.body.dataset.tick)>t+3,start)
  await page.locator('#play').click()
  await choose('modes',0)
  const stats=await page.evaluate(()=>(globalThis as any).__stats)
  console.log(stats)
  assert.equal(stats.contexts,stats.closed)
  assert(stats.canvas&&stats.pixi&&stats.native)
  assert.equal(await page.locator('.error').count(),0)
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+platform+'.json',JSON.stringify({screens,stats,pointerChanged,errors,browser:page.context().browser()?.version()},null,2))
}
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1690,height:820}})
  await page.goto(url)
  await check(page,'desktop')
}finally{await browser.close()}

const blocked=await chromium.launch({args:['--disable-webgl']})
try {
 const page=await blocked.newPage({viewport:{width:1200,height:760}})
 await page.goto(url)
 await page.locator('.error').waitFor()
 await page.locator('#modes button').nth(3).click()
 await page.waitForSelector('body[data-ready=true]')
 assert.equal(await page.locator('.error').count(),2)
 assert(await page.locator('.evo-glass-drop[data-drop-id]').count()>0)
 await page.screenshot({path:dir+'/desktop-webgl-off.png'})
 await page.locator('#modes button').first().click()
 await page.waitForSelector('body[data-ready=true]')
 assert.equal(await page.locator('.error').count(),0)
 console.log('WebGL2 unavailable, A selected')
}finally{await blocked.close()}
