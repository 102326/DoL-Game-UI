import {build} from 'esbuild'
import {readFile,writeFile,mkdir} from 'node:fs/promises'

const out='../../../tests/artifacts/renewal44/graphics'
await mkdir(out,{recursive:true})
// Leave the product files untouched. Feed the same snapshot to all three
// renderers and open up the existing moon textures to the two shaders.
const bundle=await build({
  entryPoints:['main.ts'],bundle:true,write:false,minify:true,legalComments:'inline',
  outfile:'preview.js',loader:{'.svg':'dataurl','.png':'dataurl','.frag':'text'},
  plugins:[{name:'comparison-inputs',setup(b){
    b.onLoad({filter:/(wet-glass|blood-moon)\.ts$/},async({path})=>{
      let contents=await readFile(path,'utf8')
      function replace(from:string,to:string){
        if(!contents.includes(from))throw Error('Check source change: '+from)
        contents=contents.replace(from,to)
      }
      if(path.endsWith('wet-glass.ts')){
        replace('model=rainModel(0x27fa29,naturalTrails,runoff)','model={resize(){},step(){},snapshot(){return globalThis.__rainInput}}')
      }else{
        replace('Math.max(32,Math.min(76,w*.085,h*.095))','113')
        replace('x=w*.73,y=Math.max(r+15,Math.min(119,h*.16))','x=480,y=216')
        replace('return{draw,snapshot:', 'return{moon,far,near,draw,snapshot:')
      }
      return {contents,loader:'ts'}
    })
  }}]
})
const asset=(type:string)=>bundle.outputFiles.find(f=>f.path.endsWith(type))!.text
const html=(await readFile('index.html','utf8')).replace('/*WEATHER*/',()=>asset('.css'))
  .replace('/*APP*/',()=>asset('.js').replace(/<\/script/gi,'<\\/script'))
const license=await readFile('node_modules/pixi.js/LICENSE','utf8')
await writeFile(out+'/index.html',html+'<!-- PixiJS '+license+' -->')
console.log(out+'/index.html',Buffer.byteLength(html))
