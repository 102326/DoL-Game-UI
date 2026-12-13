export {};
// Neutral native-shaped inputs for the real UI shop adapter. No game state or network.
const names=['海岸短袖','灯塔夹克','条纹套头衫','海风风衣','帆布外套','码头衬衣','落日短袖','云杉夹克','细纹套头衫','深蓝风衣','薄雾外套','亚麻衬衣'];
const tones=['#628a9f','#bb825c','#749687','#9182a7'];
const colors=['海蓝','陶棕','松绿','暮紫'];
const list=document.getElementById('shop-list-pages')!;
const panel=document.querySelector<HTMLElement>('.clothing-details')!;
const search=document.querySelector<HTMLInputElement>('#textbox--shopnamefiltertextbox')!;
const status=document.getElementById('shop-message')!;
function garment(index:number,color:number){
 const coat=index%2===1,stripe=index%3===2;
 return `<svg viewBox="0 0 100 100" aria-hidden="true" fill="${tones[color]}">
  <path d="M37 12Q50 18 63 12L78 19L${coat?'94 74L80 80L71 47':'95 42L77 52L70 42'} L72 89H28L30 42L${coat?'20 80L6 74':'23 52L5 42'} 22 19Z"/>
  <path d="M36 12Q50 38 64 12Q50 17 36 12" fill="#141e2b88"/>
  <path d="M28 87H72M30 42L25 28M70 42L75 28" fill="none" stroke="#0003" stroke-width="3"/>
  ${stripe?'<path stroke="#fffc" stroke-width="4" d="M30 51h40M29 61h42M29 71h42"/>':''}
  ${coat?'<path d="M50 24V88M33 64h11m12 0h11" stroke="#18242b99" stroke-width="2"/><path fill="#ffffff33" d="M30 15L38 9L50 23L39 32ZM70 15L62 9L50 23L61 32Z"/>':'<path d="M56 38h10v9l-5 3-5-3z" fill="#fff2"/>'}
 </svg>`;
}
function price(i:number){return '£'+[18,42,24,56,38,28][i%6]}
function actions(index:number){
 const controls=panel.querySelector('.buy-buttons')!;
 controls.innerHTML='<button class="link-internal" data-preview>试穿</button><button class="link-internal" data-order '+(index===4?'disabled':'')+'>购买 · '+price(index)+'</button>';
}
function select(i:number){
 const color=i%4;
 panel.querySelector('.review-description')!.innerHTML=`
  <div class="review-garment">${garment(i,color)}</div>
  <h3>${names[i]}</h3>
  <p>配色 · <span data-color-name>${colors[color]}</span></p>
  <div class="clothing-colours-div" role="group" aria-label="服装颜色">${colors.map((name,j)=>`<button class="colour-button" aria-label="${name}" data-color="${j}" aria-pressed="${j===color}" style="--fabric:${tones[j]}">${name}</button>`).join('')}</div>
  <p class="review-response" role="status">${i===4?'暂时缺货，可试穿其他配色。':''}</p>`;
 actions(i);
 panel.dataset.item=String(i);
}
for(const [i,name] of names.entries()){
 const row=document.createElement('div');row.className='clothing-item';
 row.innerHTML=`<span class="clothing-name"><a class="link-internal" href="#piece-${i}">${garment(i,i%4)}<span>${name}</span><span class="clothing-price">${i===4?'缺货':price(i)}</span></a></span>`;
 row.addEventListener('click',e=>{e.preventDefault();select(i)});
 list.append(row);
}
search.addEventListener('input',()=>{
 const query=search.value.trim();
 for(const [i,row] of [...list.children].entries())row.toggleAttribute('hidden',!names[i]!.includes(query));
 status.textContent=list.querySelector(':not([hidden]).clothing-item')?'':'没有匹配的服装，请换一个关键词。';
});
panel.addEventListener('click',e=>{
 const b=e.target instanceof Element?e.target.closest('button'):null;
 if(!b||b.disabled)return;
 const i=Number(panel.dataset.item);
 const response=panel.querySelector('.review-response');
 if(!response)return;
 if(b.hasAttribute('data-color')){
  const color=Number(b.dataset.color);
  panel.querySelectorAll('[data-color]').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));
  panel.querySelector('[data-color-name]')!.textContent=colors[color]!;
  panel.querySelector('.review-garment')!.innerHTML=garment(i,color);
  response.textContent=i===4?'暂时缺货，可试穿其他配色。':'';
  actions(i);
 }else if(b.matches('[data-preview],[data-order]')){
  const kind=b.hasAttribute('data-preview')?'试穿':'模拟购买';
  response.textContent=kind+' · '+panel.querySelector('[data-color-name]')!.textContent+names[i];
  panel.dataset.actions=String(Number(panel.dataset.actions??0)+1);
  actions(i);
  panel.querySelector<HTMLElement>(b.hasAttribute('data-preview')?'[data-preview]':'[data-order]')!.focus();
 }
});
