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
 gl_FragColor=vec4(c,1.);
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
 col*=contact(p,n);
 if(lens>.5){
  vec3 halo=texture2D(glow,st).rgb;
  col+=halo*mix(.085,.044,day);
  float grey=dot(col,vec3(.2126,.7152,.0722));
  vec3 sample4=texture2D(frame,st+pixel).rgb+texture2D(frame,st-pixel).rgb
       +texture2D(frame,st+vec2(pixel.x,-pixel.y)).rgb+texture2D(frame,st+vec2(-pixel.x,pixel.y)).rgb;
  col+=clamp(col-.25*sample4,vec3(-.06),vec3(.06))*.143;
  col*=1.-.26*pow(dot(st-.5,st-.5)*1.62,1.85);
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
  this.blur=pass(filter,{hdr:param(null),delta:param(new T.Vector2()),threshold:param(0)})
  this.end=pass(finalPass,{frame:param(this.scene.texture),depthTex:param(this.scene.depthTexture),glow:param(this.b.texture),day:param(0),lens:param(0),ultra:param(0),pixel:param(new T.Vector2()),extent:param(new T.Vector2()),clip:param(new T.Vector2())})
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
  const w=game.cfg.high?game.canvas.width:1,h=game.cfg.high?game.canvas.height:1
  this.scene.setSize(w,h)
  this.a.setSize(Math.ceil(w/4),Math.ceil(h/4));this.b.setSize(this.a.width,this.a.height)
  this.last.x=1e6;this.strength.value=0
 }
 capture(game){
  const {ren,scene,body,ao,cfg,world}=game
  this.strength.value=0
  this.coatStrength.value=0
  if(game.view===1||(!cfg.reflections&&!cfg.high))return
  const side=cfg.ultra?384:cfg.high?192:96
  if(this.local.width!==side){this.local.setSize(side,side);this.last.x=1e6}

  const fresh=this.last.distanceTo(body.position)>13||this.day!==cfg.day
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
  if(cfg.lens){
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
