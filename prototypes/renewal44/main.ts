// Neutral review page. Never read or write game preferences.
const el = <T extends HTMLElement = HTMLElement>(id:string) => document.getElementById(id) as T;
const dialog = el<HTMLDialogElement>('preferences'), launcher = el('launcher'), tools = el('tools');
const editor = el('editor'), nav = document.querySelector('nav')!;
const side = new URLSearchParams(location.search).get('entry');
const pinned = side==='A'?0:side==='B'?1:undefined;
const key = 'sw-review-44-v1'+(pinned===undefined?'':'-'+side);
const modes = ['自由悬浮','贴边工具柄'];
const accents = ['#a1e0d1','#a8c7ff','#efbe9f'];
const families = ['"Segoe UI","Microsoft YaHei UI",sans-serif','Georgia,"Songti SC",SimSun,serif'];
const home = () => ({x:.98,y:.81,hidden:false});
const defaults = {font:100,button:100,leading:175,glass:60,accent:0,family:0,mode:0,swipe:true};
const saved = {...defaults};
const anchors=[home(),home()];
const anchor=()=>anchors[saved.mode]!;
let writable = true;
try {
  const last=JSON.parse(localStorage.getItem(key) || '{}');
  for(const name of Object.keys(defaults) as (keyof typeof defaults)[]){
    if(typeof last[name]===typeof defaults[name])Object.assign(saved,{[name]:last[name]});
  }
  saved.mode=pinned??(saved.mode===1?1:0);
  // An older trial only recorded the last-used entry. Keep its position for that entry.
  for(const [i,pos] of anchors.entries()){
    const value=last.anchors?.[i]??(i===saved.mode?last:null);
    if(value?.x>=0&&value.x<=1&&value.y>=0&&value.y<=1){
      Object.assign(pos,{x:Number(value.x),y:Number(value.y),hidden:value.hidden===true});
    }
  }
} catch { writable=false; }
function save(){
  try { localStorage.setItem(key,JSON.stringify({...saved,anchors})); } catch { writable=false; }
}
let draft = {accent:saved.accent,family:saved.family};
const dirty = () => draft.accent!==saved.accent || draft.family!==saved.family;
const paths = [
 'M3 5q4-2 9 1 5-3 9-1v14q-4-2-9 1-5-3-9-1ZM12 6v14',
 'M12 3a9 9 0 1 0 0 18c3 0-1-6 4-6 8 0 6-12-4-12ZM8 9h.3M13 7h.3M17 10h.3M7 14h.3',
 'M12 3a9 9 0 1 0 .1 0ZM12 8v8M8 12h8',
 'M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-8 2v4',
 'M12 3a9 9 0 1 0 .1 0ZM12 7v5l3 2',
 'M3 12Q12 0 21 12 12 24 3 12ZM4 4l16 16',
];
function icon(n:number){
  return '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="'+paths[n]+'"/></svg>';
}
function choice(labels:string[],selected:number,group:string){
  return labels.map((label,i)=>'<button data-'+group+'="'+i+'" aria-pressed="'+(i===selected)+'">'+label+'</button>').join('');
}
const scenery = '<svg aria-hidden="true" class="landscape" viewBox="0 0 480 225"><use href="#coast"/></svg>';
let chapter=0;
function story(){
  return scenery+'<time>'+(chapter?'19:20 · 港口':'18:45 · 海岸')+'</time><h3>'+(chapter?'回程的船':'灯塔下的傍晚')+'</h3><p>'+
    (chapter?'栈桥尽头亮起一排小灯。缆绳轻轻擦过木桩，船上的人向你招了招手。':'最后一班船还没有来。风从海上吹过来，远处的灯塔亮了，光掠过礁石，又转向薄雾里的海面。')+
    '</p><div class="choices"><button>'+(chapter?'沿岸折返':'走向码头')+'</button><button>再等一会儿</button></div>';
}
function renderStory(){
  el('page').innerHTML='<article>'+story()+'</article>';
  for(const a of [document.querySelector('#sample article'),document.querySelector('#inline')]){
    if(a){a.innerHTML=story();a.setAttribute('inert','')}
  }
}
el('page').onclick=e=>{
  const b=(e.target as Element).closest('button');
  if(!b)return;
  if(!b.previousElementSibling){chapter=1-chapter;renderStory();place()}
  else document.querySelector('#page time')!.textContent='暮色渐深 · 潮声渐近';
};
function refresh(){
  const s=document.documentElement.style;
  s.setProperty('--accent',accents[draft.accent]!);
  s.setProperty('--paper',families[draft.family]!);
  s.setProperty('--text',saved.font*.17+'px');
  s.setProperty('--action',saved.button*.16+'px');
  s.setProperty('--leading',String(saved.leading/100));
  s.setProperty('--glass',String(.98-saved.glass*.0026));
  el('status').textContent=dirty()?'正在预览，尚未保存':writable?'更改即时保存 · 仅此试样':'本次预览有效';
  el('apply').hidden=el('cancel').hidden=!dirty();
  el('done').hidden=dirty();
  if(pinned===undefined)el('variants').innerHTML=choice(['A 悬浮','B 贴边'],saved.mode,'mode');
  else el('variants').textContent=(pinned===0?'A · 自由悬浮':'B · 贴边工具柄');
  el('restore').hidden=!anchor().hidden;
  launcher.hidden=anchor().hidden;
  launcher.classList.toggle('edge',!!saved.mode);
  place();
}
type RangeName = 'font'|'button'|'leading'|'glass';
function range(name:RangeName,label:string,min:number,max:number){
  return '<label class="range"><span class="row">'+label+'<output>'+saved[name]+'%</output></span><input type="range" aria-label="'+label+'" data-range="'+name+'" value="'+saved[name]+'" min="'+min+'" max="'+max+'" step="5" style="--pct:'+((saved[name]-min)*100/(max-min))+'%"></label>';
}
let tab=0;
function render(){
  nav.innerHTML=choice(['阅读','外观','工具','恢复'].map((n,i)=>icon(i)+n),tab,'nav');
  const preview='<article id="inline" inert>'+story()+'</article>';
  const colors=['海盐','远山','砂岩'].map((n,i)=>'<i class="swatch" style="background:'+accents[i]+'"></i>'+n);
  editor.innerHTML=[
    '<h2>阅读大小</h2>'+range('font','正文字号',70,150)+range('button','按钮字号',70,150)+range('leading','行距',125,225)+
    '<button data-reset="reading" class="outline">还原阅读大小</button>'+preview,
    '<h2>强调色</h2><div class="pair">'+choice(colors,draft.accent,'accent')+'</div><h2>正文字体</h2><div class="pair">'+
    choice(['系统默认','宋体'],draft.family,'family')+'</div>'+range('glass','玻璃通透度',0,100)+
    '<p>通透度即时生效。颜色与字体需点「应用」。</p><button data-reset="palette" class="outline">预览默认配色与字体</button>'+preview,
    '<h2>快捷入口</h2>'+(pinned===undefined?'<div class="pair">'+choice(modes,saved.mode,'mode')+'</div>':modes[pinned])+'<p>'+
    (saved.mode?'点按打开。沿边上下拖动，拖过中线可换边。':'拖到任意位置，轻点打开工具。双击贴到最近一侧。')+
    '</p>'+(saved.mode?'<label class="swipe"><input type="checkbox" id="swipe" '+(saved.swipe?'checked':'')+'>允许向内轻扫打开</label>':'')+
    '<div class="pair"><button class="outline" data-reset="position">找回入口</button><button class="outline" data-reset="visible">'+(anchor().hidden?'显示入口':'隐藏入口')+'</button></div>',
    '<h2>恢复偏好</h2><p>仅影响本页的预览，保留其他项目的选择。</p><div class="pair"><button class="outline" data-reset="reading">还原阅读大小</button><button class="outline" data-reset="appearance">还原外观</button><button class="outline" data-reset="position">找回入口</button></div>',
  ][tab]!;
  editor.scrollTop=0;
  refresh();
}
editor.oninput=e=>{
  const n=e.target as HTMLInputElement;
  if(n.id==='swipe'){saved.swipe=n.checked;save();return}
  const name=n.dataset.range as RangeName;
  if(!name)return;
  saved[name]=n.valueAsNumber;save();
  n.style.setProperty('--pct',(n.valueAsNumber-Number(n.min))*100/(Number(n.max)-Number(n.min))+'%');
  n.parentElement!.querySelector('output')!.textContent=n.value+'%';
  refresh();
};
function show(i:number){
  hideTools(false);tab=i;render();dialog.showModal();el('close').focus();
}
function hideTools(returnFocus=true){
  tools.hidden=true;launcher.setAttribute('aria-expanded','false');
  if(returnFocus)launcher.focus({preventScroll:true});
}
// Only the neutral scene's own actions are protected. Never move a captured pointer.
function freeSpot(x:number,y:number,w:number,h:number){
  const actions=Array.from(document.querySelectorAll<HTMLElement>('.bar button:not([hidden]), #page .choices button'),b=>b.getBoundingClientRect());
  const clear=(left:number,top:number)=>actions.every(r=>left+w+4<=r.left||left>=r.right+4||top+h+4<=r.top||top>=r.bottom+4);
  if(clear(x,y))return {x,y};
  const spots=actions.flatMap(r=>[{x:r.left-w-5,y},{x:r.right+5,y},{x,y:r.top-h-5},{x,y:r.bottom+5}]);
  const dist=(p:{x:number;y:number})=>Math.hypot(x-p.x,y-p.y);
  return spots.filter(p=>(saved.mode?p.x===x:p.x>=8&&p.x+w<=innerWidth-8)&&p.y>=8&&p.y+h<=innerHeight-8&&clear(p.x,p.y))
    .sort((a,b)=>dist(a)-dist(b))[0]??{x,y};
}
function place(){
  if(launcher.hidden)return;
  const w=launcher.offsetWidth,h=launcher.offsetHeight;
  const pos=anchor();
  let x=saved.mode?(pos.x<.5?0:innerWidth-w):8+pos.x*(innerWidth-w-16);
  let y=8+pos.y*(innerHeight-h-16);
  if(!drag?.moving)({x,y}=freeSpot(x,y,w,h));
  const left=x+w/2<innerWidth/2;
  launcher.classList.toggle('left',left);
  launcher.style.left=x+'px';launcher.style.top=y+'px';
  if(tools.hidden)return;
  tools.className=(saved.mode?'edge ':'')+(left?'left':'');
  const tx=saved.mode?(left?0:innerWidth-tools.offsetWidth):left?x+w+6:x-tools.offsetWidth-6;
  const tw=tools.offsetWidth,th=tools.offsetHeight;
  const mx=saved.mode?tx:Math.max(5,Math.min(tx,innerWidth-tw-5));
  let my=Math.max(10,Math.min(y+(h-th)/2,innerHeight-th-10));
  const buttons=Array.from(el('page').querySelectorAll('.choices button'),b=>b.getBoundingClientRect())
    .filter(b=>mx<b.right&&mx+tw>b.left);
  if(buttons.some(b=>my<b.bottom&&my+th>b.top)){
    const above=Math.min(...buttons.map(b=>b.top))-th-5,below=Math.max(...buttons.map(b=>b.bottom))+5;
    const fits=(top:number)=>top>=6&&top+th<=innerHeight-6&&
      (!saved.mode||(top<=y+h/2&&top+th>=y+h/2));
    if(fits(below))my=below;
    else if(fits(above))my=above;
  }
  tools.style.left=mx+'px';tools.style.top=my+'px';
}
tools.innerHTML=[1,2,0,3].map(i=>'<button data-tool="'+i+'">'+icon([3,0,4,5][i]!)+['入口设置','阅读大小','切换场景','隐藏入口'][i]+'</button>').join('');
function openTools(){
  tools.hidden=false;launcher.setAttribute('aria-expanded','true');place();
  tools.querySelector('button')!.focus({preventScroll:true});
}
let drag:{id:number;x:number;y:number;ix:number;iy:number;bx:number;by:number;moving:boolean}|undefined;
let suppress=false;
launcher.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  suppress=false;
  const box=launcher.getBoundingClientRect();
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,ix:anchor().x,iy:anchor().y,bx:box.left,by:box.top,moving:false};
  launcher.setPointerCapture(e.pointerId);
};
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
// A fast drag can suppress the next native click in Chromium, even with touch-action:none.
// Cancel only the launcher's own pan. Keep taps, activation and page scrolling native.
launcher.addEventListener('touchmove',event=>{
  if(drag?.moving&&event.touches.length===1&&event.cancelable)event.preventDefault();
},{passive:false});
launcher.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moving&&Math.hypot(dx,dy)<6)return;
  drag.moving=suppress=true;hideTools(false);
  anchor().x=saved.mode?(e.clientX<innerWidth/2?0:1):clamp((drag.bx-8+dx)/(innerWidth-launcher.offsetWidth-16));
  anchor().y=clamp((drag.by-8+dy)/(innerHeight-launcher.offsetHeight-16));place();
};
launcher.onpointerup=e=>{
  if(drag?.id!==e.pointerId)return;
  const inward=(e.clientX-drag.x)*(drag.ix<.5?1:-1);
  const gesture=drag;drag=undefined;
  if(!gesture.moving)return;
  if(saved.mode&&(anchor().x<.5)===(gesture.ix<.5)&&inward>=28&&inward>Math.abs(e.clientY-gesture.y)){
    anchor().y=gesture.iy;
    if(saved.swipe)openTools();else place();
  }else {save();place()}
};
launcher.onlostpointercapture=e=>{
  if(drag?.id===e.pointerId){anchor().x=drag.ix;anchor().y=drag.iy;drag=undefined;place()}
};
launcher.onclick=e=>{
  if(e.detail&&suppress)return;
  if(!saved.mode&&e.detail===2){anchor().x=anchor().x<.5?0:1;save();place()}
  if(tools.hidden)openTools();else hideTools();
};
window.addEventListener('resize',place);
window.addEventListener('scrollend',()=>{if(!drag&&tools.hidden)place()});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!tools.hidden){hideTools();e.preventDefault()}
});
document.addEventListener('pointerdown',e=>{
  if(!tools.hidden&&!tools.contains(e.target as Node)&&!launcher.contains(e.target as Node))hideTools(false);
});
document.addEventListener('click',e=>{
  const b=(e.target as Element).closest('button');
  if(!b)return;
  const d=b.dataset;
  if(b.id==='restore'){anchor().hidden=false;save();refresh();launcher.focus();return}
  if(b.id==='settings'){show(0);return}
  if(b.id==='close'||b.id==='done'){dialog.close();return}
  if(d.tool!==undefined){
    hideTools();
    if(Number(d.tool)<2)show(Number(d.tool)===1?0:2);
    else if(d.tool==='2'){chapter=1-chapter;renderStory();place()}
    else {anchor().hidden=true;save();refresh();el('restore').focus()}
    return;
  }
  if(d.nav!==undefined){tab=Number(d.nav);render();nav.querySelectorAll('button')[tab]!.focus();return}
  if(d.mode!==undefined){saved.mode=Number(d.mode);hideTools(false)}
  else if(d.accent!==undefined)draft.accent=Number(d.accent);
  else if(d.family!==undefined)draft.family=Number(d.family);
  else if(b.id==='apply')Object.assign(saved,draft);
  else if(b.id==='cancel')draft={accent:saved.accent,family:saved.family};
  else if(d.reset==='reading')Object.assign(saved,{font:100,button:100,leading:175});
  else if(d.reset==='palette')draft={accent:0,family:0};
  else if(d.reset==='appearance'){draft={accent:0,family:0};Object.assign(saved,draft,{glass:60})}
  else if(d.reset==='position')Object.assign(anchor(),home());
  else if(d.reset==='visible')anchor().hidden=!anchor().hidden;
  else return;
  const top=editor.scrollTop;
  save();render();editor.scrollTop=top;
  if(dialog.open){
    const buttons=Array.from(editor.querySelectorAll('button'));
    (buttons.find(node=>node.textContent===b.textContent)||el('close')).focus({preventScroll:true});
  }else if(d.mode!==undefined)el('variants').querySelectorAll('button')[saved.mode]!.focus();
});
renderStory();render();
if(location.hash==='#settings')show(0);
