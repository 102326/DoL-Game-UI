declare const sources:Record<string,string>
const emit=(data:unknown)=>console.log('SW41 '+JSON.stringify(data))
async function main(){
 const sequence=['solid','vue','solid','vue','vue','solid']
 for(const [index,name] of sequence.entries()){
 const frame=document.createElement('iframe')
 frame.name=index<2?'gate':'batch'
 const loaded=new Promise<void>(resolve=>frame.onload=()=>resolve())
 frame.srcdoc=sources[name]
 document.body.append(frame)
 await loaded
 const w=frame.contentWindow as any
 if(!w.trial)throw Error('not initialized '+name)
 const record=await w.trial()
 emit({index,name,...record})
 frame.remove()
 await new Promise(resolve=>setTimeout(resolve,350))
 }
 document.body.textContent='完成 · 可以关闭'
 emit({done:true})
}
emit({start:true,width:innerWidth,height:innerHeight,dpr:devicePixelRatio,chrome:navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0]})
main().catch(e=>{emit({error:String(e).slice(0,140)});document.body.textContent='检查停止'})
