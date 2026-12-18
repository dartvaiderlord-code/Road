import * as T from './lib/three.module.min.js'
const V=T.Vector3, up=new V(0,1,0),eye=new V(-.36,1.172,.237)
const signed=(a,p)=>Math.sign(a)*Math.abs(a)**p

// Off-axis projection through the four edges of the mirror. Camera right is
// the opposite of the mirror's local +X, hence one horizontal UV reversal.
// Body coordinates and normal bisectors are shared with model/lanos/make.py.
export function mirrors(group,side){
 const p=side?new V(.925*side,.953,-.545):new V(0,1.252,-.329)
 const target=side?new V(.162*side,-.091,1):new V(0,-.045,1)
 const toEye=eye.clone().sub(p).normalize()
 const normal=target.normalize().add(toEye).normalize()
 const x=up.clone().cross(normal).normalize(),y=normal.clone().cross(x)
 const basis=new T.Matrix4().makeBasis(x,y,normal)
 const width=side?.098:.123,height=side?.051:.0298
 const g=new T.CircleGeometry(1,80),{position,uv}=g.attributes
 for(let i=0;i<position.count;i++){
  const a=signed(position.getX(i),side?.68:.39),b=signed(position.getY(i),side?.68:.39)
  position.setXY(i,a*width,b*height)
  uv.setXY(i,.5-a*.5,.5+b*.5)
 }
 const targetMap=new T.WebGLRenderTarget(side?320:384,side?168:96)
 const glass=new T.Mesh(g,new T.MeshBasicMaterial({map:targetMap.texture,color:0xe6edf3,fog:false}))
 glass.name=side===0?'Interior mirror':side<0?'Left mirror':'Right mirror'
 glass.position.copy(p);glass.quaternion.setFromRotationMatrix(basis)
 group.add(glass)
 // A shorter virtual eye distance approximates a convex side mirror.
 // Keep the centre ray fixed and preserve both the pitch and roll of the car.
 const virtual=eye.clone().sub(p).reflect(normal).multiplyScalar(side?(side<0?.36:.235):1)
 const cx=virtual.dot(x),cy=-virtual.dot(y),dist=-virtual.dot(normal)
 const cam=new T.PerspectiveCamera()
 cam.position.copy(p).add(virtual)
 cam.quaternion.copy(glass.quaternion).multiply(new T.Quaternion().setFromAxisAngle(up,Math.PI))
 cam.near=dist+.004;cam.far=5800
 const f=cam.near/dist
 cam.projectionMatrix.makePerspective((cx-width)*f,(cx+width)*f,(cy+height)*f,(cy-height)*f,cam.near,cam.far)
 cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
 cam.updateMatrix()
 // Explicit matrices allow rendering the camera while the mirror is hidden.
 cam.matrixAutoUpdate=false;cam.matrixWorldAutoUpdate=false
 return {side,glass,target:targetMap,cam,last:-100}
}

export class MirrorSet{
 constructor(body){
  this.group=new T.Group()
  body.add(this.group)
  this.items=[0,-1,1].map(side=>mirrors(this.group,side))
  this.frustum=new T.Frustum();this.vp=new T.Matrix4()
 }
 quality(cfg){
  const front=cfg.ultra?768:cfg.high?512:320,side=cfg.ultra?512:cfg.high?320:192
  for(const entry of this.items){
   entry.target.setSize(entry.side?side:front,entry.side?Math.round(side*.52):Math.round(front*.25))
   entry.last=-100
  }
 }
 capture(game){
  const {camera,ren,scene,clock,body,cfg}=game
  camera.updateMatrixWorld()
  this.frustum.setFromProjectionMatrix(this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  const previous=ren.getRenderTarget(),shadows=ren.shadowMap.autoUpdate
  this.group.visible=false;ren.shadowMap.autoUpdate=false
  this.group.updateWorldMatrix(true,true)
  try{
   for(const item of this.items){
    const {cam,glass,side,target}=item
    if(!this.frustum.intersectsObject(glass)){item.last=-100;continue}
    const interval=cfg.ultra?0:cfg.high?(side?.053:.033):.098
    if(clock>=item.last&&clock-item.last<interval)continue
    cam.matrixWorld.multiplyMatrices(body.matrixWorld,cam.matrix)
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
    ren.setRenderTarget(target);ren.render(scene,cam)
    item.last=clock
   }
  }finally{
   this.group.visible=true;ren.setRenderTarget(previous);ren.shadowMap.autoUpdate=shadows
  }
 }
}
