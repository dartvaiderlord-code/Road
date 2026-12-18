import * as T from './lib/three.module.min.js'
import {random,hash} from './roads.js'
import {pixel} from './city.js'
const {cos,sin,PI,hypot,floor,max,min}=Math
// Botanical detail is concentrated near the car. In the distance we keep
// the silhouettes and specular movement of groups of stalks in a single draw.
const radii=[45,62,76]
export function meadowGeometry(kind){
 const p=[],col=[],idx=[],rng=random(kind,87,774)
 const vert=(x,y,z,c)=>{p.push(x,y,z);col.push(...c);return p.length/3-1}
 const tri=(a,b,c)=>idx.push(a,b,c)
 const green=[.18,.194,.058],red=[.62,.038,.009],stem=[.26,.205,.074],gold=[.648,.51,.19],silk=[.66,.594,.412]
 if(kind<2){
  // Leaning tufts. The blades spread in three dimensions.
  for(let i=0;i<5;i++){
   const a=i*2.39,x=cos(a),z=sin(a),h=.41+rng()*.42
   const c=i%3===0?stem:green
   tri(vert(x*.22+z*.089,-.052,z*.22-x*.089,c),vert(x*.18-z*.089,-.052,z*.18+x*.089,c),vert(.17+x*.36,h,z*.32,i%3===0?silk:stem))
  }
  if(kind===1){
   tri(vert(-.05,0,0,green),vert(.05,0,0,green),vert(.04,1.42,.09,green))
   for(let j=0;j<6;j++){
    const a=PI*j/3,b=PI*(j+1)/3
    tri(vert(0,1.36,.1,[.18,.07,.01]),vert(.27*cos(a),1.36+.267*sin(a),.13,gold),vert(.27*cos(b),1.36+.267*sin(b),.13,gold))
   }
  }
 }else{
  const flowers=kind===3
  for(let j=0;j<(flowers?3:6);j++){
   const a=j*2.39,dx=.18*cos(a),dz=.18*sin(a),h=(.61+.28*rng())*(flowers?.77:1),sway=.05+dx*.32
   let last
   for(let k=0;k<=5;k++){
    const t=k/5,x=dx+sway*t*t,z=dz+.024*t*t
    const width=k>3&&!flowers?.017:.0034,f=k>3&&!flowers?silk:green
    const A=vert(x-width,t*h-.041,z-width*.5,f),B=vert(x+width,t*h-.041,z+width*.5,f)
    if(last)idx.push(...last,A,A,last[1],B)
    last=[A,B]
   }
   if(flowers){
    const u=dx+sway,v=dz+.024,q=vert(u,h-.037,v,[.067,.033,.016])
    for(let i=0;i<6;i++){
     const a=i*PI/3,b=(i+1)*PI/3
     tri(q,vert(u+.053*cos(a),h-.015+rng()*.017,v+.058*sin(a),red),vert(u+.057*cos(b),h-.018,v+.052*sin(b),red))
    }
   }else for(let i=0;i<9;i++){
    const a=i*2.399,t=.715+i*.031,x=dx+sway*t*t,z=dz+.024*t*t,span=.064*cos(a),b=.034*sin(a)
    tri(vert(x,t*h-.046,z,stem),vert(x+span,t*h+.062,z+b,silk),vert(x+span+.039,t*h+.113,z+b*.92,silk))
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('color',new T.Float32BufferAttribute(col,3))
 g.setIndex(idx);g.computeVertexNormals()
 return g
}
export class Meadow{
 constructor(world){
  this.world=world;this.root=new T.Group();world.scene.add(this.root)
  this.cells=new Map();this.geo=[0,1,2,3].map(meadowGeometry)
  const u=world.uniforms
  this.inner={value:62}
  this.mats=[0,1,2,3].map(k=>{
   const m=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
   m.customProgramCacheKey=()=> 'meadow'+k
   m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{seasonTime:u.t,centre:u.vehicle,limit:world.verge.range,inner:this.inner,weatherWind:u.wind,overcast:u.day})
    s.vertexShader='uniform float seasonTime,inner,limit,weatherWind;uniform vec3 centre;varying float sunTip;\n'+s.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     vec3 loc=instanceMatrix[3].xyz;
     float d=distance(loc.xz,centre.xz);
     float reach=${k<2?'limit':'min(limit,69.)'};
     float m=1.-smoothstep(.85*reach,reach,d);
     ${k===0?'m*=smoothstep(inner*.54,inner*.92,d);':k===1?'m*=smoothstep(68.,87.,d);':''}
     float h=max(0.,position.y);
     float gust=.159*sin(dot(loc.xz,vec2(.31,.44))+seasonTime*2.4)+.107*sin(loc.x*.75-seasonTime*2.87);
     transformed.x+=h*h*(.173+weatherWind*gust);
     transformed.z+=h*h*gust*.58;
     transformed.y-=h*(1.-m)+.16*(1.-m)+.047*abs(gust);
     sunTip=h*pow(max(0.,dot(normalize(loc-cameraPosition),normalize(vec3(.255,.09,-1.)))),5.);
    `)
    s.fragmentShader='varying float sunTip;uniform float overcast;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight+=diffuseColor.rgb*(.315+sunTip*(1.-.77*overcast)*vec3(.83,.654,.25));
      #include <opaque_fragment>`)
   }
   return m
  })
 }
 build(i,j,tier,q){
  const world=this.world,rd=world.roads,cell=new T.Group(),r=random(i,j,rd.seed+861)
  const groups=[[],[],[],[]],n=[1480,601,226,123][tier],count=Math.floor(n*[.6,.89,1.24][q])
  const t=world.tile(i*64+32,j*64+32)?.userData
  if(!t)return
  const bloom=t.flowers
  for(let k=0;k<count;k++){
   const x=i*64+r()*64,z=j*64+r()*64,near=rd.near(x,z)
   if(near.d<(near.line?.w||0)+.71||rd.yard(x,z))continue
   const l=t.mask?pixel(t.mask,x,z):0
   if((l&255)>65||l>65535||t.lots.some(a=>Math.abs(x-a.x)<(a.clear||7)&&Math.abs(z-a.z)<(a.clear||7))||t.stops.some(a=>hypot(a.x-x,a.z-z)<3.54))continue
   const crop=bloom&&Math.abs(bloom.x-x)<bloom.w/2&&Math.abs(bloom.z-z)<bloom.d*.307
   const v=sin(x*.109+z*.094)+cos(z*.193-x*.051)+.38*sin(x*.939+z*.47)
   const kind=crop?1:0
   const y=rd.height(x,z)
   if(tier!==0||k%2===0)groups[kind].push([x,y,z,v])
   if(!crop&&!tier&&v>.98&&k%2===0)groups[hash(x*2,z*3,rd.seed)<.14?3:2].push([x,y,z,v])
  }
  const m=new T.Matrix4(),col=new T.Color(),sc=new T.Vector3()
  groups.forEach((g,k)=>{
   if(!g.length)return
   const b=new T.InstancedMesh(this.geo[k],this.mats[k],g.length)
   g.forEach(([x,y,z,v],a)=>{
    const f=hash(x*5,z*5,rd.seed)
    const w=k<2?(.94+.79*f)*[1.09,1.5,2.38,3.54][tier]:.91+f*.42
    const h=(.79+.356*f)*(k===0?1+.124*v:1)
    m.makeRotationY(k===1?-.82+.76*f:f*6.28).scale(sc.set(w,h,w)).setPosition(x,y,z)
    b.setMatrixAt(a,m);b.setColorAt(a,col.setRGB(.73+.14*v+.15*f,.79+.21*f,.76+.12*v))
   })
   b.receiveShadow=k>=2;cell.add(b)
  })
  cell.userData.tier=tier;cell.userData.q=q
  this.root.add(cell);this.cells.set(i+','+j,cell)
 }
 release(key,g){for(const b of g.children)b.dispose();this.cells.delete(key);this.root.remove(g)}
 update(x,z,q,initial){
  const radius=this.world.grassDistance
  if(!initial&&q===this.q&&radius===this.radius&&hypot(x-this.x,z-this.z)<9&&!this.pending)return
  this.inner.value=radii[q]
  this.x=x;this.z=z;this.radius=radius;this.q=q
  const order=[],r=Math.ceil(radius/64)+1,X=floor(x/64),Z=floor(z/64)
  for(const [key,g] of this.cells){
   const [i,j]=key.split(',').map(Number)
   if(hypot(i*64+32-x,j*64+32-z)>radius+65)this.release(key,g)
  }
  for(let i=X-r;i<=X+r;i++)for(let j=Z-r;j<=Z+r;j++){
   const key=i+','+j,d=hypot(i*64+32-x,j*64+32-z)
   if(d>radius+51)continue
   const tier=d<117?0:d<198?1:d<354?2:3,g=this.cells.get(key)
   if(g?.userData.q!==q||g.userData.tier!==tier)order.push({i,j,d,tier,key,g})
  }
  order.sort((a,b)=>a.d-b.d)
  this.pending=!initial&&order.length>4
  for(const p of order.slice(0,initial?Infinity:4)){
   if(p.g)this.release(p.key,p.g)
   this.build(p.i,p.j,p.tier,q)
  }
 }
 dispose(){
  for(const [key,g] of this.cells)this.release(key,g)
  for(const m of [...this.geo,...this.mats])m.dispose()
  this.world.scene.remove(this.root)
 }
}
