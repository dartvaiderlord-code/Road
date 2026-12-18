import {textile,shadeCloth} from './textile.js'
import {refineModel} from './refine.js'
import * as T from './lib/three.module.min.js'
import {GLTFLoader} from './lib/GLTFLoader.js'
import {RGBELoader} from './lib/RGBELoader.js'
// Colours are visual approximations, not factory paint codes. The albedo in
// the GLB holds the neutral rain & dust film, not a baked body colour.
export const finishes=[
 ['panna','Панакота','#d6cbb6',.89],['pearl','Молочный белый','#f5f4ed',.29],
 ['silver','Серебро','#bbcad1',.98],['graphite','Графит','#56595e',.95],
 ['black','Чёрный оникс','#222329',.57],['garnet','Гранат','#871f2d',.87],
 ['blue','Сапфир','#244876',.88],['green','Тёмная хвоя','#255148',.92]
]
// Enamel tint and roughness belong to the rim, independently of the car paint.
// The original dish, barrel, bolts, valve and hub are common to all variants.
export const rims=[
 ['grey','Грязно-серые · 16',0x92928c,.49,.48],
 ['silver','Серебристые · 14',0xd1d4d7,.36,.61],
 ['graphite','Графитовые · 12',0x56595b,.435,.56]
]
export function wheelFinish(body,library){
 const options={
  silver:library.getObjectByName('Disc14').geometry,
  graphite:library.getObjectByName('Disc12').geometry
 }
 const sets=['FL','FR','RL','RR'].map(name=>{
  const wheel=body.getObjectByName(name)
  const vent=wheel.children.find(o=>o.material?.name==='Stamped vents')
  const face=wheel.children.find(o=>o.material?.name==='Pressed steel')
  return {vent,face,standard:vent.geometry,side:name[1]==='L'?-1:1}
 })
 return value=>{
  const [id,,colour,rough,metal]=rims.find(row=>row[0]===value)||rims[0]
  for(const {vent,face,standard,side} of sets){
   vent.geometry=options[id]??standard
   vent.scale.x=id==='grey'?1:side
   for(const {material:m} of [vent,face]){
    m.color.setHex(colour);m.roughness=rough;m.metalness=metal
   }
  }
 }
}
export function lacquer(m){
 const coat=new T.MeshPhysicalMaterial()
 T.MeshStandardMaterial.prototype.copy.call(coat,m)
 coat.clearcoat=.91;coat.clearcoatRoughness=.103;coat.roughness=m.roughnessMap?1:.255
 return coat
}
export function paint(material,id){
 const [,name,hex,metal]=finishes.find(x=>x[0]===id)||finishes[0]
 if(material){material.color.set(hex);material.metalness=material.metalnessMap?metal:metal*.58}
 return name
}
// The clear layer is independent of the pigment and the road film.
// A tiny nonzero coat keeps the shader permutation constant.
export function setGloss(m,cfg){
 if(!m)return
 const f=cfg.reflections?cfg.reflectivity:0
 m.clearcoat=f?Math.min(1,.54+.45*f):.00001
 m.clearcoatRoughness=f?.117-.036*f:.48
 m.roughness=(m.roughnessMap?1:.23)*(f?1.06-f*.172:1.9)
 m.specularIntensity=f?.74+.26*f:.06
}
// Small on-demand turntable. No animation loop, no network requests when
// the settings are closed. All thumbnails use the actual in-game mesh.
let booth
async function studio(){
 const [model,dash,env,inserts]=await Promise.all([new GLTFLoader().loadAsync(url('car.glb')),new GLTFLoader().loadAsync(url('cockpit.glb')),new RGBELoader().loadAsync(url('day.hdr')),new GLTFLoader().loadAsync(url('inserts.glb'))])
 const ren=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
 ren.setSize(996,424,false);ren.toneMapping=T.ACESFilmicToneMapping;ren.toneMappingExposure=.96
 env.mapping=T.EquirectangularReflectionMapping
 const scene=new T.Scene(),car=model.scene,cam=new T.PerspectiveCamera(26,996/424,.06,26)
 scene.environment=env;scene.environmentIntensity=.54;scene.environmentRotation.y=1.86
 const light=new T.DirectionalLight(0xffefd9,2.1);light.position.set(-2,4,3)
 const rim=new T.DirectionalLight(0xdce9ff,1.66);rim.position.set(1,2,-3)
 scene.add(light,rim,new T.HemisphereLight(0xd9e6ef,0xaf9079,1),car)
 const applyRims=wheelFinish(car,inserts.scene)
 const tone={value:new T.Color()}
 let enamel
 car.add(dash.scene)
 if(!matchMedia("(pointer:coarse)").matches)refineModel(car)
 car.traverse(o=>{
  if(!o.isMesh)return
  const m=o.material
  if(m.name==='Upholstery'||m.name==='Trim')textile(m,tone)
  if(m.name==='Paint')o.material=enamel??=lacquer(m)
  if(m.transparent){m.depthWrite=false;m.forceSinglePass=true}
  if(m.name==='Brake')m.emissiveIntensity=.1
  if(m.name==='Glass'||m.name==='Windshield')m.opacity=.67
 })
 const c=document.createElement('canvas').getContext('2d')
 c.canvas.width=c.canvas.height=256
 const pen=c.createRadialGradient(128,128,22,128,128,128)
 pen.addColorStop(0,'#000');pen.addColorStop(.55,'#000b');pen.addColorStop(1,'#0000')
 c.fillStyle=pen;c.fillRect(0,0,256,256)
 const shadow=new T.Mesh(new T.PlaneGeometry(3.21,6.43).rotateX(-Math.PI*.5),new T.MeshBasicMaterial({map:new T.CanvasTexture(c.canvas),transparent:true,depthWrite:false}))
 scene.add(shadow)
 return {view:ren.domElement,draw(id,a,cfg){
  shadeCloth(tone,cfg.fabric)
  applyRims(cfg.rims)
  paint(enamel,id)
  setGloss(enamel,cfg)
  scene.environmentIntensity=cfg.reflections?.61:.52
  cam.position.set(Math.sin(a)*5.97,1.68,Math.cos(a)*5.97)
  cam.lookAt(0,.72,0);ren.render(scene,cam)
 }}
}
export function palette(){
 return '<section class="finish"><div class="turntable"><span>Daewoo Lanos</span></div><div class="finishLabel"><b>Цвет кузова</b><output id="paintName"></output></div><div class="swatches" role="group" aria-label="Цвет кузова">'+finishes.map(([id,n,c])=>'<button data-paint="'+id+'" title="'+n+'" aria-label="'+n+'" style="--enamel:'+c+'"></button>').join('')+'</div></section>'
}
export function picker(container,cfg,game,save){
 const wrap=container.querySelector('.turntable'),buttons=container.querySelectorAll('[data-paint]')
 let a=.79,handle,frame=0
 const render=()=>{
  if(handle&&!frame)frame=requestAnimationFrame(()=>{frame=0;if(wrap.isConnected)handle.draw(cfg.paint,a,cfg)})
 }
 function choose(id){
  cfg.paint=finishes.some(x=>x[0]===id)?id:finishes[0][0]
  container.querySelector('#paintName').textContent=paint(game?.mats?.Paint,cfg.paint)
  for(const b of buttons)b.setAttribute('aria-pressed',String(cfg.paint===b.dataset.paint))
  render()
 }
 for(const b of buttons)b.onclick=()=>{choose(b.dataset.paint);save()}
 choose(cfg.paint)
 ;(booth??=studio()).then(s=>{
  if(!wrap.isConnected)return
  handle=s;wrap.replaceChildren(s.view)
  wrap.tabIndex=0;wrap.setAttribute('aria-label','Осмотр автомобиля. Потяните в сторону или нажмите стрелку.')
  wrap.onpointerdown=e=>{
   wrap.setPointerCapture(e.pointerId)
   const start=a,x=e.clientX
   wrap.onpointermove=m=>{if(m.pointerId===e.pointerId){a=start-(m.clientX-x)*.013;render()}}
  }
  wrap.onlostpointercapture=()=>wrap.onpointermove=null
  wrap.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){a+=e.key==='ArrowLeft'?.3:-.3;render();e.preventDefault()}}
  render()
 }).catch(()=>{booth=null;wrap.hidden=true})
 return render
}
