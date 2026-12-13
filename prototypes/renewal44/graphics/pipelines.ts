import {WebGLRenderer,Shader,CanvasSource,Mesh,MeshGeometry,UniformGroup} from 'pixi.js'
import fragment from './material.frag'
import {W,H,canvas,inputs,moon,scale} from './world'
import {wetGlass} from '../../../src/ui/weather/wet-glass'

const vertex=`#version 300 es
precision highp float;
in vec2 aPosition;
out vec2 vUv;
void main(){
  vUv=aPosition;
  gl_Position=vec4(aPosition*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`
const positions=new Float32Array([0,0,1,0,1,1,0,1])
const samplers=['uScene','uDetail','uSource']
type Pipeline={draw:(frame:Float32Array)=>void;dispose:()=>void;backend:string}
const stats={contexts:0,closed:0,pixi:0,native:0,canvas:0}
export {stats}
function baseline(root:HTMLElement,scene:number):Pipeline{
  const base=canvas(),ctx=base.getContext('2d')!,source=inputs(scene)[0]
  ctx.drawImage(source,0,0);root.append(base)
  let wet:ReturnType<typeof wetGlass>|undefined
  if(scene===0){
    const layer=document.createElement('section'),glass=canvas(W/scale,H/scale)
    Object.assign(layer.style,{width:glass.width+'px',height:glass.height+'px',transform:'scale('+scale+')',transformOrigin:'0 0'})
    layer.append(glass);root.append(layer)
    wet=wetGlass(glass,()=>{},true,true)
  }
  return {backend:'Canvas 2D · '+(scene===0?'SVG displacement':'本地合成'),
    draw(frame){
      stats.canvas++
      const time=frame[0],s={time,wet:1,snow:0,night:1,light:.55,width:W,height:H,dpr:1,intensity:1,kind:'rain'}
      if(wet)wet.draw({...s,width:W/scale,height:H/scale})
      if(scene===1){
        ctx.drawImage(source,0,0)
        moon().sky.draw(ctx,{...s,special:'blood-moon',specialAmount:1})
      }
      if(scene===2){
        ctx.drawImage(source,0,0)
        ctx.save();ctx.beginPath();ctx.roundRect(208,104,544,332,32)
        ctx.shadowBlur=25;ctx.shadowColor='#041232';ctx.fillStyle='#112233';ctx.fill();ctx.shadowBlur=0
        ctx.clip();ctx.drawImage(inputs(2)[1],0,0)
        ctx.fillStyle='#060e23ac';ctx.fill()
        const x=frame[2]*W,y=frame[3]*H,g=ctx.createRadialGradient(x,y,0,x,y,190)
        g.addColorStop(0,'#35bfe35c');g.addColorStop(1,'#35bfe300');ctx.fillStyle=g;ctx.fill()
        const edge=ctx.createConicGradient(time*.65,480,270)
        ;['#cdfaff','#9cdffc39','#cdfaff','#9cdffc39','#cdfaff'].forEach((color,i)=>edge.addColorStop(i*.25,color))
        ctx.strokeStyle=edge;ctx.lineWidth=3;ctx.stroke();ctx.restore()
      }
    },dispose(){wet?.dispose()}}
}

async function pixi(view:HTMLCanvasElement,gl:WebGL2RenderingContext,scene:number):Promise<Pipeline>{
  const renderer=new WebGLRenderer()
  await renderer.init({canvas:view,context:gl,width:W,height:H,preferWebGLVersion:2})
  if(renderer.gl!==gl)throw Error('Pixi context mismatch')
  const textures=inputs(scene).map(resource=>new CanvasSource({resource,autoGenerateMipmaps:false}))
  const uniforms=new UniformGroup({uFrame:{value:new Float32Array(4),type:'vec4<f32>'}})
  const shader=Shader.from({gl:{vertex,fragment},resources:{uniforms,
    uScene:textures[0],uDetail:textures[1],uSource:textures[2]}})
  const geometry=new MeshGeometry({positions:positions.slice(),uvs:positions.slice(),indices:new Uint32Array([0,1,2,0,2,3])})
  const mesh=new Mesh({geometry,shader})
  return {backend:'PixiJS 8.23.0 · WebGL2',
    draw(frame){
      uniforms.uniforms.uFrame.set(frame);uniforms.update()
      if(!scene)textures[1].update()
      renderer.render(mesh)
      stats.pixi++
    },dispose(){
      mesh.destroy();geometry.destroy(true);shader.destroy(true)
      textures.forEach(t=>t.destroy());renderer.destroy()
    }}
}
function native(gl:WebGL2RenderingContext,scene:number):Pipeline{
  const program=gl.createProgram()!
  function attach(type:number,source:string){
    const s=gl.createShader(type)!
    gl.shaderSource(s,source);gl.compileShader(s)
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)!)
    gl.attachShader(program,s);gl.deleteShader(s)
  }
  attach(gl.VERTEX_SHADER,vertex);attach(gl.FRAGMENT_SHADER,fragment)
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)!)
  gl.useProgram(program)
  const buf=gl.createBuffer()!
  gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,positions,gl.STATIC_DRAW)
  const loc=gl.getAttribLocation(program,'aPosition')
  gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(loc)
  const input=inputs(scene)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
  const textures=input.map((img,i)=>{
    const tex=gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex)
    gl.uniform1i(gl.getUniformLocation(program,samplers[i]),i)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)
    return tex
  })
  const frameLoc=gl.getUniformLocation(program,'uFrame')
  return {backend:'WebGL2 · GLSL ES 3.00',
    draw(frame){
      if(!scene){
        gl.activeTexture(gl.TEXTURE1)
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,input[1])
      }
      gl.uniform4fv(frameLoc,frame);gl.drawArrays(gl.TRIANGLE_FAN,0,4)
      stats.native++
    },dispose(){
      textures.forEach(t=>gl.deleteTexture(t))
      gl.deleteBuffer(buf);gl.useProgram(null);gl.deleteProgram(program)
    }}
}
export async function create(root:HTMLElement,route:number,scene:number):Promise<Pipeline>{
  if(!route)return baseline(root,scene)
  const view=canvas(),gl=view.getContext('webgl2',{alpha:false,stencil:true,antialias:false,preserveDrawingBuffer:true})
  if(!gl)throw Error('WebGL2 不可用，请切到 A')
  stats.contexts++
  const ext=gl.getExtension('WEBGL_debug_renderer_info')
  root.dataset.gpu=gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)
  root.append(view)
  const close=()=>{if(!gl.isContextLost())gl.getExtension('WEBGL_lose_context')?.loseContext();stats.closed++}
  try{
    const pipeline=route===1?await pixi(view,gl,scene):native(gl,scene)
    let first=true
    return {backend:pipeline.backend,draw(frame){
      if(gl.isContextLost())throw Error('WebGL2 上下文丢失，请切到 A')
      pipeline.draw(frame)
      if(first){
        first=false
        const error=gl.getError()
        if(error!==gl.NO_ERROR)throw Error('WebGL2 '+error)
      }
    },dispose(){try{pipeline.dispose()}finally{close()}}}
  }catch(e){close();throw e}
}
