import * as T from './lib/three.module.min.js'
import {random,hash} from './roads.js'
const V=T.Vector3,{sin,cos,PI}=Math,tau=PI*2
// A library of crowns built from curved, tapered limbs with terminal shoots.
// One draw per material and species. Bark and leaves have their own LOD.
function silhouette(type){
 const tall=type===0,shrub=type===4,r=random(type,54,24)
 const trunk=new T.CylinderGeometry(.065,shrub?.29:.19,shrub?2.54:7.41,5).translate(0,shrub?1.27:3.71,0)
 const c=[]
 for(let i=0;i<trunk.attributes.position.count;i++)c.push(.59,.55,.49)
 trunk.setAttribute('color',new T.Float32BufferAttribute(c,3))
 const shape=new T.IcosahedronGeometry(1,0),p=shape.attributes.position
 const pos=[],col=[],nor=[],tone=[[.115,.137,.035],[.193,.116,.032],[.074,.049,.022],[.25,.182,.047],[.114,.125,.027]][type]
 for(let j=0;j<5;j++){
  const a=j*2.39,y=shrub?2.8+r()*2.9:4.29+j*1.12
  const spread=tall?.52:shrub?2.52:1.75
  const w=(tall?1.19:shrub?3.9:type===2?1.36:2.45)*(.68+r()*.4)
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),z=p.getZ(i),v=p.getY(i)
   const f=(.34+.064*y+.19*v)*(.81+.28*r())
   pos.push(x*w+cos(a)*spread,v*(tall?2.43:2)+y,z*w+sin(a)*spread)
   col.push(tone[0]*f,tone[1]*f,tone[2]*f)
   nor.push(x,.36+v,z)
  }
 }
 shape.dispose()
 const g=new T.BufferGeometry()
 for(const [key,a] of [['position',pos],['color',col],['normal',nor]])g.setAttribute(key,new T.Float32BufferAttribute(a,3))
 g.setAttribute('uv',new T.BufferAttribute(new Float32Array(pos.length/3*2),2))
 g.normalizeNormals();return [trunk,g]
}
function specimen(type,detail,variant,distant){
 const aspen=type===0,oak=type===1,bare=type===2,shrub=type===4
 const r=random(type,variant,503),leafUV=[],bark=[],buv=[],bc=[],bi=[],pos=[],col=[],nor=[],li=[]
 function limb(a,b,r0,r1,sides,level){
  const n=b.clone().sub(a).normalize(),u=new V(0,0,1).cross(n).normalize(),v=n.clone().cross(u)
  const base=bark.length/3,scale=a.distanceTo(b),light=.72+r()*.42
  for(let i=0;i<=sides;i++){
   const k=i/sides*tau,d=u.clone().multiplyScalar(cos(k)).addScaledVector(v,sin(k))
   const shade=light*(.95+.13*sin(3*k))
   for(let j=0;j<2;j++){
    const p=j?b:a,t=(j?r1:r0)*(1+.08*sin(4*k+level))
    bark.push(p.x+t*d.x,p.y+t*d.y,p.z+t*d.z)
    buv.push(i/sides*Math.max(.1,r0*4),(p.y*.6+scale*j*.19))
    const b0=shade*(p.y<.03?.41:1)
    if(type===3&&level<=1)bc.push(b0*3.22,b0*3.51,b0*3.6)
    else bc.push(b0*1.05,b0*.98,b0*.91)
   }
   if(i){const k=base+2*i;bi.push(k-2,k,k-1,k,k+1,k-1)}
  }
 }
 const shift=r()-.5,twist=r()-.5
 function stem(t){return new V(t*shift+.08*sin(t*9),10*t,t*twist+.083*sin(t*11))}
 const tint=[[.171,.175,.057],[.265,.145,.041],[.133,.075,.025],[.33,.24,.086],[.17,.145,.047]][type]
 function spray(p,size,lit,seed){
  const count=distant?8:detail?39:19
  for(let k=0;k<count;k++){
   let a=tau*r(),s=size*Math.sqrt(r()),z=(r()-.47)*size*1.64
   const x=p.x+s*cos(a),y=p.y+z,u=p.z+s*sin(a)
   const rad=(distant?.292:detail?.064:.13)*(.67+r()*.86)*(shrub?2.3:1)
   const l=rad*(oak?1.57:1.28),w=rad*(oak?1:.81),b=a+r()*3,h=(r()-.66)*l
   const dx=cos(b)*l,dz=sin(b)*l,ox=-sin(b)*w,oz=cos(b)*w
   const c=lit*(.56+.9*r())*(.87+.34*z/size),m=pos.length/3
   const yellow=.74+r()*.56
   function point(X,Y,Z,f){
    pos.push(X,Y,Z);nor.push(.52*cos(a)+x*.11,.69+z*.51,.52*sin(a)+u*.11)
    col.push(tint[0]*c*f*yellow,tint[1]*c*f,tint[2]*c*f)
   }
   point(x-dx,y-h,u-dz,.58);point(x-ox,y+w*.36,u-oz,.93)
   point(x+dx,y+h,u+dz,1.24);point(x+ox,y+w*(seed-.5),u+oz,.86)
   leafUV.push(-1,0,0,-1,1,0,0,1)
   li.push(m,m+1,m+2,m,m+2,m+3)
  }
 }
 const steps=distant?5:detail?14:9
 for(let n=0;n<steps;n++){
  const t=n/steps,s=(n+1)/steps
  limb(stem(t),stem(s),(.018+.165*(1-t))*(n===0?1.64:1),.018+.165*(1-s),detail?10:6,0)
 }
 if(detail)for(let k=0;k<8;k++){
  const a=k*tau/8
  limb(stem(.046),new V(.45*cos(a),.108,.45*sin(a)),.141,.053,6,0)
 }
 const branches=distant?(aspen?20:14):aspen?35:shrub?23:bare?16:21
 for(let j=0;j<branches;j++){
  const t=(j+r())/branches,a=j*2.399+r()*.64
  const p=stem((shrub?.012:aspen?.161:.235)+t*(shrub?.58:aspen?.74:.63))
  const length=(aspen?1.02:oak?3.19:shrub?5:3.26)*(.63+r()*.51)*(1-t**3*.49)
  const height=Math.min(10.47-p.y,(.56+r()*.61)*(shrub?5.3:aspen?2.58:2.43))
  const mid=p.clone().add(new V(cos(a)*length*.56,height*.34,sin(a)*length*.54))
  const end=p.clone().add(new V(cos(a)*length,height,sin(a)*length))
  const dia=(aspen?.043:.079)*(1.-t*.52)
  limb(p,mid,dia,dia*.64,detail?6:4,1);limb(mid,end,dia*.65,.014,5,1)
  const n=distant?4:aspen?5:8
  for(let k=0;k<n;k++){
   let g=k/n,d=a+(k%2?1:-1)*(.46+r()*1.08)
   const span=(aspen?.48:shrub?1.86:1.13)*(.51+.82*r())
   const origin=g<.5?p.clone().lerp(mid,.37+g*1.22):mid.clone().lerp(end,(g-.5)*2)
   let tip=origin.clone().add(new V(cos(d)*span,(r()-.31)*span+.14,sin(d)*span))
   limb(origin,tip,dia*.33,.009,detail?4:3,2)
   const lit=(.45+tip.y*.055)*(g*.31+.82)*(.69+r()*.49)
   const scale=aspen?.355:shrub?1.1:.624
   if(!bare)spray(tip,scale,lit,r())
   if(detail||bare&&!distant)for(let m=0;m<(bare?6:2);m++){
    const f=d+2.18*m+r(),l=span*(.19+.44*r())
    const b=tip.clone().add(new V(cos(f)*l,(r()-(type===3?.79:.19))*l,sin(f)*l))
    limb(tip,b,.011,.0029,3,3)
    if(!bare)spray(b,scale*.76,lit*.95,r())
    else for(let h of [-1,1])limb(b,b.clone().add(new V(.157*h,.17+r()*.21,.19*h*r())),.005,.0015,3,3)
   }
  }
 }
 function buffer(p,c,i,uv,normals){
  const g=new T.BufferGeometry()
  const set=(name,list,stride=3)=>g.setAttribute(name,new T.Float32BufferAttribute(list,stride))
  set('position',p);set('color',c);g.setIndex(i)
  if(uv)set('uv',uv,2)
  if(normals){set('normal',normals);g.normalizeNormals()}else g.computeVertexNormals()
  return g
 }
 return [buffer(bark,bc,bi,buv),pos.length?buffer(pos,col,li,leafUV,nor):null]
}
export class Grove{
 constructor(world,manager){
  const map=(name,srgb)=>{
   const tex=new T.TextureLoader(manager).load(url('bark_willow_'+name+'.jpg'))
   tex.wrapS=tex.wrapT=T.RepeatWrapping
   if(srgb)tex.colorSpace=T.SRGBColorSpace
   tex.anisotropy=4;return tex
  }
  this.world=world;this.stock=new Map();this.batches=[];this.live=new Map()
  this.bark=new T.MeshStandardMaterial({side:T.DoubleSide,map:map('Diffuse',true),normalMap:map('nor_gl'),normalScale:new T.Vector2(.83,.83),vertexColors:true,roughness:.89})
  this.leaf=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  this.leaf.onBeforeCompile=s=>{
   s.uniforms.drizzle=world.uniforms.rain;s.uniforms.weatherWind=world.uniforms.wind;s.uniforms.gustTime=world.uniforms.t;s.uniforms.cool=world.uniforms.day
   s.vertexShader='uniform float gustTime,weatherWind;varying vec3 blade;varying float gold;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec3 loc=(instanceMatrix*vec4(position,1.)).xyz;
    blade=vec3(uv,1.-smoothstep(7.,24.,length(loc-cameraPosition)));
    float phase=dot(loc.xz,vec2(.34,.18));
    float wind=.083*sin(phase+gustTime*1.66)+.037*sin(3.5*phase+gustTime*3.03+loc.y);
    transformed.x+=weatherWind*wind*position.y*.136;
    transformed.z+=.028*sin(phase*4.4+gustTime*1.91+loc.y);
    gold=pow(max(0.,dot(normalize(loc-cameraPosition),normalize(vec3(.255,.09,-1.)))),5.);
   `)
   s.fragmentShader='varying vec3 blade;varying float gold;uniform float cool,drizzle;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    // Backlit leaves transmit a different spectrum from reflected light.
    // Fade their midrib and lateral veins once smaller than one pixel.
    float vein=0.;
    float foot=max(length(fwidth(blade.xy)),.002);
    if(blade.z>.001){
     float rib=abs(blade.y);
     float lateral=abs(fract((blade.x-.57*rib)*4.5)-.5);
     vein=blade.z*(1.-smoothstep(.085,.45,foot))*
       (.18*(1.-smoothstep(.018,.054,rib))+.074*(1.-smoothstep(.03,.138,lateral)));
    }
    vec3 through=mix(vec3(.18,.217,.132),vec3(.38,.458,.175),gl_FrontFacing?0.:1.);
    float transmission=gold*(1.-.73*cool)*(1.-.78*drizzle);
    outgoingLight=outgoingLight*(1.-.155*drizzle)+diffuseColor.rgb*(through+transmission*vec3(1.23,.72,.28)+vein);
    #include <opaque_fragment>`)
  }
 }
 clear(){
  for(const b of this.batches){this.world.scene.remove(b);b.dispose()}
  this.batches=[]
 }
 update(x,z,q,initial){
  const r=this.world.treeDetail
  if(!initial&&this.q===q&&this.r===r&&Math.hypot(x-this.x,z-this.z)<5)return
  const previous=this.live
  this.live=new Map();this.batches=[]
  this.q=q;this.x=x;this.z=z
  this.r=r
  const groups=new Map()
  for(const tile of this.world.tiles.values()){
   const trees=tile.userData.grove
   if(!trees?.length)continue
   const geo=tile.userData.farTrees.geometry
   const index=[],near=[]
   for(const t of trees){
    const dist=Math.hypot(x-t.x,z-t.z)
    if(dist>r||dist>this.world.treeDistance){
     if(t.type!==4)for(let j of [t.first,t.first+4])index.push(j,j+1,j+2,j,j+2,j+3)
     continue
    }
    if(t.type!==4)for(let j of [t.first,t.first+4])near.push(j,j+1,j+2,j,j+2,j+3)
    const distant=dist>[36,73,102][q],detail=dist<[12,26,38][q]
    const variant=detail?(t.roll>.5?1:0):0
    const remote=dist>[91,156,201][q]
    const key=remote?t.type+'|outline|true':t.type+'|'+detail+'|'+variant+'|'+distant
    if(!this.stock.has(key))this.stock.set(key,remote?silhouette(t.type):specimen(t.type,detail,variant,distant))
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(t)
   }
   if(geo.index){
    const current=geo.index
    if(!current.count)continue
    current.array.set(index);current.array.set(near,index.length);current.needsUpdate=true;geo.userData.visibleCount=index.length
    geo.setDrawRange(0,index.length)
   }
  }
  const m=new T.Matrix4(),v=new V(),c=new T.Color()
  for(const [key,items] of groups){
   this.stock.get(key).forEach((geo,k)=>{
    if(!geo)return
    // Reuse instance data when crossing a streaming-cell boundary.
    const tag=key+'#'+k
    let b=previous.get(tag)
    if(b&&b.instanceMatrix.count>=items.length){
     previous.delete(tag)
    }else{
     const capacity=2**Math.ceil(Math.log2(Math.max(4,items.length)))
     b=new T.InstancedMesh(geo,k?this.leaf:this.bark,capacity)
     b.instanceMatrix.setUsage(T.DynamicDrawUsage)
     this.world.scene.add(b)
    }
    this.live.set(tag,b);b.count=items.length;b.boundingSphere=null;b.boundingBox=null
    b.castShadow=!key.endsWith('|true');b.receiveShadow=true
    items.forEach((t,i)=>{
     const h=t.h*.1,w=h*(.82+t.roll*.54)
     b.setMatrixAt(i,m.makeRotationY(t.x*1.11+t.z).scale(v.set(w,h,w*(1.17-.31*t.roll))).setPosition(t.x,t.y,t.z))
     const sun=hash(Math.round(t.x*9),Math.round(t.z*8),13)
     b.setColorAt(i,k?c.setRGB(.62+sun*.64,.77+sun*.24,.65+sun*.21):c.setScalar(.87+.34*sun))
    })
    b.instanceMatrix.needsUpdate=true;b.instanceColor.needsUpdate=true
    this.batches.push(b)
   })
  }
  for(const old of previous.values()){this.world.scene.remove(old);old.dispose()}
 }
 // Small offscreen views only need the outline and colour of the canopy.
 proxy(enabled){
  for(const b of this.batches)b.visible=!enabled
  for(const tile of this.world.tiles.values()){
   const geo=tile.userData.farTrees?.geometry
   if(geo?.userData.visibleCount!=null)geo.setDrawRange(0,enabled?geo.index.count:geo.userData.visibleCount)
  }
 }
 dispose(){
  this.clear();this.live.clear()
  this.bark.map.dispose();this.bark.normalMap.dispose();this.bark.dispose();this.leaf.dispose()
  for(const pair of this.stock.values())pair.forEach(g=>g?.dispose())
 }
}
