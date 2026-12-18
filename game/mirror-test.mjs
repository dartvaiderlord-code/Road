import {strict as assert} from 'node:assert'
import * as T from './dist/lib/three.module.min.js'
import {MirrorSet} from './dist/mirrors.js'

const body=new T.Group()
const mirrors=new MirrorSet(body)
const matrices=new Set()
for(const cfg of [{},{high:true},{high:true,ultra:true}]){
 mirrors.quality(cfg)
 for(const yaw of [-2.7,0,1.9]){
  body.position.set(-1852.82,36.42,1312.11)
  body.rotation.set(.122,yaw,.091,'YXZ')
  body.updateMatrixWorld()
  for(const {side,cam,glass,target} of mirrors.items){
   cam.matrixWorld.multiplyMatrices(body.matrixWorld,cam.matrix)
   cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
   const {position,uv}=glass.geometry.attributes
   // Project every point of the physical glass through its own virtual
   // camera. Its UV must agree with the corresponding point in the buffer.
   for(let n=0;n<position.count;n++){
    const p=new T.Vector3().fromBufferAttribute(position,n)
    p.applyMatrix4(glass.matrixWorld)
    const origin=new T.Vector3().setFromMatrixPosition(cam.matrixWorld)
    const q=origin.lerp(p,20).project(cam)
    assert(Math.abs(uv.getX(n)-(q.x+1)*.5)<2e-6)
    assert(Math.abs(uv.getY(n)-(q.y+1)*.5)<2e-6)
   }
   const centre=glass.position.clone().sub(cam.position).normalize()
   assert(centre.z>.98)
   assert(Math.abs(centre.x/centre.z-.162*side)<1e-8)
   assert(Math.abs(centre.y/centre.z+(side?.091:.045))<1e-8)
   matrices.add(target.texture.uuid)
  }
 }
}
assert.equal(matrices.size,3)
console.log('All three mirrors agree with glass UVs under yaw, pitch and roll at each preset')
