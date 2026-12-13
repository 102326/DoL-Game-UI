#version 300 es
precision highp float;
in vec2 vUv;
out vec4 finalColor;
uniform sampler2D uScene;
uniform sampler2D uDetail;
uniform sampler2D uSource;
uniform vec4 uFrame; // t, scene, pointer xy
const vec2 size=vec2(960.,540.);
float noise(vec2 q){
  vec3 p=fract(q.xyx*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z)-.5;
}
float heightAt(vec2 p){return texture(uDetail,p).r;}
vec3 glass(vec2 uv){
  vec3 back=texture(uScene,uv).rgb;
  vec2 px=1./size;
  float h=heightAt(uv);
  float shadow=heightAt(uv-px*vec2(1.,2.));
  back*=1.-.39*smoothstep(.02,.4,shadow);
  if(h<.004)return back;
  vec2 grad=vec2(heightAt(uv+vec2(px.x,0.))-heightAt(uv-vec2(px.x,0.)),
                 heightAt(uv+vec2(0.,px.y))-heightAt(uv-vec2(0.,px.y)));
  vec3 n=normalize(vec3(-grad*6.6,1.));
  float mask=smoothstep(.005,.16,h);
  vec2 delta=n.xy*px*(40.+99.*h);
  vec2 view=clamp(uv-delta,.003,.997);
  vec3 refr=texture(uSource,view).rgb;
  refr.r=texture(uSource,clamp(view-delta*.026,.003,.997)).r;
  refr.b=texture(uSource,clamp(view+delta*.026,.003,.997)).b;
  vec3 col=mix(texture(uScene,view).rgb,refr,.46);
  float spec=pow(max(0.,dot(n,normalize(vec3(-.33,-.52,.82)))),53.);
  float caustic=pow(max(0.,dot(n,normalize(vec3(.02,.79,.6)))),11.);
  col*=.56+.58*h+.24*n.y;
  col+=vec3(.77,.92,1.)*(1.52*spec+.68*caustic+.27*pow(1.-n.z,2.));
  col+=vec3(.03,.09,.14)*h;
  return mix(back,col,mask);
}
float cloud(vec2 p,float y,float h,float speed,float nearRow){
  float v=(p.y-y)/h;
  if(v<0.||v>1.)return 0.;
  return texture(uSource,vec2(fract((p.x-uFrame.x*speed)/1392.),(v+nearRow)*.5)).a;
}
vec3 eclipse(vec2 uv){
  vec2 p=uv*size,q=(p-vec2(480.,216.))/113.;
  float d=length(q);
  vec3 col=texture(uScene,uv).rgb;
  float far=cloud(p,216.-113.*1.4,248.4,-4.,0.);
  col=mix(col,vec3(.064,.036,.105),far*.59);
  col+=vec3(.66,.076,.012)*exp(-max(0.,d-1.)*2.55);
  col+=vec3(.63,.17,.04)*exp(-abs(d-.981)*32.);
  vec4 rock=texture(uDetail,q*.5+.5);
  if(d<1.){
    vec3 lit=rock.rgb*vec3(1.68,1.62,1.02);
    lit+=vec3(.26,.12,.024)*pow(d,3.);
    col=mix(col,lit,rock.a);
  }
  float near=cloud(p,216.-90.4+sin(uFrame.x*.1)*5.,183.6,11.,1.);
  float last=cloud(p,216.-62.15,129.6,-7.,0.);
  float f=1.-(1.-near*.95)*(1.-last*.54);
  float edge=max(0.,near-cloud(p-vec2(0.,4.),216.-90.4+sin(uFrame.x*.1)*5.,183.6,11.,1.));
  vec3 vapour=vec3(.042,.038,.094)+vec3(.18,.045,.01)*exp(-d);
  col=mix(col,vapour,f);
  col+=vec3(1.,.36,.124)*(edge+.17*f)*exp(-d*.86);
  return col;
}
vec3 acrylic(vec2 uv){
  vec2 p=uv*size;
  vec2 q=abs(p-size*.5)-vec2(240.,134.);
  float d=length(max(q,0.))+min(max(q.x,q.y),0.)-32.;
  vec3 col=texture(uScene,uv).rgb;
  vec2 offset=(p-size*.5)/vec2(272.,166.);
  float t=uFrame.x;
  float l=length(p-uFrame.zw*size);
  float shimmer=.5+.5*cos(atan(offset.y,offset.x)*2.-1.3*t);
  float shine=exp(-l*.011);
  if(d>1.5)return col*(1.-.38*exp(-d*.036));
  float rim=exp(-abs(d)*.24);
  vec3 soft=texture(uDetail,uv-offset*rim*.066).rgb;
  vec3 plate=soft*.37+vec3(.014,.029,.068);
  plate+=vec3(.08,.24,.29)*shine;
  plate+=vec3(.28,.65,.98)*rim*(.07+.24*shimmer+shine);
  plate+=vec3(.64,.89,1.)*exp(-abs(d+.9)*1.5)*(.24+shimmer+shine);
  plate+=.05*noise(p);
  return mix(plate,col,smoothstep(0.,1.45,d));
}
void main(){
  vec3 col=uFrame.y<.5?glass(vUv):uFrame.y<1.5?eclipse(vUv):acrylic(vUv);
  col+=noise(vUv*size)*.018;
  finalColor=vec4(col,1.);
}
