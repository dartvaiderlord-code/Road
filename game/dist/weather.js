import * as T from './lib/three.module.min.js'
import {random,clamp,mix} from './roads.js'
const {cos,sin,PI,hypot}=Math
const TAU=2*PI,V=T.Vector3
export const weatherOptions=[['cycle','Переменная'],['clear','Без осадков'],['drizzle','Морось'],['storm','Гроза'],['mist','Туман']]
export const wipeOptions=[['auto','Автоматически'],['slow','Прерывисто'],['fast','Быстро'],['off','Выключены']]
export const lampOptions=[['auto','Автоматически'],['on','Включены'],['off','Выключены']]
export function forecast(mode,t,seed){
 // Persistent world time. Gusts arrive before the stronger shower.
 const a=t*.024+((seed%71)*.331),front=.5-.39*cos(a)-.11*cos(a*2.08)
 const water=mode==='storm'?.97:mode==='drizzle'?.32:mode==='cycle'?clamp((front-.381)*1.87):0
 const mist=mode==='mist'?.92:mode==='cycle'?.265*clamp(.15+.73*sin(a-.14)):water*.42
 const wind=.85+.21*sin(.77*t)+.18*cos(.32*t)+water*.77+(mode==='cycle'?.29*sin(a-.75):0)
 return {water,mist,wind}
}
// Windshield coordinates in metres follow the same ruled patch as the GLB.
// Blade and drop mask both use this angular movement and the same two radii.
export const pivots=[[-.322,.011,.545,2.081],[.141,.009,.505,1.975]]
export function glassPoint(x,s,depth=0){
 const k=s/.881,t=sin(PI*k),u=x/(.758-.161*k+.032*t)
 const y=.856+(-.023+.017*u*u)*u*u
 const X=x+depth*.34*u,Y=mix(y,1.352-(.041+.024*u**4)*u*u,k)+.034*t+depth*.67
 const Z=mix(-1.145+.186*u*u,-.426+.124*u*u,k)-.044*t-depth*.7
 return new V(X,Y,Z)
}
function blade(side,mat){
 const [x,y,length,angle]=pivots[side]
 const group=new T.Group(),parts=[],up=new V(0,1,0),d=new V()
 const rod=(a,b,r)=>{
  const mesh=new T.Mesh(new T.CylinderGeometry(r*.87,r,1,7),mat)
  group.add(mesh);parts.push({a,b,mesh})
 }
 const at=(u,h,z)=>[u,h,z]
 for(let j=0;j<14;j++){
  const a=.048+(length-.048)*j/14,b=.048+(length-.048)*(j+1)/14
  rod(at(a,.055,.014),at(b,.055,.014),.0064)
 }
 rod(at(0,0,.027),at(.118,.01,.049),.011)
 rod(at(.118,.01,.049),at(.278,.054,.047),.008)
 for(const dir of [-1,1]){
  rod(at(.278,.054,.047),at(.278+dir*.112,.055,.031),.0056)
  for(const s of [-1,1])rod(at(.278+dir*.112,.055,.031),at(.278+dir*.112+s*.075,.055,.017),.0037)
 }
 for(const v of [0,.278]){
  const mesh=new T.Mesh(new T.SphereGeometry(v?.012:.018,12,8),mat)
  group.add(mesh);parts.push({a:at(v,v?.055:0,v?.047:.027),mesh})
 }
 group.update=(progress)=>{
  const swing=progress*angle,c=cos(swing),s=sin(swing)
  const point=([l,h,z])=>glassPoint(x+c*l-s*h,y+s*l+c*h,z)
  for(const {a,b,mesh} of parts){
   const A=point(a)
   if(!b){mesh.position.copy(A);continue}
   const B=point(b);d.subVectors(B,A)
   mesh.position.lerpVectors(A,B,.5)
   mesh.scale.y=d.length()+.0017
   mesh.quaternion.setFromUnitVectors(up,d.normalize())
  }
 }
 group.update(0);return group
}
function rainfall(u){
 const r=random(5,16,419),n=5600,p=[],step=[]
 for(let i=0;i<n;i++){
  const x=r()*40,y=r()*20,z=r()*40,s=.46+r()*.54
  p.push(x,y,z,x,y,z);step.push(0,s,1,s)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
 geo.setAttribute('segment',new T.Float32BufferAttribute(step,2))
 const rain=new T.LineSegments(geo,new T.ShaderMaterial({
  uniforms:u,transparent:true,depthWrite:false,
  vertexShader:`attribute vec2 segment;uniform vec3 velocity;uniform float clockTime,rain,wind;
   varying float opacity;
   void main(){
    vec3 fall=vec3(2.12*wind,-13.7,.74*wind)*segment.y;
    vec3 rel=mod(position+clockTime*fall-cameraPosition+vec3(20.,10.,20.),vec3(40.,20.,40.))-vec3(20.,10.,20.);
    float d=length(rel);
    float near=smoothstep(1.48,2.81,d);
    opacity=(.21+.53*segment.y)*rain*(.24+.76*segment.x)*near*(1.-smoothstep(8.,20.,d));
    vec3 world=rel+cameraPosition+(fall-velocity)*segment.x*.017;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
   }`,
  fragmentShader:`varying float opacity;uniform float day;
   void main(){
    gl_FragColor=vec4(mix(vec3(.64,.519,.372),vec3(.426,.474,.543),day),opacity*.46);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 }))
 rain.frustumCulled=false;rain.renderOrder=3;return rain
}
export class Weather{
 constructor(game){
  const u=game.uniforms
  this.glass={phaseTime:{value:0},hasSwept:{value:0},rain:u.rain,clockTime:u.t,wind:u.wind,sweep:{value:0},idleFor:{value:100},windowDrop:{value:0},velocity:{value:new V()},day:u.day}
  this.sheet=rainfall(this.glass);game.scene.add(this.sheet)
  this.parked=game.body.getObjectByName('ParkedWipers')
  const mat=new T.MeshStandardMaterial({color:0x202126,roughness:.57,metalness:.18})
  this.arms=[blade(0,mat),blade(1,mat)]
  for(const arm of this.arms){game.body.add(arm);arm.visible=false}
  this.head=new T.SpotLight(0xffe6be,0,49,.475,.63,1.75)
  game.scene.add(this.head,this.head.target)
  this.mistColor=new T.Color(0x8795a1)
  this.reset(game)
 }
 reset(game){
  const f=forecast(game.cfg.weather,0,game.cfg.seed)
  this.water=f.water;this.pavement=f.water;this.mist=f.mist;this.wind=f.wind;this.drop=game.cfg.openWindow?1:0
  this.phase=0;this.last=-99;this.passes=0;this.thunder=0;this.played=-1;this.bolt=-42;this.next=6.9
  this.motion=new V();this.car=null;this.on=false
 }
 update(game,dt){
  const {cfg,car:c,clock:t,scene,light,uniforms:u}=game
  const tick=clamp(dt,0,.15)
  const f=forecast(cfg.weather,t,cfg.seed)
  const changing=1-Math.exp(-tick*1.6)
  this.water=mix(this.water,f.water,changing)
  this.mist=mix(this.mist,f.mist,changing)
  this.wind=mix(this.wind,f.wind,changing)
  this.drop=mix(this.drop,cfg.openWindow?1:0,1-Math.exp(-tick*4.76))
  const rain=u.rain.value=this.water,dim=1-.68*rain-.35*this.mist
  this.sheet.visible=rain>.018
  this.glass.windowDrop.value=this.drop
  u.wind.value=this.wind
  this.glass.velocity.value.set(c.u*sin(c.a)+c.v*cos(c.a),0,-c.u*cos(c.a)+c.v*sin(c.a))
  const wet=clamp(rain*2.1)
  // Moisture lingers after a passing storm, for both tyres and reflections.
  this.pavement=cfg.weather==='cycle'?Math.max(rain,this.pavement*Math.exp(-tick*.056)):rain
  game.roads.rain=u.pavement.value=this.pavement
  game.world.peaks.visible=this.mist<.83
  if(rain>.77&&t>=this.next){
   this.bolt=t;this.next=t+34+19*(.5+.5*cos(t*5.82))
  }
  if(t>this.bolt+1.98&&this.bolt>=0&&this.played!==this.bolt){
   this.played=this.bolt;this.thunder++
  }
  const pulse=cfg.lens&&rain>.67?.28*Math.exp(-((t-this.bolt)**2)/.049):0
  scene.environmentIntensity=(cfg.day?.43:.315)*(1-.24*rain)
  scene.fog.color.set(cfg.day?0x9ea9b2:0xb9a395).lerp(this.mistColor,clamp(.87*rain+.51*this.mist))
  scene.fog.density=Math.hypot(game.world.density,.0023*rain,.0092*this.mist)
  light.intensity=(cfg.day?1.15:2.2)*dim+pulse
  game.fill.intensity=.79+rain*.126+pulse
  game.sky.material.uniforms.storm.value=rain
  game.sky.material.uniforms.mist.value=this.mist
  game.sky.material.uniforms.pulse.value=pulse
  // Ease the driver's head under load and return to the seat under damping.
  if(this.car!==c){this.car=c;this.u=c.u;this.motion.set(0,0,0)}
  const braking=clamp((c.u-this.u)/Math.max(tick,.009),-10,6)
  this.u=c.u
  const sway=cfg.headMotion??.55
  const target=new V(-clamp(c.w*c.u,-8,8)*.005,Math.sin(t*21)*Math.min(.0047,c.bump*.005)-.019*Math.abs(c.roll),braking*.006)
  this.motion.lerp(target.multiplyScalar(sway),1-Math.exp(-7.3*tick))
  const lamps=cfg.lights==='on'||cfg.lights!=='off'&&(!cfg.day||rain>.24||this.mist>.35)
  this.on=lamps
  u.lamps.value=+lamps
  this.head.intensity=lamps?56+58*wet:0
  this.head.position.set(c.x+1.92*sin(c.a),c.y+.64+c.pitch*1.92,c.z-1.92*cos(c.a))
  this.head.target.position.set(c.x+18*sin(c.a),c.y-.47+c.pitch*18,c.z-18*cos(c.a))
  game.mats.Beam.emissiveIntensity=lamps?1.75:.033
  game.mats.Tail.emissiveIntensity=lamps?1.84:.41
  for(const name of ['GaugeLighting','Odometer','Climate','RadioKeys','NeedleWhite']){
   const m=game.mats[name]
   if(m)m.emissiveIntensity=lamps?1.18:.57
  }
  const mode=cfg.wipers||'auto'
  const active=mode!=='off'&&(mode!=='auto'||rain>.118)
  const pause=mode==='slow'?3.26:mode==='fast'?.017:mix(4.6,.035,clamp(rain*1.46))
  if(!this.phase&&active&&t-this.last>pause){this.phase=.0001;this.passes++}
  if(this.phase){
   this.phase+=tick*(mode==='fast'?1.34:.81+.4*rain)
   if(this.phase>=1){this.phase=0;this.last=t}
  }
  const amount=this.glass.sweep.value=.5-.5*cos(this.phase*TAU)
  this.glass.phaseTime.value=this.phase;this.glass.hasSwept.value=+(this.passes>1)
  this.glass.idleFor.value=this.phase?0:Math.max(0,t-this.last)
  if(this.parked)this.parked.visible=!this.phase
  for(const arm of this.arms){
   arm.visible=!!this.phase
   if(arm.visible)arm.update(amount)
  }
 }
}
