import {create,stats} from './pipelines'
import {advance,snapshot,heightMap,W} from './world'

const el=(id:string)=>document.getElementById(id)!
const views=el('views'),play=el('play')
const params=new URLSearchParams(location.search)
let scene=0,mode=2,paused=params.has('paused')||matchMedia('(prefers-reduced-motion: reduce)').matches
let ticks=0,last=0,residual=0,busy=false
const pointer=[.7,.25]
function step(){ticks++;advance()}
for(let i=0;i<198;i++)step()
type View={node:HTMLElement;pipeline:Awaited<ReturnType<typeof create>>}
const live:View[]=[]
const observer=new ResizeObserver(entries=>{
  for(const entry of entries){
    const child=entry.target.firstElementChild as HTMLElement
    if(child)child.style.transform='scale('+entry.contentRect.width/W+')'
  }
})
function close(){
  observer.disconnect()
  for(const v of live.splice(0))v.pipeline.dispose()
  views.replaceChildren()
}
function failed(node:HTMLElement,e:unknown){
  const label=document.createElement('div')
  label.className='error';label.textContent=String(e)
  node.replaceChildren(label)
}
function paint(){
  if(busy)return
  const frame=new Float32Array([ticks/60,scene,...pointer])
  const state=snapshot()
  if(scene===0)heightMap(state)
  for(const view of [...live]){
    try{view.pipeline.draw(frame)}
    catch(e){
      view.pipeline.dispose()
      live.splice(live.indexOf(view),1)
      failed(view.node,e)
    }
  }
  el('time').textContent=(ticks/60).toFixed(2)+' s'
  el('detail').textContent=[
    '雨滴 '+state.drops.length+'　/　合并 '+state.merges+'　/　拖尾段 '+state.trails.length,
    '同一月面纹理 · 三层云雾独立漂移',
    '文字为独立 DOM · 控件仅作阅读样例'
  ][scene]
  document.body.dataset.tick=String(ticks)
}
function group(id:string,value:number){
  Array.from(el(id).children).forEach((button,i)=>button.setAttribute('aria-pressed',String(i===value)))
}
async function change(){
  if(busy)return
  busy=true
  document.body.dataset.ready='false'
  do{
    const s=scene,m=mode
    close()
    document.body.classList.toggle('multi',m===3)
    group('scenes',s);group('modes',m)
    el('hint').textContent=['观察水珠相遇后的折射与水痕','留意月缘透光和云层明暗','移动指针，观察边缘反光'][s]
    for(const route of m===3?[0,1,2]:[m]){
      const figure=document.createElement('figure')
      figure.innerHTML='<div class="stage"><div class="screen"></div></div><figcaption><strong></strong><small></small></figcaption>'
      figure.querySelector('strong')!.textContent=[s===2?'A　2D 重现':'A　现有绘制','B　PixiJS','C　原生 GL'][route]
      views.append(figure)
      const stage=figure.querySelector<HTMLElement>('.stage')!,node=figure.querySelector<HTMLElement>('.screen')!
      observer.observe(stage)
      stage.onpointermove=(e)=>{
        if(scene!==2||busy)return
        const r=stage.getBoundingClientRect()
        pointer[0]=(e.clientX-r.left)/r.width;pointer[1]=(e.clientY-r.top)/r.height
        paint()
      }
      try{
        const pipeline=await create(node,route,s)
        live.push({node,pipeline})
        figure.querySelector('small')!.textContent=pipeline.backend
        if(s===2)node.append((el('panel') as HTMLTemplateElement).content.cloneNode(true))
      }catch(e){failed(node,e)}
    }
    if(s===scene&&m===mode)break
  }while(true)
  busy=false;last=0;paint()
  document.body.dataset.ready='true'
}
Array.from(el('scenes').children).forEach((b,i)=>b.addEventListener('click',()=>{scene=i;change()}))
Array.from(el('modes').children).forEach((b,i)=>b.addEventListener('click',()=>{mode=i;change()}))
function update(){play.textContent=paused?'▶　播放':'Ⅱ　暂停';last=0}
play.onclick=()=>{paused=!paused;update()}
el('step').onclick=()=>{paused=true;update();step();paint()}
function tick(now:number){
  if(!paused&&!busy&&!document.hidden){
    residual+=last?Math.min(100,now-last):0
    if(residual>=1000/60){
      while(residual>=1000/60){residual-=1000/60;step()}
      paint()
    }
    last=now
  }
  requestAnimationFrame(tick)
}
window.onpagehide=()=>{paused=true;close()}
window.onpageshow=e=>{if(e.persisted){update();change()}}
Object.assign(globalThis,{__stats:stats})
update();change();requestAnimationFrame(tick)
