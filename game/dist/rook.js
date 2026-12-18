import * as T from './lib/three.module.min.js'
import {mergeGeometries} from './lib/BufferGeometryUtils.js'
import {random,clamp} from './roads.js'
const {cos,sin,hypot,floor,max,min}=Math
function model(){
 const parts=[]
 function paint(g,hex,wing=false){
  const c=new T.Color(hex),p=g.attributes.position
  const color=[],feather=[]
  for(let i=0;i<p.count;i++){
   const h=p.getY(i)
   const f=.89+max(-.47,h*2.7)
   color.push(c.r*f,c.g*f,c.b*f);feather.push(+wing)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(color,3))
  g.setAttribute('primary',new T.Float32BufferAttribute(feather,1))
  parts.push(g)
 }
 function oval(x,y,z,a,b,c,rot,color){
  paint(new T.SphereGeometry(1,10,7).scale(a,b,c).rotateX(rot).translate(x,y,z),color)
 }
 oval(0,0,0,.065,.075,.136,.24,0x293041)
 oval(0,.068,-.113,.047,.05,.058,-.15,0x262531)
 oval(0,.055,-.146,.035,.035,.043,.15,0x878376)
 paint(new T.ConeGeometry(.021,.08,9).rotateX(-1.72).translate(0,.059,-.202),0x6d695f)
 for(const s of [-1,1]){
  oval(.042*s,.078,-.127,.006,.007,.006,0,0x070806)
  paint(new T.CylinderGeometry(.004,.006,.092,6).rotateX(-.15).translate(.027*s,-.097,.002),0x292527)
  oval(.027*s,-.139,-.017,.008,.005,.033,0,0x3e3736)
  for(let n=0;n<4;n++){
   const d=s*(n+.42)*.012
   paint(new T.SphereGeometry(1,6,4).scale(.014,.007,.117).rotateX(.24).rotateY(d*4).translate(d,-.044,.14),0x202431)
  }
  // Fan of primaries behind a thicker leading edge, anchored at the shoulder.
  for(let i=0;i<12;i++){
   const L=i/11,dist=i<6?.101+.027*i:.184+.061*sin(L*2.79)
   const x=.081+.025*i,z=.041-.008*i,turn=s*(.25+L*.99)
   paint(new T.SphereGeometry(1,7,5).scale(.038,.009,dist).rotateY(turn).translate(s*x,.027+.007*L,z),i>8?0x232531:0x303442,true)
  }
  paint(new T.SphereGeometry(1,10,6).scale(.179,.023,.075).translate(s*.207,.037,-.034),0x313644,true)
 }
 const merged=mergeGeometries(parts)
 for(const g of parts)g.dispose()
 return merged
}
// Birds are bound to the road cells. An approach starts a staggered takeoff
// and moving away does not put them back on the ground behind the vehicle.
export class Rooks{
 constructor(game){
  const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  const mesh=this.mesh=new T.InstancedMesh(model(),mat,56)
  mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const flight=this.flight=new T.InstancedBufferAttribute(new Float32Array(56*3),3)
  mesh.geometry.setAttribute('flight',flight)
  mat.onBeforeCompile=s=>{
   s.vertexShader='attribute vec3 flight;attribute float primary;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    if(primary>.5){
     float k=abs(position.x);
     float reach=clamp(k/.49,.0,1.);
     // Fold the wing back along the body on the ground.
     vec3 folded=vec3(sign(position.x)*(.046+.36*position.z+.028*reach),position.y-.025*k,k*.52-.068);
     float bend=flight.x-.38*reach*reach*sin(flight.z-1.6);
     vec3 spread=vec3(position.x*cos(bend),position.y+k*sin(bend),position.z+.018*sin(flight.z-.8));
     transformed=mix(folded,spread,flight.y);
    }
   `)
  }
  game.scene.add(mesh)
  this.obj=new T.Object3D();this.roosts=new Map()
 }
 find(game){
  const {roads:r,car:c}=game
  const x=floor(c.x/32),z=floor(c.z/32),seed=r.seed
  if(x===this.x&&z===this.z&&r===this.roads)return
  this.roads=r;this.x=x;this.z=z
  for(const [k,a] of this.roosts)if(hypot(a.x-c.x,a.z-c.z)>450)this.roosts.delete(k)
  const seen=new Set()
  for(let i=x-4;i<=x+4;i++)for(let j=z-4;j<=z+4;j++)for(const e of r.bins.get(i+','+j)||[]){
   const l=e.line
   if(seen.has(l))continue
   seen.add(l)
   const starter=!r.route&&seed===71&&l.key==='0:1:0'
   if(!starter&&l.len<95)continue
   const rng=random(floor(l.pts[0].x),floor(l.pts[0].z),seed+1535)
   if(!starter&&rng()>.255)continue
   const p=l.pts[starter?127:floor((.23+.46*rng())*l.pts.length)]
   if(!p||p.lift>.12||hypot(c.x-p.x,c.z-p.z)>165)continue
   const key=p.x+','+p.z
   if(this.roosts.has(key))continue
   const side=starter?-1:rng()>.5?1:-1
   const a={x:p.x,z:p.z,group:[],start:null}
   const size=3+floor(rng()*6)
   for(let k=0;k<size;k++){
    const u=(l.w+.17+rng()*.52)*side,v=(k-size*.5)*.84+(rng()-.5)*.6
    const px=p.x+u*p.rx-v*p.rz,pz=p.z+u*p.rz+v*p.rx
    a.group.push({x:px,y:r.sample(px,pz).y+.143,z:pz,wait:k*.046+rng()*.27,
      dir:Math.atan2(side*p.rx,-side*p.rz)+rng()*1.04-.52,offset:rng()*26,speed:7.6+3*rng()})
   }
   this.roosts.set(key,a)
  }
 }
 update(game){
  const {car:c,clock:t}=game
  if(c!==this.car){this.car=c;this.roosts.clear();this.roads=null}
  this.find(game)
  const o=this.obj
  let n=0
  for(const a of this.roosts.values()){
   const d=hypot(a.x-c.x,a.z-c.z)
   if(d>176)continue
   if(a.start===null&&(d<9+min(16,c.speed*.24)||game.weather.water>.69||
    game.events.traffic.some(v=>hypot(a.x-v.x,a.z-v.z)<11)))a.start=t
   if(a.start!==null&&t-a.start>14)continue
   for(const b of a.group){
    if(n>=56)break
    const elapsed=a.start===null?0:max(0,t-a.start-b.wait),id=b.offset
    const active=clamp(elapsed*5),lift=clamp(elapsed*2)
    const phase=elapsed*(24.6+1.6*cos(id))+id
    const glide=clamp(2.6-elapsed*.69+.94*sin(elapsed*2.08+id))
    const flap=sin(phase)*(.18+.64*glide)+.12
    const path=b.speed*(elapsed-.32*(1-Math.exp(-elapsed/.32)))
    const angle=b.dir+.22*sin(elapsed*.62+id)
    const h=7.8*(1-Math.exp(-elapsed*.421))+.94*elapsed
    o.position.set(b.x+path*sin(angle),b.y+h+lift*(.063*sin(phase)+.35*sin(.75*elapsed+id)),b.z-path*cos(angle))
    o.rotation.set(.26*sin(t*3.1+id)*(1-active)+.29*lift*Math.exp(-elapsed*.8),-angle-(1-active)*sin(id)*2,.25*lift*cos(elapsed*.62+id),'YXZ')
    o.scale.setScalar((.89+.14*cos(id))*clamp((13-elapsed)*.47))
    o.updateMatrix();this.mesh.setMatrixAt(n,o.matrix);this.flight.setXYZ(n++,flap,active,phase)
   }
  }
  this.mesh.count=n;this.mesh.visible=n>0;this.flight.needsUpdate=this.mesh.instanceMatrix.needsUpdate=true
 }
}
