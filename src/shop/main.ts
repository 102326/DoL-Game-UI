import {createPagePreferences,type PagePreferences} from '../theme/page-preferences';
import {adaptiveViewport} from '../ui/adaptive-viewport';
import {layoutAnchor} from './layout-anchor';
import {visualScope} from '../ui/visual-scope';
import {isOpenSelectEscape} from '../ui/native-select';
import {isolate,mountUI,unmountUI,restoreNative} from '../runtime/presentation';
import {createApp,reactive,type App} from 'vue';
import Toolbar from './Toolbar.vue';
import {createShopSource,purchaseControl,type ShopFacts} from './source';
import './style.css';
import {purchaseWitness,purchaseResult} from './transaction';
import {isMasterEnabled} from '../runtime/master';
import type {NativeEventsHost} from '../runtime/sugarcube';
import type {Host,Participant,Binding,MountHandle} from '../../framework/contracts';
export interface ShopFramework {host:Host;owner:Participant}
// The native filter redraw focuses its replacement before our layout pass runs.
// A normal DOM insertion would blur it again and dismiss the on-screen keyboard.
function moveFocusedSubtree(node:Node,target:HTMLElement,before:Node|null):boolean{
 const focused=node.ownerDocument?.activeElement;
 if(!(focused instanceof HTMLElement)||!node.contains(focused)||!target.isConnected)return false;
 if('moveBefore' in target&&typeof target.moveBefore==='function'){
  target.moveBefore(node,before);
 }else{
  target.insertBefore(node,before);
  if(focused.isConnected&&document.activeElement===document.body)focused.focus({preventScroll:true});
 }
 return true;
}
type Runtime=NativeEventsHost & {SugarCube?:{
 State?:{passage?:string;variables?:Record<string,unknown> & {shopClothingFilter?:{gender?:{female:boolean;male:boolean;neutral:boolean};active?:boolean}}};
 Wikifier?:new(output:HTMLElement|null,source:string)=>unknown;
}};
export function startShop(root:Runtime,framework?:ShopFramework,pagePrefs:PagePreferences=createPagePreferences(root)){
 const scope=visualScope();const enabled=()=>pagePrefs.get('shop');
 let shop:HTMLElement|null=null,host:HTMLElement|null=null,app:App|undefined,frameworkBinding:Binding|undefined,frameworkMount:Readonly<MountHandle>|undefined;
 let browseTools:HTMLElement|null=null;
 let backdrop:HTMLButtonElement|null=null;
 let entry:HTMLElement|null=null;
 const entryBreaks=new Set<HTMLElement>();
 const defaultKey='DoLGameUI.shop.defaultGender';const defaultValues=['game','female','male','female-only','male-only','all'];
 let defaultGender='game';try{const saved=root.localStorage.getItem(defaultKey);if(saved&&defaultValues.includes(saved))defaultGender=saved}catch{/* Session preference. */}
 const entered=new WeakSet<HTMLElement>();
 let list:HTMLElement|null=null,details:HTMLElement|null=null,catalog:HTMLElement|null=null,header:HTMLElement|null=null,detailBody:HTMLElement|null=null,footer:HTMLElement|null=null,close:HTMLButtonElement|null=null;
 // Keep native nodes and their handlers. Anchors allow exact-order restoration.
 const labels=new Map<HTMLElement,string|null>();
 const restoredScroll=new WeakMap<HTMLElement,number>();
 const moves=new Map<Node,Comment>();const owned=new Set<HTMLElement>();
 let scrollTop=0,focusReturn:HTMLElement|null=null,source:ReturnType<typeof createShopSource>|undefined;
 let releaseResize:(()=>void)|undefined,transactionCheck:(()=>void)|undefined,quantityCheck:(()=>void)|undefined;
 const state=reactive({hasDetails:false,isEntry:false,open:false,narrow:false,compact:false,categoriesOpen:false,selectedTitle:'',transactionStatus:'' as ''|'pending'|'confirmed'|'unknown',transactionMessage:'',defaultGender,message:''});const counts={mounts:0,scans:0,fastPaths:0};
 function current(){const passage=shop?.closest<HTMLElement>('.passage');return scope.active()&&(!frameworkBinding||frameworkBinding.isCurrent())&&!!shop?.isConnected&&!!passage&&!passage.classList.contains('passage-out')&&document.querySelector('#passages .passage:not(.passage-out)')===passage&&(!root.SugarCube?.State?.passage||root.SugarCube.State.passage===passage.dataset.passage)}
 function facts():ShopFacts{const variables=root.SugarCube?.State?.variables;const clothes=(root as unknown as {setup?:{clothes?:Record<string,unknown[]>}}).setup?.clothes;return {variables,definition:clothes?.[String(variables?.clothingShopSlot)]?.[Number(variables?.clothes_choice)]}}
 let detailPopover:HTMLElement|undefined,popoverUnavailable=false;
 function detailToggle(){if(scope.active()&&detailPopover&&!detailPopover.matches(':popover-open')&&state.open)toggle(false)}
 function releasePopover(){const node=detailPopover;detailPopover=undefined;if(!node)return;node.removeEventListener('toggle',detailToggle);if(node.getAttribute('popover')!=='manual')return;try{if(node.matches(':popover-open'))node.hidePopover()}catch{/* Unsupported or already detached: removing our attribute still retires the top layer. */}finally{if(node.getAttribute('popover')==='manual')node.removeAttribute('popover')}}
 function syncBackdrop(){
  const open=state.narrow&&state.open&&state.hasDetails;
  const entering=open&&backdrop?.hidden;
  if(backdrop)backdrop.hidden=!open;
  if(detailPopover&&(detailPopover!==details||!state.narrow))releasePopover();
  const capable=!!details&&typeof details.showPopover==='function'&&!popoverUnavailable&&(!details.hasAttribute('popover')||details===detailPopover);
  if(detailPopover&&!capable)releasePopover();
  if(capable&&details&&(!details.hasAttribute('popover')||details===detailPopover)){
   try{if(state.narrow){if(!detailPopover){detailPopover=details;details.setAttribute('popover','manual');details.addEventListener('toggle',detailToggle)}if(open&&!details.matches(':popover-open'))details.showPopover();else if(!open&&details.matches(':popover-open'))details.hidePopover()}}
   catch{popoverUnavailable=true;releasePopover()}
  }
  shop?.classList.toggle('dgshop-fixed-details',open&&(!capable||popoverUnavailable));
  // A manual popover does not move focus. Preserve an editor on resize/reconciliation.
  if(entering&&!details?.contains(document.activeElement)&&
    (document.activeElement===document.body||catalog?.contains(document.activeElement)))close?.focus({preventScroll:true});
 }
 let viewport:ReturnType<typeof adaptiveViewport>|undefined;
 let settledListAnchor:ReturnType<typeof layoutAnchor>;
 let lastClientWidth=0,lastViewportWidth=0,lastScale=0;
 function recordListPosition(event:Event){
  const scroller=event.target;
  if(!catalog?.isConnected||!shop||(scroller!==document&&!(scroller instanceof Element&&scroller.contains(catalog))))return;
  // A viewport change can also dispatch scrollend before the new layout is applied.
  if(shop.clientWidth!==lastClientWidth||innerWidth!==lastViewportWidth)return;
  const bounds=catalog.getBoundingClientRect();
  settledListAnchor=bounds.bottom>0&&bounds.top<innerHeight?layoutAnchor(catalog,'.clothing-item'):undefined;
 }
 function resizeLayout(){
  if(!shop||!viewport)return;
  const style=getComputedStyle(shop),clientWidth=shop.clientWidth,width=clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
  if(!(width>0))return;
  const scale=Math.max(1,parseFloat(style.getPropertyValue('--dgu-font-scale'))||1);
  const {short,visual,inset}=viewport.measure(width);
  const narrow=width<660*scale,changed=narrow!==state.narrow||short!==shop.classList.contains('dgshop-short');
  if(narrow===state.narrow&&(clientWidth!==lastClientWidth||innerWidth!==lastViewportWidth||scale!==lastScale))settledListAnchor=undefined;
  lastClientWidth=clientWidth;lastViewportWidth=innerWidth;lastScale=scale;
  const focused=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const detailFocus=focused&&details?.contains(focused)?focused:null;
  // A width change can rewrap the old layout before ResizeObserver gets a turn.
  const restoreList=changed&&(narrow!==state.narrow&&settledListAnchor?.isCurrent()
   ?settledListAnchor:layoutAnchor(catalog,'.clothing-item'));
  const restoreDetail=changed&&layoutAnchor(details,'.dgshop-detail-body > *,.dgshop-purchase a,.dgshop-purchase button',detailFocus);
  if(changed&&detailFocus&&state.hasDetails)state.open=true;
  state.narrow=narrow;state.compact=width<=480*scale;
  shop.classList.toggle('dgshop-narrow',narrow);shop.classList.toggle('dgshop-short',short);
  shop.classList.toggle('dgshop-compact',state.compact);
  shop.style.setProperty('--dgshop-visual-height',visual+'px');shop.style.setProperty('--dgshop-ime-inset',inset+'px');
  details?.classList.toggle('dgshop-detail-open',state.open&&state.hasDetails);
  syncBackdrop();
  if(changed){
   settledListAnchor=undefined;
   if(restoreList)restoreList.restore();
   if(restoreDetail)restoreDetail.restore();
   if(detailFocus&&detailFocus!==document.activeElement){
    const target=detailFocus.getClientRects().length?detailFocus:details?.querySelector<HTMLElement>('.buy-buttons a,.try-button,button:not(.dgshop-close-detail)');
    target?.focus({preventScroll:true});
   }
   if(catalog&&!narrow){scrollTop=catalog.scrollTop;restoredScroll.set(catalog,scrollTop)}
  }
 }
 function toggleCategories(){state.categoriesOpen=!state.categoriesOpen;shop?.classList.toggle('dgshop-categories-open',state.categoriesOpen)}
 function scheduleResize(){scope.frame(resizeLayout)}
 function box(className:string,parent:HTMLElement){const el=document.createElement('div');el.className=className;parent.append(el);owned.add(el);return el}
 function move(node:Node,target:HTMLElement){
  if(node.parentNode===target)return;
  if(!moves.has(node)){
   const anchor=document.createComment('shop-ui-position');
   node.parentNode?.insertBefore(anchor,node);
   moves.set(node,anchor);
  }
  if(!moveFocusedSubtree(node,target,null))target.append(node);
 }
 function restorePosition(node:Node,anchor:Comment){
  const target=anchor.isConnected?anchor.parentElement:shop;
  if(node.isConnected&&target&&!node.contains(target)&&moveFocusedSubtree(node,target,anchor.isConnected?anchor:null))anchor.remove();
  else restoreNative(node,anchor,shop);
 }
 function restore(){settledListAnchor=undefined;releasePopover();shop?.classList.remove('dgshop-fixed-details');for(const [el,title] of labels){if(title===null)el.removeAttribute('title');else el.title=title}labels.clear();for(const [node,anchor] of moves){restorePosition(node,anchor)}moves.clear();for(const el of owned){el.remove()}owned.clear();details?.classList.remove('dgshop-detail-open');list?.classList.remove('dgshop-layout');shop?.querySelectorAll('.dgshop-selected').forEach(e=>e.classList.remove('dgshop-selected'));list=null;details=null;catalog=null;browseTools=null;header=null;detailBody=null;footer=null;close=null}
 function clearEntry(){for(const el of entryBreaks)el.classList.remove('dgshop-entry-gap');entryBreaks.clear();entry=null;shop?.classList.remove('dgshop-entry')}
 function release(){transactionCheck?.();transactionCheck=undefined;quantityCheck?.();quantityCheck=undefined;const owned=frameworkMount;frameworkMount=undefined;frameworkBinding=undefined;viewport?.dispose();viewport=undefined;shop?.style.removeProperty('--dgshop-visual-height');shop?.style.removeProperty('--dgshop-ime-inset');releaseResize?.();releaseResize=undefined;scope.cancelFrame(resizeLayout);source?.destroy();source=undefined;clearEntry();unmountUI(app);app=undefined;restore();owned?.dispose();host?.remove();host=null;shop?.classList.remove('dgshop-content','dgshop-narrow','dgshop-short','dgshop-has-details','dgshop-categories-open','dgshop-compact');state.hasDetails=false;state.open=false;state.categoriesOpen=false;state.selectedTitle='';state.transactionStatus='';state.transactionMessage='';scrollTop=0;focusReturn=null;popoverUnavailable=false}
 function arrangeEntry(){
  if(entry?.isConnected)return;
  if(!shop)return;
  // Match native category icons, not translated labels or unrelated Mod links.
  const pairs:[HTMLImageElement,HTMLAnchorElement][]=[];
  for(const icon of shop.querySelectorAll<HTMLImageElement>(':scope > img.icon')){
   if(!/\/ui\/clothes\/categories\/[^/]+\.png(?:\?.*)?$/.test(icon.getAttribute('ml-src')??icon.getAttribute('src')??''))continue;
   let next:ChildNode|null=icon.nextSibling;
   while(next?.nodeType===Node.TEXT_NODE&&!next.textContent?.trim())next=next.nextSibling;
   if(next instanceof HTMLAnchorElement&&next.matches('.link-internal'))pairs.push([icon,next]);
  }
  const first=pairs[0];if(!first)return;
  entry=box('dgshop-entry-categories',shop);first[0].before(entry);shop.classList.add('dgshop-entry');
  let gap=shop.querySelector(':scope > #warmth-description')?.nextSibling;
  while(gap&&(gap instanceof HTMLBRElement||(gap.nodeType===Node.TEXT_NODE&&!gap.textContent?.trim()))){
   if(gap instanceof HTMLBRElement){gap.classList.add('dgshop-entry-gap');entryBreaks.add(gap)}gap=gap.nextSibling;
  }
  for(const [icon,link]of pairs){
   // Suppress only empty separators immediately following a recognized category.
   let next:ChildNode|null=link.nextSibling;
   while(next&&(next instanceof HTMLBRElement||(next.nodeType===Node.TEXT_NODE&&!next.textContent?.trim()))){
    if(next instanceof HTMLBRElement){next.classList.add('dgshop-entry-gap');entryBreaks.add(next)}next=next.nextSibling;
   }
   const row=box('dgshop-entry-category',entry);move(icon,row);move(link,row);
  }
 }
 function setDetailOpen(open:boolean){state.open=open;details?.classList.toggle('dgshop-detail-open',open);syncBackdrop()}
 function toggle(open=!state.open){setDetailOpen(open);if(!open){const target=focusReturn?.isConnected?focusReturn:catalog?.querySelector<HTMLElement>('.dgshop-selected a')??host?.querySelector<HTMLElement>('button');target?.focus({preventScroll:true})}else if(open&&state.narrow)close?.focus({preventScroll:true})}
 let failed=false;
 function recover(){failed=true;release();observe();document.dispatchEvent(new Event('dol-ui-shop-change'))}
 function refresh(){isolate('shop',update,recover)}
 function update(){
  settledListAnchor=undefined;
  if(!scope.active())return;observer.disconnect();
  const binding=framework?.host.binding();
  if(framework&&!binding?.isCurrent()){if(host)release();observe();return}
  const next=document.querySelector<HTMLElement>('.passage #clothingShop-div');
  if(next!==shop){release();shop=next}
  if(!isMasterEnabled()||!enabled()||failed||!shop){if(shop&&!isMasterEnabled())entered.add(shop);if(host)release();observe();return}
  if(shop.querySelectorAll('#clothes-list').length>1||shop.querySelectorAll('.clothing-details').length>1){release();observe();return}
  if(!host?.isConnected){host=document.createElement('div');host.className='dgshop-host';shop.before(host);shop.classList.add('dgshop-content');source=createShopSource(shop,current,facts);viewport=adaptiveViewport(shop,()=>scope.frame(resizeLayout));resizeLayout();if(typeof ResizeObserver!=='undefined'){const observed=shop,resize=new ResizeObserver(()=>{if(shop===observed&&host?.isConnected)scheduleResize()});releaseResize=scope.own(()=>resize.disconnect());resize.observe(shop)}
   const mountApp=(parent:HTMLElement)=>{app=createApp(Toolbar,{state,toggle:()=>toggle(),toggleCategories,setDefaultGender});mountUI(app,parent,recover);counts.mounts++};
   if(framework){frameworkBinding=binding;const mountBinding=binding;frameworkMount=framework.owner.mount({id:'shop',parent:host,lifetime:'passage',setup(context){context.onCleanup(()=>{if(frameworkBinding===mountBinding)release()});mountApp(context.element)}})}else mountApp(host);
  }
  counts.scans++;
  // Native replacements may have discarded the old catalog or detail body.
  for(const [node,anchor] of moves)if(!node.isConnected)moves.delete(node);
  for(const el of owned)if(!el.isConnected)owned.delete(el);
  const context=source!.context(),nextList=context.list,nextDetails=context.details;
  state.isEntry=!nextList;
  if(!nextList||!nextDetails){if(list){clearEntry();restore()}state.hasDetails=false;arrangeEntry();observe();return}
  if(entry){clearEntry();restore()}
  if(!entered.has(shop)){
   entered.add(shop);
   if(state.defaultGender!=='game'){
    const enteredShop=shop;
    // Native linkifyDivs queues ready callbacks. Refresh after them to avoid double binding.
    root.jQuery!(()=>{if(!scope.active()||!isMasterEnabled()||!enabled()||shop!==enteredShop||!enteredShop.isConnected)return;observer.disconnect();applyDefaultGender();schedule()});
   }
  }
  if(nextList!==list||!catalog?.isConnected){
   list=nextList;list.classList.add('dgshop-layout');header=box('dgshop-native-header',list);catalog=box('dgshop-catalog',list);browseTools=box('dgshop-browse-tools',list);
   const scroller=catalog;
   scroller.addEventListener('scroll',()=>{if(scroller===catalog&&scroller.isConnected&&scroller.scrollTop!==restoredScroll.get(scroller)){scrollTop=scroller.scrollTop;restoredScroll.set(scroller,scrollTop)}},{passive:true});
  }
  // Move only within the original #clothes-list. Global IDs and native descendants survive.
  for(const node of [...list!.childNodes]){
   if(node===nextDetails||owned.has(node as HTMLElement)||node.nodeType===Node.COMMENT_NODE)continue;
   if(node instanceof HTMLElement&&node.matches('#shopCategories,.optionsBar,#shop-list-pages,#shop-pagination'))move(node,node.matches('#shopCategories,.optionsBar')?browseTools!:catalog!);
   else move(node,header!);
  }
  details=nextDetails;
  if(!backdrop?.isConnected){backdrop=document.createElement('button');backdrop.type='button';backdrop.className='dgshop-detail-backdrop';backdrop.setAttribute('aria-label','关闭商品详情');backdrop.tabIndex=-1;backdrop.hidden=true;backdrop.addEventListener('click',()=>toggle(false));document.body.append(backdrop);owned.add(backdrop)}
  if(!detailBody?.isConnected||detailBody.parentElement!==details){
   detailBody=box('dgshop-detail-body',details);footer=box('dgshop-purchase',details);
   close=document.createElement('button');close.type='button';close.className='dgshop-close-detail';close.textContent='返回商品列表';close.addEventListener('click',()=>toggle(false));details.prepend(close);owned.add(close);
  }
  for(const node of [...details.childNodes]){
   if(owned.has(node as HTMLElement)||node.nodeType===Node.COMMENT_NODE)continue;
   move(node,node instanceof HTMLElement&&node.matches('.buy-buttons,.try-buttons')?footer!:detailBody!);
  }
  for(const el of details.querySelectorAll<HTMLElement>('.colour-button'))if(!labels.has(el)){labels.set(el,el.getAttribute('title'));el.title=el.textContent?.trim()??''}
  for(const el of labels.keys())if(!el.isConnected)labels.delete(el);
  source!.reconcileSelection();
  const projection=source!.read();state.hasDetails=projection?.hasDetails??false;state.selectedTitle=projection?.selected?.title??'';shop.classList.toggle('dgshop-has-details',state.hasDetails);
  footer!.hidden=!footer!.querySelector('.buy-buttons,.try-buttons');
  details.classList.toggle('dgshop-detail-open',state.open&&state.hasDetails);
  syncBackdrop();
  // Catalog replacement after purchase/search must not jump back to the page top.
  // Native pages arrive incrementally: a temporary clamp must not erase the saved position.
  if(!state.narrow){catalog!.scrollTop=scrollTop;restoredScroll.set(catalog!,catalog!.scrollTop)}
  updateSelected(catalog!.querySelectorAll<HTMLElement>('.clothing-item'));
  observe();
 }
 function applyDefaultGender(){
  if(!isMasterEnabled()||!enabled()||state.defaultGender==='game'||!shop?.querySelector('#clothes-list'))return false;
  const engine=root.SugarCube;const filter=engine?.State?.variables?.shopClothingFilter;
  if(!filter?.gender||typeof engine?.Wikifier!=='function')return false;
  filter.gender.female=state.defaultGender!=='male'&&state.defaultGender!=='male-only';filter.gender.male=state.defaultGender!=='female'&&state.defaultGender!=='female-only';filter.gender.neutral=state.defaultGender!=='female-only'&&state.defaultGender!=='male-only';filter.active=true;
  new engine.Wikifier(null,'<<updateclotheslist>>');return true;
 }
 function setDefaultGender(value:string){
  if(!defaultValues.includes(value))return;
  state.defaultGender=value;try{root.localStorage.setItem(defaultKey,value)}catch{/* Session preference. */}
  state.message=value==='game'?'已取消进店默认，下次进入沿用游戏规则。':'已保存进店默认；店内可用漏斗临时调整。';
  observer.disconnect();applyDefaultGender();schedule();
 }
 function observe(){if(shop)observer.observe(shop,{childList:true,subtree:true})}
 function schedule(){scope.frame(refresh)}
 function updateSelected(items:Iterable<HTMLElement>){for(const item of items)item.classList.toggle('dgshop-selected',source?.selectedItem(item)??false)}
 function fastPath(records:MutationRecord[]){
  const pages=catalog?.querySelector<HTMLElement>('#shop-list-pages');
  if(!pages?.isConnected||!catalog?.isConnected||!list?.isConnected||!records.length)return false;
  // Native hotkey numbering rewrites only text nodes on links after each page is appended.
  // It does not alter the layout nodes or handlers that this adapter manages.
  const isNumberingText=(record:MutationRecord)=>record.target instanceof Element
   &&record.target.matches('a.link-internal.macro-link,button.link-internal.macro-button')
   &&[...record.addedNodes,...record.removedNodes].every(node=>node.nodeType===Node.TEXT_NODE);
  if(records.some(record=>record.type!=='childList'||!(pages.contains(record.target)||isNumberingText(record))))return false;
  const items=new Set<HTMLElement>();
  for(const record of records){
   const target=record.target instanceof Element?record.target:null;
   const parentItem=target?.closest<HTMLElement>('.clothing-item');
   if(parentItem&&catalog.contains(parentItem))items.add(parentItem);
   for(const node of record.addedNodes){
    if(!(node instanceof Element))continue;
    if(node.matches('.clothing-item'))items.add(node as HTMLElement);
    node.querySelectorAll<HTMLElement>('.clothing-item').forEach(item=>items.add(item));
   }
  }
  updateSelected(items);counts.fastPaths++;return true;
 }
 function click(event:Event){if(!isMasterEnabled()||!enabled()||failed||!shop?.contains(event.target as Node)||!(event.target instanceof Element))return;
  const original=purchaseControl(event.target as Element),purchase=original?.matches('#buy-send-home .buy-button-inner.buy-multiple a.link-internal')?original:null;
  if(framework&&purchase&&(state.transactionStatus==='pending'||state.transactionStatus==='unknown')){event.preventDefault();event.stopImmediatePropagation();state.transactionMessage='上一笔结果仍未确认。请先核对原版界面，不要重复购买。';return}
  const validity=isolate('shop binding',()=>source?.guard(event.target as Element),recover);
  if(validity===undefined||validity==='stale'||!current()){event.preventDefault();event.stopImmediatePropagation();state.message='商品、配色或报价已变化，本次未操作。请重新选择商品；结果未知时不要重复购买。';schedule();return}
  if(framework&&purchase&&validity==='valid'){
   const costOf=(root as unknown as {getClothingCost?:(item:unknown,slot:string)=>number}).getClothingCost;
   const witness=purchaseWitness(purchase,facts(),costOf);
   if(!witness){state.transactionStatus='';state.transactionMessage='此购买沿用原版结果显示，本界面不额外确认。'}
   else{state.transactionStatus='pending';state.transactionMessage='已交给原版购买，正在核对金钱和衣柜。';
    const scene=shop;
    // A browser may checkpoint microtasks between capture and native bubbling handlers.
    transactionCheck=scope.timeout(()=>{transactionCheck=undefined;if(!scope.active()||shop!==scene||!current())return;state.transactionStatus=purchaseResult(witness,facts(),current());state.transactionMessage=state.transactionStatus==='confirmed'?`已核对：原版已扣款，衣柜新增 ${witness.amount} 件。`:'原操作结果未能确认，请先核对原版界面，不要重复购买。';schedule()},0);
   }
  }
  const target=event.target.closest<HTMLElement>('.clothing-item,.category-tab,.btn-pagination');if(!target)return;
  state.message='';if(state.transactionStatus==='confirmed'){state.transactionStatus='';state.transactionMessage=''}
  if(target.matches('.clothing-item')){source?.select(target);focusReturn=target.querySelector('a');state.open=true;}else{scrollTop=0;source?.clearSelection();state.open=false}
  schedule();
 }
 function quantity(event:Event){const input=event.target;if(!(input instanceof HTMLInputElement)||!input.matches('#buy-multiple-slider input[type=range]')||!shop?.contains(input)||!current())return;quantityCheck?.();quantityCheck=scope.timeout(()=>{quantityCheck=undefined;isolate('shop quantity quote',()=>source?.quantityChanged(input),recover)},0)}
 function detailKey(event:KeyboardEvent){
  if(event.key==='Tab'&&state.narrow&&state.open&&state.hasDetails&&details?.contains(document.activeElement)&&
    !event.defaultPrevented&&!event.isComposing&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&current()){
   const stops=[...details.querySelectorAll<HTMLElement>('button,a[href],input,select,textarea,[tabindex],[contenteditable="true"]')]
    .filter(node=>node.tabIndex>=0&&!node.matches(':disabled')&&!node.closest('[inert]')&&node.getClientRects().length&&getComputedStyle(node).visibility==='visible');
   const start=stops[0],end=stops.at(-1);
   if(start&&end&&document.activeElement===(event.shiftKey?start:end)){
    event.preventDefault();(event.shiftKey?end:start).focus();
   }
   return;
  }
  // Leave composition cancellation and shortcuts to the editor that owns them.
  if(event.key!=='Escape'||event.defaultPrevented||event.isComposing||event.keyCode===229||
     event.ctrlKey||event.altKey||event.shiftKey||event.metaKey)return;
  if(state.open&&!isOpenSelectEscape(event)&&!document.querySelector('dialog[open],#customOverlay:not(.hidden)')&&!shop?.querySelector('.no-click-overlay:not(.hidden)'))toggle(false);
 }
 const observer=new MutationObserver(records=>{if(!isolate('shop mutation',()=>fastPath(records),recover))schedule()});
 const discovery=new MutationObserver(()=>{if(document.querySelector('.passage #clothingShop-div')!==shop)schedule()});
 function setEnabled(value:boolean){if(!scope.active())return;failed=false;pagePrefs.set('shop',!!value);refresh();document.dispatchEvent(new Event('dol-ui-shop-change'))}
 document.addEventListener('input',quantity,true);document.addEventListener('change',quantity,true);document.addEventListener('click',click,true);document.addEventListener('keydown',detailKey);discovery.observe(document.body,{childList:true,subtree:true});refresh();

 const updatePhoneLayout=()=>{if(host?.isConnected)scheduleResize()};
 document.addEventListener('dol-ui-font-scale-change',updatePhoneLayout);
 document.addEventListener('scrollend',recordListPosition,true);
 scope.own(()=>document.removeEventListener('scrollend',recordListPosition,true));
 scope.own(()=>document.removeEventListener('dol-ui-font-scale-change',updatePhoneLayout));
 scope.own(()=>observer.disconnect());scope.own(()=>discovery.disconnect());
 return {getDefaultGender:()=>state.defaultGender,setDefaultGender,getEnabled:()=>enabled()&&!failed,setEnabled,refresh,getLifecycleCounts:()=>({...counts}),destroy(){scope.dispose();document.removeEventListener('input',quantity,true);document.removeEventListener('change',quantity,true);document.removeEventListener('click',click,true);document.removeEventListener('keydown',detailKey);release();shop=null}};
}
