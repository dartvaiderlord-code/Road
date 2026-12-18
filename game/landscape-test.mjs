import assert from 'node:assert/strict'
import {Roads} from './dist/roads.js'
import {planPlot} from './dist/scenery.js'
import {makePane} from './dist/glazing.js'
import * as T from './dist/lib/three.module.min.js'
const eye=new T.Vector3(-.36,1.172,.237)
for(let i=0;i<4;i++){
 const pane=makePane(i)
 const {cam,p,n}=pane
 const signed=x=>x.clone().sub(p).dot(n)
 assert(Math.abs(signed(cam.position)+signed(eye))<1e-6)
 const d=eye.clone().lerp(cam.position,.5)
 assert(Math.abs(signed(d))<1e-6)
 const projected=p.clone().applyMatrix4(pane.vp)
 assert(Math.abs(projected.x)+Math.abs(projected.y)<1e-6)
 pane.target.dispose()
}
const roads=new Roads(71)
const sites=new Map()
for(const x of [-1100,0,1100]){
 roads.stream(x,0,5)
 const i=Math.round(x/128)
 for(let u=i-5;u<=i+5;u++)for(let v=-7;v<=7;v++){
  const lot=planPlot(roads,u,v)
  if(!lot)continue
  if(sites.has(u+','+v))assert.deepEqual(sites.get(u+','+v),lot)
  sites.set(u+','+v,lot)
  roads.plots.set(u+','+v,lot)
  for(const a of [-lot.w,0,lot.w])for(const b of [-lot.d,0,lot.d]){
   const X=lot.x+lot.c*a+lot.s*b,Z=lot.z-lot.s*a+lot.c*b
   assert.equal(roads.height(X,Z),lot.y)
   assert(roads.near(X,Z).d>5.5)
  }
  for(let k=0;k<=128;k+=4)for(const d of [0,128]){
   let X=u*128+k,Z=v*128+d
   assert.equal(roads.height(X,Z),roads.terrain(X,Z))
   X=u*128+d;Z=v*128+k
   assert.equal(roads.height(X,Z),roads.terrain(X,Z))
  }
 }
}
roads.stream(4400,1400);roads.stream(0,0)
const lot=planPlot(roads,0,-2)
assert.equal(lot.kind,'fuel')
assert.deepEqual(lot,sites.get('0,-2'))
assert.equal(planPlot(roads,-1,-2).kind,'mill')
assert.equal(planPlot(new Roads(71,{roads:[[[37,48],[37.01,48]]]}),0,-2),undefined)
roads.paving=(x,z)=>roads.yard(x,z)
assert.equal(roads.sample(lot.x,lot.z).surface,'wet')
console.log('Four reflected eyes, station access, deterministic plots and',sites.size,'terrain joins passed')
