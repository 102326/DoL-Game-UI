import {reactive} from 'vue';

// The lab owns this choice. Never translate or overwrite a player's fan/grid/list/drawer preference.
const key='sw-review-44-edge-v1';
const initial=new URLSearchParams(location.search).has('edge');
export const edgeReview=reactive({enabled:initial,swipe:true,positionKey:key+'.position'});
try{
 const prefs=JSON.parse(localStorage.getItem(key)??'null');
 if(typeof prefs?.enabled==='boolean')edgeReview.enabled=prefs.enabled;
 if(typeof prefs?.swipe==='boolean')edgeReview.swipe=prefs.swipe;
}catch{/* local preview only */}
export function selectEdge(field:'enabled'|'swipe',event:Event){
 const input=event.target;
 if(!(input instanceof HTMLInputElement))return;
 edgeReview[field]=input.checked;
 try{localStorage.setItem(key,JSON.stringify({enabled:edgeReview.enabled,swipe:edgeReview.swipe}))}catch{/* current preview only */}
 if(field==='enabled')document.dispatchEvent(new Event('dol-floating-change'));
}
