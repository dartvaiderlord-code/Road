import {Rooks} from './rook.js'
import {Weather} from './weather.js'
import {shadeCloth} from './textile.js'
import {Glazing} from './glazing.js'
import {MirrorSet} from './mirrors.js'
import {detailLevel} from './refine.js'
import {cabinDetails} from './interior.js'
import {lacquer,paint,setGloss,wheelFinish} from './garage.js'
import {Spray} from './spray.js'
import {Film} from './film.js'
import {releaseTile} from './city.js'
import * as T from './lib/three.module.min.js'
import {GLTFLoader} from './lib/GLTFLoader.js'
import {RGBELoader} from './lib/RGBELoader.js'
import {Roads,clamp} from './roads.js'
import {World} from './landscape.js'
import {Events} from './actors.js'
import {Car,step} from './physics.js'
// Integrate an exponentially decreasing atmospheric density along the eye ray.
T.ShaderChunk.fog_pars_fragment+='\nvarying float mistHeight;\n'
T.ShaderChunk.fog_pars_vertex+='\nvarying float mistHeight;\n'
T.ShaderChunk.fog_vertex+='\nmistHeight = (vec4(mvPosition.xyz,0.)*viewMatrix).y;\n'
T.ShaderChunk.fog_fragment=T.ShaderChunk.fog_fragment.replace('fogDensity * fogDensity * vFogDepth * vFogDepth','fogDensity * fogDensity * vFogDepth * vFogDepth * clamp((abs(mistHeight)<.001 ? 1. : (1.-exp(-.037*mistHeight))/(.037*mistHeight)),.58,2.)')
const V=T.Vector3,{cos,sin,PI}=Math
export class Game{
 async init(canvas,cfg,route,geo){
  this.canvas=canvas;this.cfg=cfg;this.clock=0;this.acc=0
  this.orbit=0;this.tilt=0;this.zoom=0;this.view=0;this.drag=false
  const scene=this.scene=new T.Scene()
  const ren=this.ren=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:true})
  ren.toneMapping=T.ACESFilmicToneMapping
  ren.shadowMap.type=T.PCFSoftShadowMap
  const camera=this.camera=new T.PerspectiveCamera(54,1,.047,5800)
  scene.fog=new T.FogExp2(0xcabbb2,.00375)
  const light=this.light=new T.DirectionalLight(0xffcf96,2)
  scene.add(light,light.target)
  light.castShadow=true;light.shadow.bias=-.00028;light.shadow.normalBias=.021
  Object.assign(light.shadow.camera,{left:-25,right:25,bottom:-25,top:25,near:1,far:180})
  light.shadow.mapSize.set(1536,1536)
  this.fill=new T.HemisphereLight(0xc6d4e5,0xa08c75,.79);scene.add(this.fill)
  const loader=new GLTFLoader()
  this.maps={}
  let [player,sedan,dash,bus,stops,inserts,wagon,fuel,mill,cafe,tractor]=await Promise.all([loader.loadAsync(url('car.glb')),loader.loadAsync(url('traffic.glb')),loader.loadAsync(url('cockpit.glb')),loader.loadAsync(url('stop.glb')),fetch(url('stops.json')).then(r=>r.json()),loader.loadAsync(url('inserts.glb')),loader.loadAsync(url('wagon.glb')),loader.loadAsync(url('fuel.glb')),loader.loadAsync(url('mill.glb')),loader.loadAsync(url('cafe.glb')),loader.loadAsync(url('tractor.glb')),this.atmosphere()])
  // Share the detailed exterior geometry with near traffic. Clone its
  // materials before installing the player's local environment sampler.
  const trafficBody=player.scene.clone(),copies=new Map()
  trafficBody.traverse(o=>{
   if(!o.isMesh)return
   if(!copies.has(o.material))copies.set(o.material,o.material.clone())
   o.material=copies.get(o.material);o.receiveShadow=true
   if(o.material.transparent){o.material.depthWrite=false;o.material.forceSinglePass=true}
   if(o.material.name==='Glass'||o.material.name==='Windshield')o.material.opacity=.84
   if(o.material.name==='Backlight')o.material.opacity=.61
  })
  this.body=player.scene;scene.add(this.body)
  this.cockpit=dash.scene
  this.body.add(dash.scene)
  this.mats={}
  this.body.traverse(o=>{
   if(!o.isMesh)return
   const m=o.material
   if(m.name==='Paint'){
    o.material=this.mats.Paint||lacquer(m)
    paint(o.material,cfg.paint)
   }
   if(m.transparent){o.material.depthWrite=false;o.material.forceSinglePass=true}
   if(m.name==='Backlight')o.renderOrder=2
   o.castShadow=!m.transparent;o.receiveShadow=true;this.mats[m.name]=o.material
  })
  this.applyRims=wheelFinish(this.body,inserts.scene)
  this.updateClock=cabinDetails(this)
  this.mats.Tail.emissiveIntensity=1.6
  this.mats.Glass.opacity=.63
  this.mats.Glass.roughness=.113
  this.mats.Backlight.opacity=.435
  this.mats.Backlight.roughness=.086
  this.mats.Windshield.opacity=.64
  this.mats.Windshield.roughness=.077
  for(const name of ['GrainedABS','HornRubber','MouldedRim','SteeringFoam','Fascia','VentABS','ControlGrip']){
   const m=this.mats[name]
   if(m)m.color.multiplyScalar(1.19)
  }
  this.puddleCamera=new T.PerspectiveCamera()
  this.puddleTarget=new T.WebGLRenderTarget(512,288,{type:ren.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  this.lastPuddle=-100
  this.mirrors=new MirrorSet(this.body)
  this.reflectors=this.mirrors.group
  this.mirrorTarget=this.mirrors.items[0].target
  // Thin light scattering around the two rear lamp units.
  const blur=document.createElement('canvas').getContext('2d')
  blur.canvas.width=blur.canvas.height=96
  let glow=blur.createRadialGradient(48,48,1,48,48,48)
  glow.addColorStop(0,'rgba(255,60,21,.78)');glow.addColorStop(.24,'rgba(255,31,9,.36)');glow.addColorStop(1,'rgba(242,7,0,0)')
  blur.fillStyle=glow;blur.fillRect(0,0,96,96)
  this.glare=new T.SpriteMaterial({map:new T.CanvasTexture(blur.canvas),depthWrite:false,blending:T.AdditiveBlending,transparent:true})
  for(let sign of [-1,1]){
   const o=new T.Sprite(this.glare);o.position.set(sign*.672,.717,1.975);o.scale.set(.256,.111,1);this.body.add(o)
  }
  this.wheels=['FL','FR','RL','RR'].map(n=>this.body.getObjectByName(n))
  this.calipers=['CaliperFL','CaliperFR'].map(n=>this.body.getObjectByName(n))
  this.shaft=this.body.getObjectByName('Steering')
  this.needles=['Speed','RPM','Temp'].map(n=>this.body.getObjectByName(n))
  let ctx=document.createElement('canvas').getContext('2d')
  ctx.canvas.width=256;ctx.canvas.height=256
  let brush=ctx.createRadialGradient(128,128,45,128,128,128)
  brush.addColorStop(0,'rgba(8,4,0,.94)');brush.addColorStop(.63,'rgba(8,4,0,.61)');brush.addColorStop(1,'rgba(8,4,0,0)')
  ctx.fillStyle=brush;ctx.fillRect(0,0,256,256)
  let shadowTex=new T.CanvasTexture(ctx.canvas)
  const ao=this.ao=new T.Mesh(new T.PlaneGeometry(3.13,6.12).rotateX(-PI/2),new T.MeshBasicMaterial({map:shadowTex,transparent:true,opacity:.93,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}))
  this.scene.add(ao)
  const footprint=new T.PlaneGeometry(.61,1.12).rotateX(-PI/2)
  this.contacts=this.wheels.map(w=>{
   const contact=new T.Mesh(footprint,ao.material)
   contact.position.set(w.position.x,.002,w.position.z)
   ao.add(contact);return contact
  })
  this.uniforms={lamps:{value:0},wind:{value:1},pavement:{value:0},rain:{value:0},t:{value:0},vehicle:{value:this.body.position},yaw:{value:0},stopping:{value:0},puddleMap:{value:this.puddleTarget.texture},puddleVP:{value:new T.Matrix4()},reflectWet:{value:0},day:{value:+cfg.day}}
  this.weather=new Weather(this)
  this.rooks=new Rooks(this)
  this.film=new Film(this)
  this.glazing=new Glazing(this)
  this.spray=new Spray(this.scene)
  this.landmarks={fuel:fuel.scene,mill:mill.scene,cafe:cafe.scene,tractor:tractor.scene}
  for(const g of Object.values(this.landmarks))g.traverse(o=>{
   if(!o.isMesh)return
   const m=o.material
   o.castShadow=!m.transparent;o.receiveShadow=true
   if(m.transparent){m.depthWrite=false;m.forceSinglePass=true}
   if(m.name==='Forecourt asphalt'){
    m.onBeforeCompile=s=>{
     s.uniforms.overcast=this.uniforms.day
     s.vertexShader='varying vec3 yardPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n yardPos=position;')
     s.fragmentShader='varying vec3 yardPos;uniform float overcast;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      float damp=smoothstep(.011,.09,diffuseColor.g);
      float dark=smoothstep(1.81,5.25,abs(yardPos.z-1.15));
      roughnessFactor=mix(.656,.286,damp*dark);
      diffuseColor.rgb*=1.-.24*dark;
     `).replace('#include <opaque_fragment>',`
      float bands=cos((yardPos.x-.49)*1.194);
      float falloff=exp(-.094*pow(abs(yardPos.z-1.15),2.))*(1.-smoothstep(4.31,9.,abs(yardPos.x)));
      outgoingLight+=vec3(.86,.95,1.)*falloff*(.115+.043*bands)*(.11+diffuseColor.g)*(1.-.85*overcast);
      #include <opaque_fragment>`)
    }
   }
  })
  this.wagon=wagon.scene
  this.wagon.traverse(o=>{
   if(!o.isMesh)return
   o.receiveShadow=true
   if(o.material.transparent){o.material.forceSinglePass=true;o.material.depthWrite=false}
  })
  this.sedan=new T.LOD()
  this.sedan.addLevel(trafficBody,0)
  this.sedan.addLevel(sedan.scene,44,.16)
  this.smallSedan=sedan.scene
  this.shelter=bus.scene;this.stops=stops
  this.shelter.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true}})
  this.load(route,geo);this.resize()
 }
 load(route,geo){
  this.applyRims(this.cfg.rims)
  paint(this.mats.Paint,this.cfg.paint)
  this.spray.clear()
  if(this.world){
   this.world.meadow.dispose();this.world.horizon.dispose();this.world.harvest.dispose();this.world.verge.dispose();this.world.grove.dispose();this.events.reset();this.scene.remove(this.events.drone,this.world.peaks)
   for(let g of this.world.tiles.values()){releaseTile(g);this.scene.remove(g)}
   this.world.peaks.children.forEach(o=>{o.geometry.dispose();o.material.dispose()})
   this.world.mat.road.userData.maps.forEach(m=>m.dispose())
   for(const o of [this.events.drone,this.events.models[0]])o.traverse(b=>{if(b.isMesh&&b.material!==this.ao.material){b.geometry.dispose();b.material.dispose()}})
   for(const o of this.events.models.slice(1))o.traverse(b=>{if(b.isMesh&&['Paint','Brake'].includes(b.material.name))b.material.dispose()})
   for(let m of Object.values(this.world.mat)){m.map?.dispose();m.normalMap?.dispose();m.dispose()}
  }
  let roads=this.roads=new Roads(this.cfg.seed,route,geo)
  this.car=new Car(roads,this.cfg)
  this.world=new World(this.scene,roads,this.uniforms,this.shelter,this.stops,this.landmarks)
  this.world.configure(this.cfg);this.acc=0
  this.world.update(this.car.x,this.car.z,this.cfg.high,true)
  this.events=new Events(this.scene,this.world,this.cfg.high?this.sedan:this.smallSedan,this.wagon,this.ao)
  this.lastPuddle=-100;this.zoom=0;this.follow=this.car.a;this.view=0;this.orbit=0;this.tilt=0;this.clock=0
  this.weather.reset(this)
 }
 async atmosphere(){
  const cfg=this.cfg,scene=this.scene,day=cfg.day
  const tex=this.maps[day]??=await new RGBELoader().loadAsync(url(day?'day.hdr':'sunset.hdr'))
  tex.mapping=T.EquirectangularReflectionMapping
  scene.environment=tex
  scene.environmentIntensity=day?.43:.315
  scene.environmentRotation.y=day?2.9:1.981
  scene.fog.color.set(day?0x9ea9b2:0xb9a395)
  this.light.color.set(day?0xf5f9ff:0xffc882)
  this.light.intensity=day?1.15:2.2
  this.ren.toneMappingExposure=.87
  if(!this.sky){
   this.sky=new T.Mesh(new T.SphereGeometry(5100,48,32),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{storm:{value:0},mist:{value:0},pulse:{value:0},hdr:{value:tex},day:{value:+day},t:{value:0}},
    vertexShader:`varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float t,day,storm,mist,pulse; uniform sampler2D hdr; varying vec3 dir;
    void main(){
     vec3 n=normalize(dir);float horiz=atan(n.z,n.x)*.15915494+.5;
     vec2 uv=vec2(fract(horiz+mix(.314,.47,day)+sin(t*.018)*.008),.5+asin(max(.023,n.y))*.483);
     vec3 light=texture2D(hdr,uv).rgb*mix(.11,.164,day);
     vec3 haze=mix(vec3(.71,.436,.26),vec3(.39,.46,.54),day);
     light=mix(light,vec3(dot(light,vec3(.299,.587,.114))),.29);
     float sunset=(1.-day)*exp(-9.*abs(n.y));
     light*=mix(vec3(.67,.795,1.),vec3(1.58,.81,.39),sunset);
     vec3 solar=normalize(vec3(.255,.071,-1.));
     float d=distance(n,solar);
     vec3 atmosphere=mix(haze,light,smoothstep(-.034,.095,n.y));
     atmosphere+=vec3(1.,.51,.19)*(1.-day)*(1.-storm)*(.37*exp(-7.*d)+1.4*exp(-46.*d)+8.*(1.-smoothstep(.007,.009,d)));
     float luma=min(.95,dot(light,vec3(.23,.66,.11)));
     vec3 cold=vec3(.285,.347,.417);
     vec3 cloud=mix(cold,vec3(.49,.606,.74)*(.042+luma*.65),smoothstep(.0,.28,n.y));
     atmosphere=mix(atmosphere,cloud,storm*.944);
     atmosphere=mix(atmosphere,cold,mist*(1.-.6*smoothstep(.03,.46,n.y)))+pulse*vec3(.75,.85,1.);
     gl_FragColor=vec4(atmosphere,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`
   }));this.sky.renderOrder=-5;scene.add(this.sky)
  }
  this.sky.material.uniforms.hdr.value=tex;this.sky.material.uniforms.day.value=+day
 }
 resize(){
  this.applyRims?.(this.cfg.rims)
  if(this.seatTone)shadeCloth(this.seatTone,this.cfg.fabric)
  let w=innerWidth,h=innerHeight,high=this.cfg.high,ultra=high&&this.cfg.ultra
  this.world?.configure(this.cfg)
  const side=ultra?3072:1536,shadow=this.light.shadow
  if(shadow.mapSize.width!==side){
   shadow.mapSize.set(side,side);shadow.map?.dispose();shadow.map=null
   const extent=ultra?37:25
   Object.assign(shadow.camera,{left:-extent,right:extent,bottom:-extent,top:extent})
   shadow.camera.updateProjectionMatrix()
  }
  this.mirrors?.quality(this.cfg)
  this.glazing?.resize(this.cfg)
  this.ren.setPixelRatio(Math.min(ultra?Math.max(1.25,devicePixelRatio):devicePixelRatio,ultra?2:high?1.45:.83,(ultra?3840:high?2160:1366)/w))
  this.ren.setSize(w,h,false);this.camera.aspect=w/h;this.film?.resize(this)
  const factor=Math.min(1,(ultra?1152:640)/Math.max(w,h))
  this.puddleTarget?.setSize(Math.round(w*factor),Math.round(h*factor))
  this.lastPuddle=-100
  this.ren.shadowMap.enabled=high
  if(this.previousQuality!==high){
   detailLevel(this.body,high)
   this.previousQuality=high
   this.scene.traverse(o=>{if(o.isMesh)o.material.needsUpdate=true})
  }
 }
 rescue(){
  const c=this.car,near=this.roads.near(c.x,c.z,c.y)
  let p=near.p
  if(!p){
   let best=Infinity
   for(let l of this.roads.lines.values())for(let b of l.pts){let d=(b.x-c.x)**2+(b.z-c.z)**2;if(d<best){best=d;p=b}}
  }
  let a=Math.atan2(p.rz,p.rx),s=cos(c.a-a)>0?1:-1
  c.reset({y:this.roads.height(p.x,p.z)+(p.lift||0),x:p.x+p.rx*1.52*s,z:p.z+p.rz*1.52*s,a:a+(s>0?0:PI)})
  this.follow=c.a;this.orbit=0;this.tilt=0
 }
 restart(){
  this.car=new Car(this.roads,this.cfg)
  this.events.reset();this.events.inited=false
  this.lastPuddle=-100;this.follow=this.car.a
  this.acc=this.orbit=this.tilt=this.clock=0
  this.weather.reset(this)
  this.world.update(this.car.x,this.car.z,this.cfg.high,true)
  this.frame(1/60,{})
 }
 frame(dt,input){
  if(this.car.crash)return
  this.acc+=Math.min(.2,dt)
  let c=this.car
  while(this.acc>=step){
   c.tick(input);this.events.tick(step,c,this.cfg.events)
   this.acc-=step;this.clock+=step
   if(c.crash){this.acc=0;break}
  }
  this.world.update(c.x,c.z,this.cfg.high)
  this.draw(dt)
 }
 draw(dt){
  const c=this.car,b=this.body,cam=this.camera,inside=this.view===1,axis=new V(0,.28,1).normalize()
  this.uniforms.t.value=this.clock;this.uniforms.yaw.value=c.a;this.uniforms.stopping.value=c.brake
  this.sky.material.uniforms.t.value=this.clock
  b.position.set(c.x,c.y+.009,c.z);b.rotation.set(c.pitch,-c.a,c.roll,'YXZ')
  const grade=(x,z)=>this.roads.deck(x,z,c.y)
  this.ao.position.set(c.x,grade(c.x,c.z)+.094,c.z)
  this.ao.rotation.set(grade(c.x+sin(c.a),c.z-cos(c.a))-grade(c.x,c.z),-c.a,grade(c.x+cos(c.a),c.z+sin(c.a))-grade(c.x,c.z),'YXZ')
  this.wheels.forEach((o,i)=>{
   o.position.y=.29+c.wheels[i].dy
   const caliper=this.calipers[i];if(caliper){caliper.position.y=o.position.y;caliper.rotation.y=-c.steer}
   o.rotation.set(c.wheels[i].angle,i<2?-c.steer:0,0,'YXZ')
  })
  if(inside)this.updateClock()
  this.reflectors.visible=inside;this.cockpit.visible=inside||this.cfg.high
  this.shaft.setRotationFromAxisAngle(new V(0,.42,1).normalize(),-c.steer*6.37)
  this.needles.forEach((o,i)=>o.setRotationFromAxisAngle(axis,i===2?-.81:-4.18879*clamp(i?c.rpm/8000:c.speed/220)))
  this.mats.Brake.emissiveIntensity=c.brake?4.7:.34
  if(this.mats.Reverse)this.mats.Reverse.emissiveIntensity=c.gear<0?3:.6
  this.mats.Windshield.visible=!inside
  this.glare.visible=this.cfg.lens&&!inside
  this.glare.opacity=(this.cfg.day?.073:.16)+c.brake*.31
  this.light.position.copy(b.position).add(new V(this.cfg.day?28:16.575,this.cfg.day?46:6.5,-65))
  this.light.target.position.copy(b.position)
  this.weather.update(this,dt)
  this.rooks.update(this)
  this.follow+=(c.a-this.follow)*(1-Math.exp(-dt*6))
  if(inside){
   cam.position.copy(b.localToWorld(new V(-.36,1.172,.237).add(this.weather.motion)))
   cam.quaternion.copy(b.quaternion).multiply(new T.Quaternion().setFromEuler(new T.Euler(-.182+this.tilt,-this.orbit,0,'YXZ')))
   cam.fov=(cam.aspect<1?72:62)-this.zoom*16
  }else{
   const a=this.follow+this.orbit,far=this.view===2,d=(far?8.8:5.9)-this.zoom*2.15+Math.max(0,1-cam.aspect)*3,h=(far?3.92:2.14)-this.zoom*.55
   cam.position.set(c.x-sin(a)*d,c.y+h+this.tilt*4-c.pitch*d*.62,c.z+cos(a)*d)
   cam.position.y=Math.max(cam.position.y,grade(cam.position.x,cam.position.z)+.55)
   const lead=2*(1-clamp(this.zoom))
   cam.lookAt(c.x+sin(a)*lead,c.y+(far?.78:.74)+c.pitch*lead,c.z-cos(a)*lead)
   cam.fov=(far?56:49)+Math.min(7,c.speed*.048)-this.zoom*5
  }
  cam.updateProjectionMatrix();this.sky.position.copy(cam.position)
  this.uniforms.reflectWet.value=0;this.uniforms.day.value=+this.cfg.day
  this.spray.update(this)
  setGloss(this.mats.Paint,this.cfg)
  this.world.proxy(true,c.x,c.z)
  this.glazing.prepare(this,dt)
  this.film.capture(this)
  if(inside)this.mirrors.capture(this)
  else for(const item of this.mirrors.items)item.last=-100
  if(this.cfg.high){
   if(Math.abs(this.clock-this.lastPuddle)>(this.cfg.ultra?0:.038)||this.lastPuddleView!==this.view||this.lastZoom!==this.zoom||this.drag||Math.abs(this.orbit-this.lastPuddleAngle)>.006)this.reflection()
   this.uniforms.reflectWet.value=1
  }
  this.world.proxy(false)
  this.glazing.render(this,()=>this.film.draw(this))
 }
 // Planar projection uses the local grade below the car. Keep the matrix in
 // sync with the captured texture even on frames when no pass is necessary.
 reflection(){
  const {ren,scene,ao,camera:cam,puddleCamera:virtual,world}=this
  const n=new V(0,1,0).applyQuaternion(ao.quaternion)
  virtual.position.copy(cam.position).sub(ao.position).reflect(n).add(ao.position)
  virtual.up.set(0,1,0).applyQuaternion(cam.quaternion).reflect(n)
  virtual.lookAt(cam.getWorldDirection(new V()).reflect(n).add(virtual.position))
  virtual.projectionMatrix.copy(cam.projectionMatrix);virtual.updateMatrixWorld()
  this.uniforms.puddleVP.value.multiplyMatrices(virtual.projectionMatrix,virtual.matrixWorldInverse)
  let hidden=[ao,...[...world.verge.cells.values()].filter(g=>g.visible)]
  for(let root of world.tiles.values())for(let o of root.children){
   if(o.visible&&o.material&&(o.material.name==="Archive"||o.material===world.mat.terrain||o.material===world.mat.road||o.material===world.mat.shadows))hidden.push(o)
  }
  if(this.cockpit.visible)hidden.push(this.cockpit)
  if(this.reflectors.visible)hidden.push(this.reflectors)
  hidden.forEach(o=>o.visible=false)
  ren.shadowMap.autoUpdate=false
  ren.setRenderTarget(this.puddleTarget)
  ren.render(scene,virtual)
  ren.setRenderTarget(null);ren.shadowMap.autoUpdate=true
  hidden.forEach(o=>o.visible=true)
  this.lastPuddle=this.clock;this.lastPuddleView=this.view;this.lastPuddleAngle=this.orbit;this.lastZoom=this.zoom
 }
}
