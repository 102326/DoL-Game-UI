import {rainModel} from '../../../src/ui/weather/rain-model'
import {bloodMoonSky} from '../../../src/ui/weather/blood-moon'

export const W=960,H=540
export function canvas(w=W,h=H){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  return c
}
export function seeded(seed:number){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
}
type Ctx=CanvasRenderingContext2D
function glow(c:Ctx,x:number,y:number,r:number,color:string,opacity:number){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color);g.addColorStop(1,color+'00')
  c.globalAlpha=opacity;c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);c.globalAlpha=1
}
function disc(c:Ctx,x:number,y:number,r:number,color:string,opacity:number){
  c.globalAlpha=opacity;c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();c.globalAlpha=1
}
export function blur(src:HTMLCanvasElement,r:number){
  const dest=canvas(),c=dest.getContext('2d')!
  c.fillStyle='#122139';c.fillRect(0,0,W,H);c.filter='blur('+r+'px)'
  c.drawImage(src,0,0)
  return dest
}
// Procedural harbour. All scenery is synthetic and stays inside the preview.
function skyline(moon:boolean){
  const random=seeded(230),out=canvas(),c=out.getContext('2d')!
  const horizon=moon?470:330
  const sky=c.createLinearGradient(0,0,0,horizon)
  sky.addColorStop(0,moon?'#060b1d':'#021734')
  sky.addColorStop(.6,moon?'#291633':'#1672a7')
  sky.addColorStop(1,moon?'#c44446':'#98cdd7')
  c.fillStyle=sky;c.fillRect(0,0,W,H)
  for(let i=0;i<930;i++){
    disc(c,random()*W,random()*horizon,random()**4*1.1+.2,'#c3e7ff',random()*.73)
  }
  glow(c,480,horizon*.68,440,moon?'#eb403b':'#00b3ef',.67)
  if(moon){
    for(let i=0;i<4;i++){
      c.fillStyle=['#702639','#422038','#251e35','#14152a'][i]
      c.beginPath();c.moveTo(0,H)
      let v=0
      for(let x=0;x<W+4;x+=3){
        v=.9*v+random()*10-5
        c.lineTo(x,420+i*22-110*Math.pow(Math.abs(x-480)/480,1.8)+Math.sin(x*.017+i*11)*18+v)
      }
      c.lineTo(W,H);c.fill()
    }
  }
  const amber='#ffa355',blue='#4ddaff',ruby='#ff453d'
  for(let l=0;l<3;l++){
    for(let x=-8;x<W;){
      const w=8+random()*(18+15*l)
      const h=(moon?.37:1)*(22+random()**2*(140+185*Math.abs(x-480)/480))*(l===2?.75:1)
      const y=horizon-h
      c.fillStyle=moon?['#2b1930','#141225','#070b17'][l]:['#185078','#102c4f','#051425'][l]
      c.fillRect(x,y,w,h+3)
      c.fillRect(x+w*.13,y-4,w*.58,5)
      if(h>110||random()<.2){
        c.fillRect(x+w*.4,y-35,1,35)
        disc(c,x+w*.4,y-35,1.8,ruby,1)
      }
      const tint=moon?'#ffa065':random()<.42?amber:blue
      for(let i=x+3;i<x+w-3;i+=5)for(let j=y+6;j<horizon-1;j+=6){
        if(random()<.72)continue
        c.fillStyle=tint;c.globalAlpha=random()*.78;c.fillRect(i,j,random()*3+1,2)
      }
      c.globalAlpha=1
      if(l===2&&!moon){
        c.fillStyle=tint;c.fillRect(x+1,y,3,h*.65)
        glow(c,x,y+h*.2,w*1.6,tint,.32)
      }
      x+=w+random()*3
    }
  }
  c.fillStyle=moon?'#070b18':'#061e37';c.fillRect(0,horizon,W,H-horizon)
  for(let i=0;i<85;i++){
    const x=random()*W,y=horizon-random()*(moon?6:30)
    const tint=moon?'#ff713e':[amber,blue,'#fff5cf',ruby][Math.floor(random()*4)]
    const r=moon?random()*1.3:random()**2*10+1
    glow(c,x,y,r*5,tint,.66);disc(c,x,y,r,tint,.9)
    for(let j=0;j<100;j++){
      const f=random()
      c.fillStyle=tint;c.globalAlpha=(1-f)*random()*(moon?.12:.44)
      c.fillRect(x+(random()-.5)*(r*3+25*f),horizon+f*(H-horizon),random()*r*3,1+f*3)
    }
    c.globalAlpha=1
  }
  if(moon)return out
  for(let i=0;i<54;i++){
    const x=random()*W,y=160+random()*300,r=3+random()**3*27
    const tint=[blue,amber,'#ff6336','#a6ffff'][Math.floor(random()*4)]
    glow(c,x,y,r*2.6,tint,.50)
    disc(c,x,y,r,tint,.32)
    disc(c,x,y,r*.87,'#fff3d0',.23)
  }
  return out
}
function silk(){
  const out=canvas(),c=out.getContext('2d')!
  c.fillStyle='#080f26';c.fillRect(0,0,W,H)
  glow(c,180,40,485,'#185d83',.9);glow(c,780,460,410,'#5f3eb9',.9)
  c.globalCompositeOperation='lighter'
  for(let i=0;i<680;i++){
    const f=i/680
    const g=c.createLinearGradient(0,0,W,H)
    g.addColorStop(0,'#ffac7e');g.addColorStop(.23,'#42dcd7');g.addColorStop(.59,'#1651e8');g.addColorStop(.92,'#bb6df5')
    c.beginPath();c.moveTo(-10,130+f*366)
    c.bezierCurveTo(370,520-f*216,472,524-f*550,W+15,84+f*264)
    c.strokeStyle=g;c.globalAlpha=.012+f**8*.16;c.lineWidth=i%19===0?1.5:1;c.stroke()
  }
  return out
}
const rain=rainModel(0x27fa29,true,true)
export const scale=3
rain.resize(W/scale,H/scale)
export function advance(){rain.step(1/60,1,1,1)}
export function snapshot(){
  const state=rain.snapshot()
  Object.assign(globalThis,{__rainInput:state})
  return state
}
const beads=canvas(96,96)
const bc=beads.getContext('2d')!
const radial=bc.createRadialGradient(48,48,0,48,48,48)
for(let i=0;i<=32;i++)radial.addColorStop(i/32,'rgba(255,255,255,'+Math.max(0,1-(i/32)**2)**.63+')')
bc.fillStyle=radial;bc.fillRect(0,0,96,96)
const mist=canvas(),mc=mist.getContext('2d')!,random=seeded(549)
mc.fillStyle='black';mc.fillRect(0,0,W,H)
for(let i=0;i<1030;i++){
  const r=.35+random()**4*2.8
  mc.globalAlpha=.13+random()*.31;mc.drawImage(beads,random()*W,random()*H,r*2,r*2)
}
const relief=canvas(),rc=relief.getContext('2d')!
export function heightMap(state:ReturnType<typeof snapshot>){
  rc.drawImage(mist,0,0)
  rc.save();rc.scale(scale,scale);rc.lineCap='round'
  for(const t of state.trails){
    rc.strokeStyle='rgba(128,128,128,'+(.35*t.life)+')'
    rc.lineWidth=t.width*(1+t.life)
    rc.beginPath();rc.moveTo(t.x,t.y);rc.lineTo(t.endX,t.endY);rc.stroke()
  }
  for(const d of state.drops){
    const r=Math.sqrt(d.area),stretch=Math.sqrt(1+Math.min(.55,d.vy*.012))
    const a=r/stretch,b=r*stretch
    if(!d.runoff&&(d.x-a<1||d.x+a>state.width-1||d.y-b<1||d.y+b>state.height-1))continue
    rc.globalAlpha=Math.min(1,r*.18)*(d.runoff?Math.min(1,d.age/.6):1)
    rc.drawImage(beads,d.x-a,d.y-b,a*2,b*2)
  }
  rc.restore()
}
const night=skyline(false),fabric=silk(),soft=blur(night,5)
let lunar:ReturnType<typeof makeMoon>|undefined
function makeMoon(){
  const sky=bloodMoonSky() as ReturnType<typeof bloodMoonSky>&{
    moon:HTMLCanvasElement,near:{body:HTMLCanvasElement},far:{body:HTMLCanvasElement}
  }
  const clouds=canvas(640,512),cc=clouds.getContext('2d')!
  cc.drawImage(sky.far.body,0,0);cc.drawImage(sky.near.body,0,256)
  return {sky,inputs:[skyline(true),sky.moon,clouds]}
}
export function moon(){return lunar??=makeMoon()}
const sets=[[soft,relief,night],[],[fabric,blur(fabric,22),fabric]]
export function inputs(scene:number){return scene===1?moon().inputs:sets[scene]}
