import * as T from './lib/three.module.min.js'
import {random,hash} from './roads.js'
const {cos,sin,PI,hypot}=Math,tau=2*PI
// One folded leaf, recurved stem, cupped inflorescence and two irregular
// whorls of ray florets. Behind the first rows use a coarser seed head.
function sunflower(fine){
 const p=[],col=[],ids=[],rgb=new T.Color(),r=random(3,62,281)
 function vertex(x,y,z,c,t=1){
  rgb.setHex(c).multiplyScalar(t)
  col.push(rgb.r,rgb.g,rgb.b);p.push(x,y,z)
  return p.length/3-1
 }
 function link(a,b,c,d){ids.push(a,b,c,a,c,d)}
 const count=fine?5:3,layers=fine?5:2
 for(let k=0;k<=layers;k++){
  const t=k/layers,m=p.length/3
  for(let i=0;i<count;i++){
   const a=tau*i/count,b=m+i,c=m+(i+1)%count
   vertex(.018*cos(a),1.48*t-.052,.018*sin(a)+.082*t**6,0x6f7629,.3+.6*t)
   if(k)link(b-count,b,c,c-count)
  }
 }
 for(let i=0;i<(fine?10:6);i++){
  const a=i*2.39,b=.201+.113*r(),h=.31+i*(fine?.098:.17)
  const pt=(t,w,y,c)=>vertex(cos(a)*b*t-w*sin(a),h+y,sin(a)*b*t+w*cos(a),i%3?0x63742c:0x728032,c*h*.85)
  const A=pt(0,0,0,.39),B=pt(.54,-.093,.101,.81),C=pt(1,0,-.076,1),D=pt(.54,.093,.104,.83)
  if(fine){
   const E=pt(.46,0,.139,.92),F=pt(.8,.047,.039,1.22),G=pt(.8,-.052,.041,1.22)
   link(A,B,G,E);link(E,F,D,A);link(G,C,F,E)
  }else link(A,B,C,D)
 }
 const ring=(a,d,f,c,t=1)=>vertex(cos(a)*d,1.43+sin(a)*d*.971-f*.244,.107+sin(a)*d*.244+f*.971,c,t)
 const n=fine?22:9,hub=ring(0,0,.023,0x4a2d0c),back=ring(0,0,-.051,0x4c5c24)
 for(let j=0;j<n;j++){
  const a=tau*j/n,b=tau*(j+1)/n
  const i=ring(a,.094,0,0x61360c),k=ring(b,.094,0,0x795015)
  ids.push(hub,i,k,back,k,i)
  for(let v=0;v<(fine?2:1);v++){
   const theta=(a+b)*.5+v*PI/n,half=(fine?.17:.38),length=.13+.031*r()
   const hue=v?0xd59317:0xffbc22
   link(ring(theta,.074,.012,hue,.69),ring(theta-half,.113,.002,hue,1.03),ring(theta,length,.041*r()-.032,hue,1.48),ring(theta+half,.11,.004,hue,1.21))
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.setIndex(ids)
 geo.computeVertexNormals();return geo
}
function flock(time){
 const geo=new T.BufferGeometry(),pts=[],idx=[],ph=[]
 for(let n=0;n<19;n++){
  const j=pts.length/3
  for(const [x,y,z] of [[-.61,.13,.24],[-.27,.14,-.11],[-.23,.09,.13],[0,0,-.22],[0,0,.19],[.27,.14,-.11],[.23,.09,.13],[.61,.13,.24],[0,0,.36]]){
   pts.push(x,y,z);ph.push(n)
  }
  for(const k of [0,1,2,1,3,4,1,4,2,3,5,4,4,5,6,5,7,6,2,6,8])idx.push(j+k)
 }
 geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setAttribute('phase',new T.Float32BufferAttribute(ph,1));geo.setIndex(idx)
 const m=new T.MeshBasicMaterial({side:T.DoubleSide,color:0x302e2b})
 m.onBeforeCompile=s=>{
  s.uniforms.flight=time
  s.vertexShader='uniform float flight;attribute float phase;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   float a=flight*.095+phase*.051+.053*sin(phase*11.1+flight*.41);
   float lift=sin(21.*phase+flight*.95);
   transformed.y+=abs(position.x)*(.73*sin(phase*11.+flight*18.)*smoothstep(-.4,.9,lift)-.19);
   float radius=74.+7.*cos(phase*26.)+5.*sin(phase*8.+flight*.71);
   vec2 flightDir=vec2(cos(a),-sin(a));
   transformed.xz=vec2(sin(a),cos(a))*(radius+position.x)-flightDir*position.z;
   transformed.y+=2.8*sin(phase*34.+flight*.91)+1.2*lift;
  `)
 }
 const mesh=new T.Mesh(geo,m);mesh.frustumCulled=false;return mesh
}
export class Harvest{
 constructor(world){
  this.world=world;this.geo=[sunflower(false),sunflower(true)]
  this.mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  const u=world.uniforms
  this.mat.onBeforeCompile=s=>{
   Object.assign(s.uniforms,{gustTime:u.t,weatherWind:u.wind,centre:u.vehicle,range:world.verge.range})
   s.vertexShader='uniform float gustTime,range,weatherWind;uniform vec3 centre;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec3 loc=instanceMatrix[3].xyz;
    float bend=sin(loc.x*.71+loc.z*.33+gustTime*1.72)+.47*sin(gustTime*2.56-loc.z*.61);
    float h=max(0.,position.y);
    float reach=min(91.,range+min(18.,range*.43));
    transformed.z+=h*h*(.024*bend*weatherWind+.016);
    transformed.x+=h*h*bend*.017*weatherWind;
    transformed.y-=1.91*smoothstep(.86*reach,reach,length(centre.xz-loc.xz));
   `)
   s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
    outgoingLight+=diffuseColor.rgb*(.255+.17*abs(normal.x));
    #include <opaque_fragment>`)
  }
  this.flock=flock(u.t)
  world.scene.add(this.flock)
 }
 clear(){
  for(const mesh of this.batches||[]){mesh.dispose();this.world.scene.remove(mesh)}
  this.batches=[]
 }
 update(x,z,q,force){
  const reach=Math.min(77,this.world.grassDistance)
  const fx=Math.floor((x+220)/440)*440,fz=Math.floor((z+120)/440)*440-106
  this.flock.position.set(fx-36,this.world.roads.height(fx,fz)+19,fz-68)
  this.flock.visible=hypot(x-fx,z-fz-68)<Math.min(280,this.world.distance-30)
  if(!force&&this.q===q&&this.r===reach&&hypot(x-this.x,z-this.z)<4)return
  this.q=q;this.x=x;this.z=z;this.r=reach
  this.clear()
  const groups=new Map(),obj=new T.Object3D(),col=new T.Color()
  for(const tile of this.world.tiles.values()){
   const t=tile.userData,field=t.flowers
   if(!field||hypot(field.x-x,field.z-z)>reach+76)continue
   const r=random(field.x,field.z,74)
   for(let i=0;i<field.w;i++)for(let j=0;j<field.d;j++){
    const a=field.x-field.w/2+i+r()*.238,b=field.z+(j-field.d*.5)*.615+r()*.18
    const d=hypot(x-a,z-b)
    if(d>reach+24||hash(i,j,10)<(q?.134:.39)||this.world.roads.near(a,b).d<6.7)continue
    if(t.lots.some(l=>Math.abs(a-l.x)<(l.clear||8.5)&&Math.abs(b-l.z)<(l.clear||8.5)))continue
    if(t.stops.some(l=>hypot(a-l.x,b-l.z)<4.4))continue
    // Group by field sector so a crop behind the camera costs no vertices.
    const fine=+(d<[8,18,27][q])
    if(!fine&&d>[14,29,39][q]&&hash(i,j,54)<.46)continue
    const key=Math.floor(a/21)+','+Math.floor(b/21)+','+fine
    if(!groups.has(key))groups.set(key,{fine,list:[]})
    groups.get(key).list.push([a,b])
   }
  }
  for(const {fine:k,list} of groups.values()){
   const mesh=new T.InstancedMesh(this.geo[k],this.mat,list.length)
   list.forEach(([a,b],n)=>{
    const roll=hash(a*17|0,b*31|0,77)
    obj.position.set(a,this.world.roads.height(a,b)-.027,b)
    obj.rotation.y=-.83+roll*.87+.28*sin(.55*a+.18*b)
    obj.scale.set(.91+roll*.31,.81+hash(a*8|0,b*18|0,56)*.32,.93+.24*roll);obj.updateMatrix()
    mesh.setMatrixAt(n,obj.matrix)
    mesh.setColorAt(n,col.setRGB(.84+.44*roll,.94+.15*roll,.93+.17*roll))
   })
   mesh.castShadow=!!k;mesh.receiveShadow=true;mesh.userData.fine=k;this.batches.push(mesh);this.world.scene.add(mesh)
  }
 }
 dispose(){
  this.clear();this.mat.dispose();this.geo.forEach(g=>g.dispose())
  this.flock.material.dispose();this.flock.geometry.dispose();this.world.scene.remove(this.flock)
 }
}
