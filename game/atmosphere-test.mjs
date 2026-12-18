import assert from 'node:assert/strict'
import * as T from './dist/lib/three.module.min.js'
import {Weather,forecast,glassPoint,pivots} from './dist/weather.js'
import {Horizon} from './dist/horizon.js'
import {Roads} from './dist/roads.js'
import {planPlot} from './dist/scenery.js'
import {Car} from './dist/physics.js'
const roads=new Roads(71)
const cfg={seed:71,day:true,weather:'cycle',wipers:'auto',openWindow:false,lights:'auto',lens:true,tc:true,abs:true,assist:true,power:1,spring:1,grip:1,sensitivity:1}
const set=keys=>Object.fromEntries(keys.split(' ').map(k=>[k,{value:0}]))
const g={cfg,roads,scene:new T.Scene(),body:new T.Group(),clock:0,car:new Car(roads,cfg),
 uniforms:set('t rain wind day pavement lamps'),sky:{material:new T.ShaderMaterial({uniforms:set('storm pulse mist')})},
 fill:new T.HemisphereLight(),light:new T.DirectionalLight(),world:{density:.00046,peaks:{}},mats:{Tail:{},Beam:{}}}
g.scene.fog=new T.FogExp2()
g.light.position.set(28,46,-65)
const w=new Weather(g)
const tick=(n=1)=>{
 for(let j=0;j<n;j++){
  g.clock+=.05;w.update(g,.05)
  assert(Number.isFinite(g.scene.fog.density)&&Number.isFinite(g.light.intensity))
  assert(w.motion.toArray().every(Number.isFinite))
  for(const a of w.arms)if(a.visible)for(const o of a.children)assert(o.position.toArray().every(Number.isFinite))
 }
}
let dry
for(const o of roads.lines.values()){
 if(o.kind!=='asphalt')continue
 dry=o.pts.find(({x,z})=>roads.sample(x,z).surface==='asphalt')
 if(dry)break
}
assert(dry)
const surface=()=>roads.sample(dry.x,dry.z).surface
tick()
assert.equal(surface(),'asphalt')
assert(!w.on)
tick(3100)
assert.equal(surface(),'wet')
assert(w.on&&w.passes>2&&w.thunder>0)
const passes=w.passes
tick(1900)
assert(w.passes>passes&&w.water<.01)
assert.equal(surface(),'asphalt')
cfg.weather='storm';cfg.openWindow=true;cfg.wipers='off';cfg.lights='off'
tick(120)
assert(w.drop>.99&&w.water>.9&&w.phase===0&&!w.on)
cfg.wipers='fast';cfg.lights='auto';cfg.openWindow=false
tick(53)
assert(w.phase>0&&w.on&&w.drop<.01)
cfg.weather='clear';cfg.lights='on';cfg.wipers='auto';tick(150)
assert(w.on&&w.phase===0&&w.water<.01)
for(const [x,y,l,a] of pivots)for(let k=0;k<=100;k++){
 const rad=a*k*.01
 const p=glassPoint(x+l*Math.cos(rad)-.055*Math.sin(rad),y+l*Math.sin(rad)+.055*Math.cos(rad))
 assert(p.y<1.346&&p.y>.795&&p.z>=-1.153&&p.z<-.4)
}
assert.equal(planPlot(roads,-1,-1).kind,'cafe')
for(let i=0;i<60;i++)assert.deepEqual(forecast('cycle',i,71),forecast('cycle',i,71))
const route=new Roads(71,{roads:[[[37,48],[37.075,48],[37.075,48.01]],[[37.061,48],[37.061,47.97]]]})
assert(!planPlot(route,-1,-1))
const world={roads:route,scene:g.scene,uniforms:{vehicle:{value:new T.Vector3()}},mat:{trees:{map:null}},core:1000,treeDistance:1400,distance:1400}
const h=new Horizon(world)
const segments=Array.from(h.paths.values()).reduce((count,a)=>count+a.length,0)
assert.equal(segments,Array.from(route.lines.values()).reduce((count,o)=>count+Math.ceil((o.pts.length-1)/5),0))
h.update(0,0,true)
const digest=()=>Array.from(h.tiles,([key,v])=>[key,v.children.map(cl=>[cl.geometry.attributes.position.count,cl.geometry.index.count])]).sort()
const own=digest()
assert(own.length>8)
h.update(4650,0,false);h.update(0,0,false)
assert.deepEqual(digest(),own)
world.distance=world.treeDistance=500;world.core=500
h.update(0,0,true);assert.equal(h.tiles.size,0)
h.dispose()
console.log('Rain cycle, lamps, side window, grip, arms and returning to a GPX sector verified.')
