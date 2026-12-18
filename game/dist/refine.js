import * as T from './lib/three.module.min.js'
// Midpoints of cubic point-normal patches. Split only curved spans, once
// per shared edge. Open seams stay straight so that trims, UV islands and
// adjoining paint patches always meet at the original boundary.
const targets=new Set(['Paint','Glass','Backlight','Windshield','ClearLens','Tail acrylic','Reverse acrylic','Upholstery','HornRubber','SteeringFoam','GrainedABS','MouldedRim','Fascia','ControlGrip','Trim','Alloy','Rubber'])
export function curvature(source,threshold=.006,limit=.00125){
 const pos=source.attributes.position,n=source.attributes.normal
 const num=pos.count,a=source.index.array,edges=new Map(),output=[]
 const normal=(i)=>new T.Vector3().fromBufferAttribute(n,i)
 const key=(i,j)=>Math.min(i,j)*num+Math.max(i,j)
 const work=[],guard=new Map()
 const base=new T.Vector3(),tip=new T.Vector3(),line=new T.Vector3()
 for(let t=0;t<a.length;t+=3){
  for(let b=0;b<3;b++){
   let i=a[t+b],j=a[t+(b+1)%3]
   const id=key(i,j)
   base.fromBufferAttribute(pos,i)
   line.fromBufferAttribute(pos,j).sub(base)
   // A narrow strip around a rim can be long but only a fraction of a
   // millimetre wide. Never bow an edge far enough to invert this strip.
   const altitude=tip.fromBufferAttribute(pos,a[t+(b+2)%3]).sub(base).cross(line).length()/(line.length()||1)
   guard.set(id,Math.min(guard.get(id)??limit,altitude*.19))
   if(edges.has(id)){if(edges.get(id)===-1)edges.set(id,0);else edges.set(id,-2)}
   else edges.set(id,-1)
  }
 }
 const u=new T.Vector3(),v=new T.Vector3(),d=new T.Vector3(),e=new T.Vector3()
 for(const [id,count] of edges){
  if(count!==0||guard.get(id)<.000003)continue
  const i=Math.floor(id/num),j=id%num
  d.fromBufferAttribute(pos,j).sub(e.fromBufferAttribute(pos,i))
  const len=d.length()
  if(len<threshold)continue
  u.fromBufferAttribute(n,i);v.fromBufferAttribute(n,j)
  const cosine=u.dot(v)
  if(cosine<.66||cosine>.999985)continue
  const l=d.dot(u),r=d.dot(v)
  if(Math.max(Math.abs(l),Math.abs(r))>.545*len)continue
  // Edge P0 B01 B10 P1 where each interior control lies in the
  // corresponding tangent plane. Retain the stamped part tolerances.
  const shift=v.multiplyScalar(r).addScaledVector(u,-l).multiplyScalar(.125)
  shift.clampLength(0,Math.min(guard.get(id),len*.072))
  const p=e.addScaledVector(d,.5).add(shift)
  const N=normal(i).add(normal(j)).normalize()
  edges.set(id,num+work.length)
  work.push({i,j,p:p.clone(),N})
 }
 if(!work.length)return source
 const split=(a,b,c,ab,bc,ac)=>{
  if(ab>0&&bc>0&&ac>0)output.push(a,ab,ac,ab,b,bc,ac,bc,c,ab,bc,ac)
  else if(ab>0&&bc>0)output.push(ab,b,bc,a,ab,c,ab,bc,c)
  else if(bc>0&&ac>0)split(b,c,a,bc,ac,ab)
  else if(ac>0&&ab>0)split(c,a,b,ac,ab,bc)
  else if(ab>0)output.push(a,ab,c,ab,b,c)
  else if(bc>0)output.push(b,bc,a,bc,c,a)
  else if(ac>0)output.push(c,ac,b,ac,a,b)
  else output.push(a,b,c)
 }
 for(let t=0;t<a.length;t+=3){
  const i=a[t],j=a[t+1],k=a[t+2]
  split(i,j,k,edges.get(key(i,j)),edges.get(key(j,k)),edges.get(key(k,i)))
 }
 const g=new T.BufferGeometry()
 for(const [name,attr] of Object.entries(source.attributes)){
  const s=attr.itemSize,pack=new Float32Array((num+work.length)*s)
  for(let i=0;i<num;i++)for(let j=0;j<s;j++)pack[i*s+j]=attr.getComponent(i,j)
  for(let k=0;k<work.length;k++){
   const {i,j,p,N}=work[k],offset=s*(k+num)
   if(name==='position')p.toArray(pack,offset)
   else if(name==='normal')N.toArray(pack,offset)
   else{
    for(let b=0;b<s;b++)pack[offset+b]=(pack[i*s+b]+pack[j*s+b])*.5
    if(name==='tangent'){
     d.fromArray(pack,offset)
     d.addScaledVector(N,-d.dot(N))
     if(d.lengthSq()<.00001)d.fromArray(pack,i*s)
     d.normalize().toArray(pack,offset);pack[offset+3]=pack[i*s+3]
    }
   }
  }
  g.setAttribute(name,new T.BufferAttribute(pack,s))
 }
 // Remove pre-existing zero-area faces exposed by float32 quantisation.
 const p=g.attributes.position
 let write=0
 for(let j=0;j<output.length;j+=3){
  base.fromBufferAttribute(p,output[j])
  tip.fromBufferAttribute(p,output[j+1]).sub(base)
  line.fromBufferAttribute(p,output[j+2]).sub(base)
  if(tip.cross(line).lengthSq()<=1e-27)continue
  output[write++]=output[j];output[write++]=output[j+1];output[write++]=output[j+2]
 }
 output.length=write;g.setIndex(output)
 return g
}
export function refine(source,name){
 if(!targets.has(name)||!source.index||!source.attributes.normal)return source
 if(name==='Paint'){
  const base=curvature(source,.005,.00235)
  return curvature(base,.031,.00068)
 }
 const trim=['Trim','Alloy','Rubber'].includes(name)
 return curvature(source,trim?.009:.004,trim?.00034:.00088)
}
export function refineModel(root){
 root.traverse(o=>{if(o.isMesh)o.geometry=refine(o.geometry,o.material.name)})
}
// Retain the lighter authored meshes for the mobile/economy preset.
export function detailLevel(root,enabled){
 root.traverse(o=>{
  if(!o.isMesh||!targets.has(o.material.name))return
  const base=o.userData.authored??=o.geometry
  o.geometry=enabled?(o.userData.smoothed??=refine(base,o.material.name)):base
 })
}
