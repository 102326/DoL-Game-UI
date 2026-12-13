import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
const {PNG}=createRequire(import.meta.url)('playwright-core/lib/utilsBundle')
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const port=Number(process.argv[2])
assert(Number.isInteger(port))
const dir='../../../tests/artifacts/renewal44/graphics/'
const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()
console.log(tabs.map((t:any)=>[t.title,t.url.slice(0,65)])); const target=tabs.find((t:any)=>t.title.includes('材质观测台'))
assert(target,'No owned WebView')
const ws=new WebSocket('ws://127.0.0.1:'+port+new URL(target.webSocketDebuggerUrl).pathname)
await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject})
let seq=0
const errors:string[]=[]
function call(method:string,params:object={}):Promise<any>{
  return new Promise((resolve,reject)=>{
    const id=++seq
    const timer=setTimeout(()=>reject(Error(method+' timeout')),7000)
    ws.onmessage=({data})=>{
      const event=JSON.parse(data)
      if(event.method==='Runtime.exceptionThrown'||event.params?.type==='error')errors.push(event.method)
      if(event.id!==id)return
      clearTimeout(timer)
      if(event.error)reject(Error(JSON.stringify(event.error)))
      else resolve(event.result)
    }
    ws.send(JSON.stringify({id,method,params}))
  })
}
async function evaluate(expression:string){
  const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
  if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??'Evaluation')
  return result.result.value
}
const frames=`await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`
const ready=`while(document.body.dataset.ready!=='true'){await new Promise(r=>setTimeout(r,20))};${frames};`
const results:any[]=[]
try{
 await call('Runtime.enable')
 const env=await evaluate(`({url:location.href,ua:navigator.userAgent,play:document.querySelector('#play').textContent,w:innerWidth,h:innerHeight})`)
 console.log(env)
 assert(env.url.startsWith('https://gfx44.invalid/')); if(!env.play.includes('播放'))await evaluate("document.querySelector('#play').click()")
 await evaluate(`(async()=>{document.querySelectorAll('#modes button')[3].click();${ready}})()`)
 for(let i=0;i<3;i++){
   const data=await evaluate(`(async()=>{
     document.querySelectorAll('#scenes button')[${i}].click();${ready}
     function inspect(){
       return Array.from(document.querySelectorAll('.screen')).map((node,index)=>{
         const canvas=node.querySelector('canvas')
         if(!canvas)return {error:node.textContent}
         const pixels=new Uint8Array(960*540*4)
         let glError=0
         if(index){
           const gl=canvas.getContext('webgl2')
           gl.readPixels(0,0,960,540,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
           glError=gl.getError()
         }else pixels.set(canvas.getContext('2d').getImageData(0,0,960,540).data)
         let hash=0,min=255,max=0
         for(let j=0;j<pixels.length;j++){
           hash=Math.imul(hash^pixels[j],16777619)
           if(j%4===0){min=Math.min(min,pixels[j]);max=Math.max(max,pixels[j])}
         }
         return {gpu:node.dataset.gpu,hash,min,max,glError,drops:node.querySelectorAll('.evo-glass-drop[data-drop-id]').length}
       })
     }
     const before=inspect()
     document.querySelector('#play').click()
     await new Promise(r=>setTimeout(r,840))
     document.querySelector('#play').click()
     ${frames}
     return {before,after:inspect(),tick:document.body.dataset.tick,hidden:document.hidden}
   })()`)
   console.log(data)
   results.push(data)
   const adb=process.argv[3]
   if(adb){
     const focus=()=>assert(/mCurrentFocus=.*org\.dolui\.renewal44\.gfxprobe\//.test(execFileSync(adb,['shell','dumpsys','window'],{encoding:'utf8',maxBuffer:6000000})))
     focus()
     const raw=execFileSync(adb,['exec-out','screencap','-p'],{maxBuffer:24000000})
     focus()
     const image=PNG.sync.read(raw)
     // Keep the central 80% only. Exclude OS bars and all shell output.
     const margin=Math.ceil(image.height*.1)
     const crop=new PNG({width:image.width,height:image.height-2*margin})
     PNG.bitblt(image,crop,0,margin,crop.width,crop.height,0,0)
     await writeFile(dir+'tablet-'+i+'.png',PNG.sync.write(crop))
   }
 }
 const stats=await evaluate(`(async()=>{document.querySelectorAll('#modes button')[0].click();${ready} return window.__stats})()`)
 console.log(stats)
 await writeFile(dir+'tablet.json',JSON.stringify({env,results,stats,errors},null,2))
 assert.equal(stats.contexts,stats.closed)
 assert.deepEqual(errors,[])
 for(const result of results){
   for(const phase of [result.before,result.after]){
     assert.equal(phase.length,3)
     assert(phase.every((s:any)=>s.glError===0&&s.max-s.min>30))
     assert.equal(phase[1].hash,phase[2].hash)
   }
   assert.notEqual(result.before[1].hash,result.after[1].hash)
 }
}finally{ws.close()}
