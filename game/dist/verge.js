import * as T from './lib/three.module.min.js'
import {random,clamp} from './roads.js'
import {pixel} from './city.js'
const {cos,sin,PI}=Math, size=12, tau=2*PI
// Curved individual blades, low broad leaves and flowering stems. The middle
// distance uses fewer segments of the very same plants, never crossed cards.
function plant(kind,detail){
 const rnd=random(kind,43,144),pos=[],col=[],nor=[],idx=[]
 function point(x,y,z,c,nx,nz){
  pos.push(x,y,z);col.push(c,c,c*.97);nor.push(nx,1,nz)
 }
 const broad=kind===2
 for(let b=0;b<(detail?(broad?10:17):7);b++){
  const a=rnd()*tau,x=cos(a),z=sin(a),radius=rnd()*.154
  const height=(.16+.326*rnd())*(broad?.66:1),spread=.071+.186*rnd()
  const w=(.004+rnd()*.006)*(broad?2.45:1)*(detail?1:1.55)
  const tint=.48+.68*rnd(),twist=rnd()*2-.93
  const steps=detail?4:2
  for(let n=0;n<=steps;n++){
   const t=n/steps,e=a+twist*t,ox=cos(e),oz=sin(e),s=radius+spread*t*t
   const span=w*(broad?.29+sin(t*PI)*.96:1-t**1.83)
   const y=-.034+height*t*(1+.66*spread-.66*spread*t)+sin(PI*t)*.085
   const k=pos.length/3,colour=(.145+t**.8*.91)*tint
   point(s*x-oz*span,y,s*z+ox*span,colour,ox*.7,oz*.7)
   if(n<steps)point(s*x+oz*span,y-.002,s*z-ox*span,colour*.84,ox*.7,oz*.7)
   if(n){idx.push(k-2,k-1,k);if(n<steps)idx.push(k,k-1,k+1)}
  }
 }
 if(kind===1||broad){
  const h=broad?.417:.576
  for(let k=0;k<(detail?2:1);k++){
   const x=rnd()*.203-.07,z=rnd()*.18-.09
   let b=pos.length/3
   point(0,-.04,0,.115,0,0);point(.008,-.04,.003,.13,0,0)
   point(x,h,z,1.1,0,0);point(x+.006,h,z+.002,1.25,0,0)
   idx.push(b,b+1,b+2,b+2,b+1,b+3)
   const count=detail?11:3
   for(let j=0;j<count;j++){
    const t=j/count,a=j*2.39,y=h-.107*(1-t)*(broad?.2:1),u=.018*cos(a),v=.018*sin(a)
    const X=x*y/h,Z=z*y/h
    b=pos.length/3
    point(X,y,Z,.91,0,0);point(X+u-v*.38,y+.022,Z+v+u*.38,1.05,0,0)
    point(X+u*1.6,y+(broad?.02:.059),Z+v*1.6,1.3,0,0)
    point(X+u+v*.38,y+.022,Z+v-u*.38,1.07,0,0)
    idx.push(b,b+1,b+2,b,b+2,b+3)
   }
  }
 }
 const g=new T.BufferGeometry()
 for(const [k,a] of [['position',pos],['color',col],['normal',nor]])g.setAttribute(k,new T.Float32BufferAttribute(a,3))
 g.setIndex(idx);g.normalizeNormals();return g
}
export class Verge{
 constructor(scene,world,uniforms){
  this.scene=scene;this.world=world;this.cells=new Map()
  this.plants=[0,1,2].map(k=>[plant(k,false),plant(k,true)])
  this.range={value:54};this.near={value:54}
  this.debris=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  const m=this.mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  m.name='Steppe'
  m.onBeforeCompile=s=>{
   Object.assign(s.uniforms,{seasonTime:uniforms.t,extent:this.near,weatherWind:uniforms.wind,carPos:uniforms.vehicle,day:uniforms.day})
   s.vertexShader='uniform float seasonTime,extent,weatherWind;uniform vec3 carPos;varying float gold;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec3 root=instanceMatrix[3].xyz;
    vec3 blade=(instanceMatrix*vec4(transformed,1.)).xyz;
    float h=max(0.,blade.y-root.y);
    float gust=sin(dot(blade.xz,vec2(.52,.21))+seasonTime*2.25)+.6*cos(blade.z*.82-seasonTime*1.94);
    gust*=weatherWind;
    float fade=smoothstep(extent*.63,extent,length(cameraPosition.xz-root.xz));
    vec2 shift=vec2(.26+gust*.226,.104*gust)*h*h;
    vec2 delta=root.xz-carPos.xz;
    float contact=1.-smoothstep(.85,1.6,length(delta));
    shift+=delta*h*contact*.69;
    vec3 offset=vec3(shift.x,-h*(.09*abs(gust)+contact*.58+fade)-.19*fade,shift.y);
    transformed+=offset*mat3(instanceMatrix)/vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz));
    gold=smoothstep(.04,.51,h)*pow(max(0.,dot(normalize(blade-cameraPosition),normalize(vec3(.255,.09,-1.)))),4.);
   `)
   s.fragmentShader='varying float gold;uniform float day;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    outgoingLight+=diffuseColor.rgb*(vec3(.47,.43,.365)+gold*(1.-day)*vec3(.76,.57,.23));
    #include <opaque_fragment>`)
  }
 }
 build(i,j,detail,quality,thin){
  const x0=i*size,z0=j*size,road=this.world.roads,r=random(i,j,road.seed+210)
  const group=new T.Group(),buckets=[[],[],[]],pos=[],col=[],idx=[]
  const amount=Math.round((quality===2?1230:quality?786:368)*(thin?.29:1))
  for(let k=0;k<amount;k++){
   const x=x0+r()*size,z=z0+r()*size,n=road.near(x,z)
   const gap=n.line?n.d-n.line.w:50
   const tile=this.world.tile(x,z)?.userData
   if(tile?.stops.some(o=>Math.hypot(o.x-x,o.z-z)<3.05))continue
   const p=tile?.mask?pixel(tile.mask,x,z):0
   if((p&255)>65||p>65535)continue
   if(this.world.roads.yard(x,z)||tile?.lots?.some(a=>a.kind!=='fuel'&&a.kind!=='mill'&&Math.abs(x-a.x)<(a.clear||6.8)&&Math.abs(z-a.z)<(a.clear||6.8)))continue
   const y=road.height(x,z,n)
   if(gap<.21+r()*.4){
    if(n.lift>.12||r()<.4||gap<-(.15+r()*.92))continue
    const a=r()*tau,dx=cos(a),dz=sin(a)
    const base=pos.length/3,scale=(.011+r()**3*.049),v=.05+r()*.15
    const leaf=r()<.39,ground=y+(n.line?.kind==='asphalt'?.078:.066)
    const hue=leaf?[v*1.47,v*.59,v*.114]:[v*.93,v*.92,v*.83]
    const sides=leaf?5:6
    pos.push(x,ground+scale*(leaf?.14:.47),z);col.push(...hue)
    for(let b=0;b<sides;b++){
     const l=tau*b/sides,X=scale*cos(l),Z=scale*sin(l)*(leaf?.42:.76)
     pos.push(x+X*dx-Z*dz,ground+r()*.009,z+Z*dx+X*dz)
     const light=.38+r()*.58
     col.push(hue[0]*light,hue[1]*light,hue[2]*light)
     idx.push(base,base+1+b,base+1+(b+1)%sides)
    }
    continue
   }
   const patch=sin(x*.49+z*.2)+sin(z*.69-x*.21)+.45*sin(z*2.5+x*.76)
   if(patch<-.52-r()*1.61)continue
   const h=(.46+.76*r()+patch*.19)*(.56+.44*clamp(gap*.4))
   const green=sin(z*.43+x*.39)+sin(x*.14-z*.28)+r()*1.2
   const kind=r()<.077?2:r()<.115&&green<1.46?1:0
   const tone=kind===2?[.091,.122,.035]:green<.27?[.301,.216,.095]:green>1.3?[.127,.151,.048]:[.196,.178,.058]
   buckets[kind].push([x,y-.025,z,r()*tau,.68+r()*.87,Math.max(.16,h),tone,(.66+.6*r())*(kind===1?1.06:1)])
  }
  if(pos.length){
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.setIndex(idx);geo.computeVertexNormals()
   const stones=new T.Mesh(geo,this.debris);stones.receiveShadow=true;group.add(stones)
  }
  const m=new T.Matrix4(),c=new T.Color(),sc=new T.Vector3()
  buckets.forEach((list,k)=>{
   if(!list.length)return
   const mesh=new T.InstancedMesh(this.plants[k][+detail],this.mat,list.length)
   list.forEach(([x,y,z,a,w,h,tone,f],id)=>{
    mesh.setMatrixAt(id,m.makeRotationY(a).scale(sc.set(w,h,w)).setPosition(x,y,z))
    mesh.setColorAt(id,c.setRGB(...tone).multiplyScalar(f))
   })
   mesh.userData.kind=k;mesh.receiveShadow=true
   group.add(mesh)
  })
  group.userData={quality,detail,thin}
  this.scene.add(group);return group
 }
 release(g){
  for(const m of g.children)if(m.isInstancedMesh)m.dispose();else m.geometry.dispose()
  this.scene.remove(g)
 }
 update(x,z,high,ultra,initial){
  let X=Math.floor(x/size),Z=Math.floor(z/size)
  const q=ultra?2:high?1:0,far=Math.min(this.world.grassDistance,[45,62,76][q]),rad=Math.ceil((far+8)/size)
  this.near.value=far;this.range.value=this.world.grassDistance
  const pending=[]
  for(const [key,mesh] of this.cells){
   let [i,j]=key.split(',').map(Number)
   if(Math.hypot(i*size+6-x,j*size+6-z)>far+19||mesh.userData.quality!==q){
    this.release(mesh);this.cells.delete(key)
   }
  }
  for(let i=X-rad;i<=X+rad;i++)for(let j=Z-rad;j<=Z+rad;j++){
   const key=i+','+j,d=Math.hypot(i*size+6-x,j*size+6-z)
   if(d>far+10)continue
   const detail=d<(ultra?20:high?14:7)
   const mesh=this.cells.get(key)
   const thin=d>(ultra?51:high?41:26)+(mesh&&!mesh.userData.thin?6:0)
   if(!mesh||mesh.userData.thin!==thin)pending.push({key,i,j,d,detail,thin,mesh})
   else if(mesh.userData.detail!==detail){
    for(const o of mesh.children)if(o.isInstancedMesh)o.geometry=this.plants[o.userData.kind][+detail]
    mesh.userData.detail=detail
   }
  }
  pending.sort((a,b)=>a.d-b.d)
  for(const {key,i,j,detail,thin,mesh} of pending.slice(0,initial?Infinity:5)){
   if(mesh)this.release(mesh)
   this.cells.set(key,this.build(i,j,detail,q,thin))
  }
 }
 dispose(){
  for(const mesh of this.cells.values())this.release(mesh)
  this.cells.clear();this.mat.dispose();this.debris.dispose()
  this.plants.flat().forEach(g=>g.dispose())
 }
}
