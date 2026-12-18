import {windowLip} from './rain-glass.js'
import * as T from './lib/three.module.min.js'

// Keep radiance linear until all the passes, including glass, haze and highlights,
// have been composited. The economy mode uses the renderer's direct output.
const vertexShader=`
varying vec2 st;
void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`
const filter=`
varying vec2 st;
uniform sampler2D hdr;
uniform vec2 delta;
uniform float threshold;

// Integrate sky visibility towards the projected sun on the quarter-size
// bloom surface. Use its spare alpha channel instead of a separate target.
uniform vec3 sunScreen;
uniform float aspect;
uniform sampler2D visibilityDepth;
float skyBeam(vec2 at){
 if(sunScreen.z<.0001)return 0.;
 if(threshold<.5){
   vec2 dy=delta*1.6;
   return .36*texture2D(hdr,at).a+.24*(texture2D(hdr,at+dy).a+texture2D(hdr,at-dy).a)+.08*(texture2D(hdr,at+dy*2.).a+texture2D(hdr,at-dy*2.).a);
 }
 vec2 ray=sunScreen.xy-at;
 float weight=1.-smoothstep(.025,.66,length(ray*vec2(aspect,1.)));
 if(weight<=.001)return 0.;
 float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 float t=0.;
 for(int k=0;k<12;k++){
   float f=(float(k)+jitter)/12.;
   float z=texture2D(visibilityDepth,at+ray*(.1+.9*f)).r;
   t+=smoothstep(.99979,.99998,z)*(.32+1.36*f);
 }
 return weight*sunScreen.z*t/12.;
}
vec3 tap(vec2 p){
 vec3 c=texture2D(hdr,p).rgb;
 float l=max(max(c.r,c.g),c.b);
 return min(c,vec3(7.5))*mix(1.,smoothstep(.54,1.8,l),threshold);
}
void main(){
 vec3 c=tap(st)*.226;
 c+=.257*(tap(st+delta*1.35)+tap(st-delta*1.35));
 c+=.106*(tap(st+delta*3.23)+tap(st-delta*3.23));
 c+=.024*(tap(st+delta*5.13)+tap(st-delta*5.13));
 gl_FragColor=vec4(c,skyBeam(st));
}`
const finalPass=`
uniform sampler2D frame,depthTex,glow;
uniform vec2 pixel,extent,clip;
uniform float day,lens,ultra;
varying vec2 st;
float zAt(vec2 uv){
 float z=texture2D(depthTex,uv).r;
 return clip.x*clip.y/(clip.y-z*(clip.y-clip.x));
}

// Reproject the current scene into the previous camera. The player body
// travels with the camera, so its body-space box and near cockpit stay sharp.
uniform mat4 previousClip,carFromView;
uniform float shutter;
vec3 movingSurface(vec3 p,vec3 base,float seed){
 if(shutter<=.001||p.z>-.72||p.z< -160.)return base;
 vec3 local=(carFromView*vec4(p,1.)).xyz;
 if(abs(local.x)<1.07&&abs(local.z)<2.24&&local.y>-.025&&local.y<1.6)return base;
 vec4 old=previousClip*vec4(p,1.);
 if(old.w<=.01)return base;
 vec2 v=(old.xy/old.w*.5+.5-st)*shutter;
 float pixels=length(v/pixel);
 if(pixels<.71)return base;
 v*=min(1.,mix(12.,20.,ultra)/pixels);
 float count=4.+4.*ultra;
 vec3 sum=base;
 float weights=1.;
 for(int i=0;i<8;i++){
   if(float(i)>=count)break;
   float t=(float(i)+.38+.24*seed)/count-.5;
   vec2 s=clamp(st+t*v,pixel,1.-pixel);
   float diff=abs(zAt(s)+p.z);
   float w=(1.-smoothstep(.032,.16,diff/max(.1,-p.z)))*(1.-1.4*abs(t));
   sum+=texture2D(frame,s).rgb*w;weights+=w;
 }
 return mix(base,sum/weights,smoothstep(.71,2.4,pixels));
}
vec3 world(vec2 uv){return vec3((uv*2.-1.)*extent,-1.)*zAt(uv);}
float noise(vec2 p){return fract(52.982*.01*100.*fract(dot(p,vec2(.06711056,.00583715))));}
// Reconstruct the local tangent using the closer depth on either side of
// each pixel. This avoids drawing dark outlines around the sky and pillars.
float contact(vec3 v,float rand){
 float d=-v.z;
 if(d>80.||d<.12)return 1.;
 vec2 dx=vec2(pixel.x,0.),dy=vec2(0.,pixel.y);
 vec3 a=world(st+dx)-v,b=v-world(st-dx);
 vec3 c=world(st+dy)-v,e=v-world(st-dy);
 vec3 normal=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e));
 float r=clamp(.19*d,.14,1.25);
 vec2 span=vec2(.5*r/d)/extent;
 float sum=0.,count=8.+ultra*8.;
 vec2 dir=vec2(cos(rand*6.283),sin(rand*6.283));
 for(int i=0;i<16;i++){
  if(float(i)>=count)break;
  float t=(float(i)+.52)/count;
  dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
  vec3 ray=world(st+dir*span*(.025+t*t*.85))-v;
  float len=length(ray)+.0001;
  sum+=max(0.,dot(normal,ray)/len-.095-.0025*d/len)*(1.-smoothstep(.09*r,1.14*r,len));
 }
 return 1.-min(.46,sum*1.83/count)*(1.-smoothstep(29.,80.,d));
}
void main(){
 vec3 p=world(st);
 vec3 col=texture2D(frame,st).rgb;
 float n=noise(gl_FragCoord.xy);
 col=movingSurface(p,col,n);
 col*=contact(p,n);
 if(lens>.5){
  vec4 lightBloom=texture2D(glow,st);
  vec3 halo=lightBloom.rgb;
  col+=lightBloom.a*vec3(.132,.073,.034);
  col+=halo*mix(.085,.044,day);
  // Use the diagonal samples to find high-contrast subpixel edges.
  // Filter finely along those edges, sharpen low-contrast textures only.
  vec3 nw=texture2D(frame,st+vec2(-pixel.x,pixel.y)).rgb;
  vec3 ne=texture2D(frame,st+pixel).rgb;
  vec3 sw=texture2D(frame,st-pixel).rgb;
  vec3 se=texture2D(frame,st+vec2(pixel.x,-pixel.y)).rgb;
  vec3 weights=vec3(.2126,.7152,.0722);
  vec4 Y=sqrt(max(vec4(.0),vec4(dot(nw,weights),dot(ne,weights),dot(sw,weights),dot(se,weights))));
  float low=min(min(Y.x,Y.y),min(Y.z,Y.w)),high=max(max(Y.x,Y.y),max(Y.z,Y.w));
  vec3 center=texture2D(frame,st).rgb;
  float edge=smoothstep(.058,.21,(high-low)/(.31+high));
  vec3 detail=center-.25*(nw+ne+sw+se);
  col+=clamp(detail,vec3(-.043),vec3(.043))*(.17-.073*shutter)*(1.-edge);
  if(edge>.05){
   vec2 along=vec2(Y.x+Y.y-Y.z-Y.w,Y.x+Y.z-Y.y-Y.w);
   vec2 stepUV=along*pixel*(.74/max(.031,max(abs(along.x),abs(along.y))));
   vec3 resolve=.5*(texture2D(frame,st-stepUV).rgb+texture2D(frame,st+stepUV).rgb);
   col+=clamp(resolve-center,vec3(-.25),vec3(.25))*(.39*edge);
  }
  col*=1.-.165*pow(dot(st-.5,st-.5)*1.62,1.85);
 }
 float luminance=dot(col,vec3(.2126,.7152,.0722));
 col=mix(vec3(luminance),col,mix(.93,.916,day));
 col*=mix(vec3(.89,.995,1.105),vec3(1.03,1.,.959),smoothstep(.014,.54,luminance));
 gl_FragColor=vec4(max(col,vec3(0.)),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 if(lens>.5)gl_FragColor.rgb+=(n-.5)*.006;
}`
function pass(fragmentShader,uniforms){
 const screen=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,depthWrite:false,depthTest:false}))
 screen.frustumCulled=false
 return screen
}
const param=value=>({value})
export class Film{
 constructor(game){
  const r=game.ren
  const gl=r.getContext()
  this.supported=r.extensions.has('EXT_color_buffer_float')&&r.extensions.has('OES_texture_float_linear')
  const type=this.supported?T.HalfFloatType:T.UnsignedByteType
  if(this.supported){
  const aa=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)
  this.scene=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),type,samples:aa.includes(4)?4:0})
  this.a=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type})
  this.b=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type})
  this.blur=pass(filter,{hdr:param(null),delta:param(new T.Vector2()),threshold:param(0),sunScreen:param(new T.Vector3()),aspect:param(1),visibilityDepth:param(this.scene.depthTexture)})
  this.end=pass(finalPass,{previousClip:param(new T.Matrix4()),carFromView:param(new T.Matrix4()),shutter:param(0),frame:param(this.scene.texture),depthTex:param(this.scene.depthTexture),glow:param(this.b.texture),day:param(0),lens:param(0),ultra:param(0),pixel:param(new T.Vector2()),extent:param(new T.Vector2()),clip:param(new T.Vector2())})
  this.history=new T.Matrix4();this.oldTime=-1;this.oldView=-1
  this.ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
  }
  this.local=new T.WebGLCubeRenderTarget(256,{type,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  this.probe=new T.CubeCamera(.11,5800,this.local)
  this.probe.coordinateSystem=T.WebGLCoordinateSystem
  this.probe.updateCoordinateSystem()
  this.last=new T.Vector3(1e6,0,0)
  this.coatStrength=param(0)
  this.carCentre=param(new T.Vector3())
  this.strength=param(0)
  for(const name of ['Paint','Windshield','Glass','Backlight']){
   const m=game.mats[name]
   if(!m)continue
   const glass=name!=='Paint',rear=name==='Backlight'
   m.customProgramCacheKey=()=>rear?'rear-window':glass?name:'local-lacquer'
   m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{surround:param(this.local.texture),localMix:glass?this.strength:this.coatStrength,centre:this.carCentre})
    if(name==='Glass'){
     s.uniforms.windowDrop=game.weather.glass.windowDrop
     s.vertexShader='varying vec3 localP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n localP=position;')
     s.fragmentShader='varying vec3 localP;uniform float windowDrop;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+windowLip)
    }
    if(!glass){
     s.uniforms.coatWater=game.uniforms.rain
     // The flakes lie beneath the transparent coat. A fixed object-space
     // grain prevents the paint from sparkling when the camera is stationary.
     s.vertexShader='varying vec3 paintPoint;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n paintPoint=position;')
     s.fragmentShader='varying vec3 paintPoint; uniform float coatWater;\n'+s.fragmentShader.replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      vec3 cell=floor(paintPoint*688.);
      vec3 k=fract(cell*vec3(.1031,.103,.0973));
      k+=dot(k,k.yxz+33.33);
      float flake=fract((k.x+k.y)*k.z);
      float grain=(flake-.5)*(1.-smoothstep(.75,3.8,length(vViewPosition)));
      roughnessFactor=clamp(roughnessFactor+grain*.061,.052,1.);
      roughnessFactor=mix(roughnessFactor,max(.065,.61*roughnessFactor),coatWater);
      vec3 rainCell=fract(paintPoint*79.+.2)-.5;
      float dew=(1.-smoothstep(.085,.18,length(rainCell)))*coatWater;
      diffuseColor.rgb*=1.-.172*dew;
      diffuseColor.rgb*=1.+grain*.082;
      // The dry road film on the sill has an earthy colour, irrespective
      // of the hue of the enamel beneath it.
      float film=(1.-smoothstep(.22,.74,paintPoint.y))*smoothstep(.22,.68,roughnessFactor);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.129,.099,.063),.38*film);
     `)
    }
    // Shift the ground ray to its per-pixel hit point. Nearby stripes and
    // kerbs slide over the doors rather than sticking to the probe origin.
    s.fragmentShader='uniform samplerCube surround;uniform float localMix;uniform vec3 centre;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
     if(localMix>.0){
      vec3 eye=normalize(vViewPosition);
      vec3 varnish=normalize(mix(nonPerturbedNormal,normal,${glass?'.88':'.22'}));
      vec3 reflected=inverseTransformDirection(reflect(-eye,varnish),viewMatrix);
      vec3 pt=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
      float groundDist=clamp((centre.y-1.08-pt.y)/min(-.013,reflected.y),.1,39.);
      float range=mix(13.,groundDist,1.-smoothstep(-.15,.0,reflected.y));
      vec3 corrected=reflected*range+pt-centre;
      float edge=1.-clamp(dot(eye,varnish),.0,1.);
      float fringe=pow(edge,3.);
      float soil=smoothstep(.22,.72,roughnessFactor);
      float lod=${glass?'.31':'.66+1.93*soil'};
      vec3 nearby=textureLod(surround,corrected,lod).rgb;
      float coat=${rear?'.21+.59*fringe':glass?'.215+.48*fringe':'(.176+.41*fringe+.092*edge)*(1.-.83*soil)'};
      outgoingLight=mix(outgoingLight,min(nearby,vec3(3.2)),min(.76,localMix*coat));
     }
     ${rear?`
     float raking=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);
     diffuseColor.a=min(.84,diffuseColor.a+.54*raking);
     `:''}
     #include <opaque_fragment>`)
   }
  }
 }
 resize(game){
  if(!this.supported)return
  this.scale=1;this.tracked=0;this.frames=0;this.overload=0;this.steady=0
  this.setExtent(game)
  this.last.x=1e6;this.strength.value=0
 }
 // Accumulate sustained frame pressure only during live driving. Require a
 // much longer stable interval to raise the resolution again.
 trackBudget(game,dt){
  if(!this.supported||!game.cfg.high||!game.cfg.adaptive||dt<=0||dt>=.18)return
  this.tracked+=dt;this.frames++
  if(this.tracked<1.12)return
  const fps=this.frames/this.tracked
  this.tracked=this.frames=0
  this.overload=fps<38?this.overload+1:0
  this.steady=fps>55?this.steady+1:0
  const next=this.overload>=2?Math.max(.70,this.scale-.1):this.steady>=5?Math.min(1,this.scale+.1):this.scale
  if(Math.abs(next-this.scale)<.001)return
  this.scale=next;this.overload=this.steady=0;this.setExtent(game)
 }
 setExtent(game){
  const w=game.cfg.high?Math.max(1,Math.round(game.canvas.width*this.scale)):1
  const h=game.cfg.high?Math.max(1,Math.round(game.canvas.height*this.scale)):1
  this.scene.setSize(w,h)
  this.a.setSize(Math.ceil(w/4),Math.ceil(h/4));this.b.setSize(this.a.width,this.a.height)
  this.oldView=-1
 }
 capture(game){
  const {ren,scene,body,ao,cfg,world}=game
  this.strength.value=0
  this.coatStrength.value=0
  if(game.view===1||(!cfg.reflections&&!cfg.high))return
  const side=cfg.ultra?384:cfg.high?192:96
  if(this.local.width!==side){this.local.setSize(side,side);this.last.x=1e6}

  const fresh=this.last.distanceTo(body.position)>13||this.day!==cfg.day
  // Do not render a cube face at monitor refresh rate when parked.
  // At speed, critical updates remain one face per frame.
  if(!fresh&&game.clock>=this.lastCapture&&game.clock-this.lastCapture<(game.car.speed<3?.075:game.car.speed<32?.024:0)){
   this.strength.value=cfg.ultra?1:cfg.high?.81:0
   this.coatStrength.value=cfg.reflections?cfg.reflectivity:0
   return
  }
  this.lastCapture=game.clock
  const hidden=[]
  for(const m of world.verge.cells.values())if(m.visible){m.visible=false;hidden.push(m)}
  body.visible=ao.visible=false
  this.probe.position.copy(body.position);this.probe.position.y+=1.09
  this.probe.updateMatrixWorld()
  this.carCentre.value.copy(this.probe.position)
  ren.shadowMap.autoUpdate=false
  // After first fill, spend one face per frame updating the local reflections.
  if(fresh)this.face=0
  for(let i=0;i<(fresh?6:1);i++){
   const k=this.face++%6
   this.local.texture.generateMipmaps=!fresh||i===5
   ren.setRenderTarget(this.local,k)
   ren.render(scene,this.probe.children[k])
  }
  ren.setRenderTarget(null);ren.shadowMap.autoUpdate=true
  body.visible=ao.visible=true
  for(let m of hidden)m.visible=true
  this.last.copy(body.position);this.day=cfg.day;this.strength.value=cfg.ultra?1:cfg.high?.81:0
  this.coatStrength.value=cfg.reflections?cfg.reflectivity:0
 }
 draw(game){
  const {ren,scene,camera,cfg}=game
  if(!this.supported||!cfg.high){ren.render(scene,camera);return}
  ren.setRenderTarget(this.scene);ren.render(scene,camera)
  const u=this.end.material.uniforms,v=this.blur.material.uniforms
  const elapsed=game.clock-this.oldTime
  const canExpose=this.oldView===game.view&&elapsed>0&&elapsed<.095&&game.car.speed>18&&!game.drag
  u.shutter.value=canExpose?Math.min(.85,.014/elapsed)*Math.min(1,(game.car.speed-18)/42)*(cfg.shutter??.62):0
  u.previousClip.value.multiplyMatrices(this.history,camera.matrixWorld)
  u.carFromView.value.copy(game.body.matrixWorld).invert().multiply(camera.matrixWorld)
  this.history.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  this.oldTime=game.clock;this.oldView=game.view
  if(cfg.lens){
   const disc=v.sunScreen.value
   disc.subVectors(game.light.position,game.light.target.position).normalize().transformDirection(camera.matrixWorldInverse)
   const visible=!cfg.day&&disc.z<-.01&&game.view!==1
   const x=.5-.5*disc.x*camera.projectionMatrix.elements[0]/Math.min(-.01,disc.z)
   const y=.5-.5*disc.y*camera.projectionMatrix.elements[5]/Math.min(-.01,disc.z)
   const edge=Math.max(0,Math.min(1,16*Math.min(x,y,1.-x,1.-y)))
   disc.set(x,y,visible?edge*(1-game.uniforms.rain.value)*(1-(game.weather.mist||0)):0)
   v.aspect.value=camera.aspect
   v.threshold.value=1;v.hdr.value=this.scene.texture;v.delta.value.set(1/this.a.width,0)
   ren.setRenderTarget(this.a);ren.render(this.blur,this.ortho)
   v.threshold.value=0;v.hdr.value=this.a.texture;v.delta.value.set(0,1/this.b.height)
   ren.setRenderTarget(this.b);ren.render(this.blur,this.ortho)
  }
  u.clip.value.set(camera.near,camera.far)
  u.extent.value.set(1/camera.projectionMatrix.elements[0],1/camera.projectionMatrix.elements[5])
  u.lens.value=+cfg.lens;u.ultra.value=+cfg.ultra;u.day.value=+cfg.day
  u.pixel.value.set(1/this.scene.width,1/this.scene.height)
  ren.setRenderTarget(null);ren.render(this.end,this.ortho)
 }
}
