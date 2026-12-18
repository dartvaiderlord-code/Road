import * as T from './lib/three.module.min.js'
import {localFeatures} from './features.js'
import {cover,pixel} from './city.js'
import {random,hash} from './roads.js'
import {avenues} from './scenery.js'
const {cos,sin,abs,hypot,floor,max,min}=Math
const span=512
function geometry(p,c,idx,uv){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('color',new T.Float32BufferAttribute(c,3))
 if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals();return g
}

// These low, folded silhouettes sit beyond the streamable terrain. Build
// both skylines in a single draw and keep a closed seam at the meridian.
function ridgeLayers(world){
 const p=[],col=[],idx=[],count=640,seed=world.roads.seed
 for(let layer=0;layer<2;layer++){
  const radius=layer?3230:4590
  const base=p.length/3,phase=hash(seed,layer,51)*6.283
  const height=a=>{
   let h=.009*sin(a*7+phase)+.006*cos(a*14-phase)+.004*sin(29*a+phase)
   h+=.0018*cos(67*a+phase)+.0011*sin(112*a-phase)+.00063*cos(187*a)
   return max(.003,(layer?.014:.028)+h)
  }
  for(let i=0;i<count;i++){
   const a=i*2*Math.PI/count,h=height(a)
   const facet=(height(a+.014)-height(a-.014))*14
   const x=sin(a)*radius,z=-cos(a)*radius
   const k=(layer?.96:1.13)+facet+.035*sin(91*a)
   p.push(x,-170,z,x,18+radius*h,z)
   col.push(.18,.16,.145,.096*k,.112*k,.119*k)
   const n=base+i*2,m=base+(i+1)%count*2
   idx.push(n,m,n+1,n+1,m,m+1)
  }
 }
 const mat=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})
 const ridges=new T.Mesh(geometry(p,col,idx),mat)
 ridges.frustumCulled=false
 return ridges
}
// The impostors use atmospheric distance even when the terrain draw
// radius is short. Fog and rainfall obscure the skyline progressively.
function shapeSkyline(world){
 const root=world.peaks
 root.add(ridgeLayers(world))
 for(const o of root.children){
  if(!o.material||!o.geometry?.attributes.color)continue
  const bank=o.material.isMeshBasicMaterial
  const mat=o.material
  mat.customProgramCacheKey=()=>bank?'v10-ridge':'v10-spoil'
  mat.onBeforeCompile=s=>{
   if(bank){
    s.vertexShader='varying float ridgeDepth;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n ridgeDepth=step(3900.,length(position.xz));')
    s.fragmentShader='varying float ridgeDepth;\n'+s.fragmentShader
   }
   s.uniforms.squall=world.uniforms.rain
   s.uniforms.veil=world.scene.userData.atmosphere?.mist||{value:0}
   s.fragmentShader='uniform float squall,veil;\n'+s.fragmentShader.replace('#include <fog_fragment>',`
    float highAir=smoothstep(-8.,${bank?'130.':'70.'},mistHeight);
    float rangeAir=${bank?'.86-.105*highAir+.118*ridgeDepth':'.78-.32*highAir'};
    float fadeAir=exp(-squall*squall*3.42-veil*veil*12.);
    // Merge the foundations with the valley haze before the geometry
    // meets the streamed terrain. Prevent a horizontal cut at short range.
    fadeAir*=smoothstep(-3.,51.,mistHeight);
    fadeAir*=1.-smoothstep(.59,.87,veil);
    gl_FragColor.rgb=mix(fogColor,gl_FragColor.rgb,(1.-rangeAir)*fadeAir);
   `)
  }
  if(bank)continue
  // Slag channels and weathered coal seams follow the actual slope.
  const g=o.geometry,v=g.attributes.position,c=g.attributes.color
  for(let j=0;j<v.count;j++){
   const x=v.getX(j),z=v.getZ(j),y=v.getY(j),a=Math.atan2(x,z)
   const channels=sin(33*a+.019*y)+.58*cos(58*a-.058*y)+.27*sin(83*a)
   const ledge=sin(.37*y+.43*sin(a*5)+.024*z)
   const grade=.88+.16*channels+.084*ledge+.037*sin(x*.61+z*.44)
   const l=c.getX(j)*grade
   const ash=max(0,ledge-.45)*.032
   c.setXYZ(j,l+ash,l*.92+ash*.63,l*.859+ash*.51)
  }
  c.needsUpdate=true
 }
}
// A coarse outer ring uses the same world coordinates, elevation function
// and road splines. Rings overlap vertically at the handoff so the ground
// stays closed while a 128 m sector loads.
export class Horizon{
 constructor(world){
  this.world=world;this.root=new T.Group();world.scene.add(this.root)
  this.tiles=new Map()
  // Index the simplified GPX/atlas segments once, including the last
  // partial segment in each polyline. Avoid scanning the route per sector.
  if(world.roads.route){
   this.paths=new Map()
   for(const line of world.roads.lines.values())for(let k=0;k+1<line.pts.length;k+=5){
    const a=line.pts[k],b=line.pts[min(k+5,line.pts.length-1)]
    const key=floor(a.x/span)+','+floor(a.z/span)
    if(!this.paths.has(key))this.paths.set(key,[])
    this.paths.get(key).push([a,b,line.w,line.kind==='asphalt'])
   }
  }
  this.ends={value:new T.Vector3()}
  const shader=(m,trees)=>{
   m.customProgramCacheKey=()=>trees?'silhouette-10':'hills-10'
   m.onBeforeCompile=s=>{
    const air=world.scene.userData.atmosphere
    if(air){
     s.uniforms.cloudSheet=air.cloudSheet
     s.uniforms.advection=air.advection
     s.uniforms.solar=air.solar
     s.uniforms.squall=world.uniforms.rain
     s.uniforms.daylight=world.uniforms.day
     s.vertexShader='varying vec2 canopy;\n'+s.vertexShader
     s.vertexShader=s.vertexShader.replace('#include <project_vertex>',`
      canopy=(position.xz-observer.xz)*.000078;
      #include <project_vertex>
     `)
     s.fragmentShader=`
      uniform vec2 advection;
      uniform vec3 solar;
      uniform sampler2D cloudSheet;
      uniform float squall,daylight;
      varying vec2 canopy;
     `+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 uvCloud=canopy+advection+solar.xz*(.115/(solar.y+.175));
      float passing=texture2D(cloudSheet,uvCloud).r;
      float shade=smoothstep(.33,.75,passing+.205*squall);
      diffuseColor.rgb*=mix(vec3(1.11,1.08,1.019),vec3(.69,.77,.89),shade);
      ${trees?'diffuseColor.rgb*=mix(vec3(1.13,.934,.79),vec3(.88,.96,1.05),daylight);':''}
     `)
    }
    s.uniforms.limits=this.ends;s.uniforms.observer=world.uniforms.vehicle
    s.vertexShader='uniform vec3 limits,observer;\n'+s.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     float distanceXZ=length(position.xz-observer.xz);
     float enter=smoothstep(limits.x-33.,limits.x+56.,distanceXZ);
     float exitH=1.-smoothstep(limits.${trees?'z':'y'}*.914,limits.${trees?'z':'y'},distanceXZ);
     transformed.y-=${trees?'28.*(1.-enter*exitH)':'(1.-enter)*6.+(1.-exitH)*29.'};
    `)
   }
   return m
  }
  this.soil=shader(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),false)
  this.woods=shader(new T.MeshBasicMaterial({map:world.mat.trees.map,vertexColors:true,side:T.DoubleSide,alphaTest:.32}),true)
 }
 build(i,j){
  const rd=this.world.roads,X=span*i,Z=span*j
  const root=new T.Group(),p=[],c=[],idx=[],r=random(i,j,rd.seed+463)
  const list=rd.features?localFeatures(rd.features,rd,X,Z,span):null
  const mask=list?.length?cover(list,X,Z,span):null
  const pt=(x,z)=>rd.terrain(x,z)-.39
  const add=(a,col)=>{p.push(...a);c.push(...col)}
  const quad=(a,b,d,e,col)=>{
   const n=p.length/3
   for(const v of [a,b,d,e])add(v,col)
   idx.push(n,n+1,n+2,n,n+2,n+3)
  }
  for(let b=0;b<=32;b++)for(let a=0;a<=32;a++){
   const x=X+a*16,z=Z+b*16,h=pt(x,z),k=hash(x,z,rd.seed)*.28+.78
   const v=mask?pixel(mask,x,z):0,d=hash(floor((x+z*.3)/56),floor(z/195),rd.seed)
   const n=p.length/3
   add([x,h,z],v>65535?[.122,.16,.18]:(v&65280)?[.052,.065,.028]:[(.113+d*.094)*k,(.101+d*.046)*k,.05*k])
   if(b<32&&a<32)idx.push(n,n+33,n+1,n+1,n+33,n+34)
  }
  const building=(x,z,w,d,h)=>{
   const y=pt(x,z)+h
   const corners=[[x-w,y,z-d],[x-w,y,z+d],[x+w,y,z+d],[x+w,y,z-d]]
   quad(...corners,[.082,.071,.058])
   for(let k=0;k<4;k++){
    const a=corners[k],b=corners[(k+1)%4]
    quad([a[0],y-h-2,a[2]],[b[0],y-h-2,b[2]],b,a,[.21,.19,.158])
   }
  }
  if(list)for(const f of list){
   if(!f.owned||f.k!==1)continue
   let x1=1e9,x2=-1e9,z1=1e9,z2=-1e9
   for(let q=0;q<f.a.length;q+=2){x1=min(x1,f.a[q]);x2=max(x2,f.a[q]);z1=min(z1,f.a[q+1]);z2=max(z2,f.a[q+1])}
   if(x2-x1<5||z2-z1<5)continue
   building(f.cx,f.cz,(x2-x1)*.45,(z2-z1)*.45,3.04*(f.prop%64||((x2-x1)*(z2-z1)>306?4:1)))
  }
  // Sample once per outer chunk. World.drive paths use the full resolution.
  const path=(a,b,w,asphalt)=>{
    if(a.x<X||a.z<Z||a.x>=X+span||a.z>=Z+span)return
    const across=(v,q)=>[v.x+v.rx*q,pt(v.x,v.z)+.49+(v.lift||0),v.z+v.rz*q]
    quad(across(a,-w),across(a,w),across(b,w),across(b,-w),asphalt?[.077,.082,.084]:[.185,.145,.078])
  }
  if(rd.route){
   for(const segment of this.paths.get(i+','+j)||[])path(...segment)
  }else{
   for(let a=floor(X/330)-1;a<=floor((X+span)/330)+1;a++)
    for(let b=floor(Z/330)-1;b<=floor((Z+span)/330)+2;b++)
     for(let k=0;k<2;k++){
      const l=rd.curve(a,b,k,24)
      for(let n=0;n<24;n++)path(l.pts[n],l.pts[n+1],l.kind==='asphalt'?3.76:2.8,l.kind==='asphalt')
     }
  }
  const verts=[],colors=[],uv=[],indices=[]
  const tree=(x,z,type,h)=>{
   const y=pt(x,z)-.22,f=verts.length/3
   const [u,v,t]=[[.008,.153,1],[.157,.486,.815],[.495,.825,.81],[.837,.996,.82]][type]
   const w=h*(v-u)/t,shade=.32+.32*hash(x*33,z*75,122)
   for(let k=0;k<2;k++){
    const a=k*1.571+.31+sin(x+z),dx=w*cos(a),dz=w*sin(a),b=f+4*k
    verts.push(x-dx,y,z-dz,x+dx,y,z+dz,x+dx,y+h,z+dz,x-dx,y+h,z-dz)
    uv.push(u,0,v,0,v,t,u,t)
    indices.push(b,b+1,b+2,b,b+2,b+3)
    for(const n of [.42,.42,1.14,1.14])colors.push(n*shade,n*shade,n*shade)
   }
  }
  for(let a=i*4;a<i*4+4;a++)for(let b=j*4;b<j*4+4;b++){
   const seeded=random(a,b,rd.seed),village=seeded()>.745
   if(!rd.features&&village)for(let k=0;k<6;k++)building(a*128+14+r()*97,b*128+14+r()*97,4.35,3.46,4.4)
   if(!rd.features)avenues(rd,a,b,tree)
   if(rd.features&&!mask)continue
   const plants=random(a,b,rd.seed+792)
   const count=mask?213:village?24:plants()>.76?42:12
   for(let k=0;k<count;k++){
    let x=a*128+plants()*128,z=b*128+plants()*128
    if(count===42)x=a*128+40+plants()*12
    const type=floor(plants()*4),h=5+plants()*11
    if(mask){
     const m=pixel(mask,x,z)
     if((m&255)||m>65535||(m>>8&255)<68)continue
    }
    tree(x,z,type,h)
   }
  }
  mask?.texture.dispose()
  root.add(new T.Mesh(geometry(p,c,idx),this.soil))
  if(verts.length)root.add(new T.Mesh(geometry(verts,colors,indices,uv),this.woods))
  this.root.add(root);this.tiles.set(i+','+j,root)
 }
 update(x,z,initial){
  if(!this.skyline&&this.world.peaks){
   shapeSkyline(this.world)
   this.skyline=true
  }
  const {distance:d,core,treeDistance:trees}=this.world
  if(!initial&&this.rad===d&&this.trees===trees&&hypot(x-this.x,z-this.z)<28)return
  this.x=x;this.z=z;this.rad=d;this.trees=trees
  this.ends.value.set(core,d,trees)
  const want=new Set()
  if(d>core){
   const radius=Math.ceil(d/span)+1
   const a=floor(x/span),b=floor(z/span)
   for(let i=a-radius;i<=a+radius;i++)for(let j=b-radius;j<=b+radius;j++){
    const cx=(i+.5)*span,cz=(j+.5)*span
    const edge=hypot(max(0,abs(x-cx)-256),max(0,abs(z-cz)-256))
    if(edge>d+48||hypot(x-cx,z-cz)+365<core-96)continue
    const key=i+','+j
    want.add(key)
    if(!this.tiles.has(key))this.build(i,j)
    const root=this.tiles.get(key)
    if(root.children[1])root.children[1].visible=edge<trees+48&&trees>core-25
   }
  }
  for(const [key,g] of this.tiles)if(!want.has(key))this.release(key,g)
 }
 release(key,g){for(const m of g.children)m.geometry.dispose();this.root.remove(g);this.tiles.delete(key)}
 dispose(){
  for(const [k,g] of this.tiles)this.release(k,g)
  this.world.scene.remove(this.root);this.soil.dispose();this.woods.dispose()
 }
}
