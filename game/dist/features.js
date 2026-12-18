// Terrikon regional scenery. All units in the pack are millionths of a degree.
// Keep a single buffer. The map and each streamed tile decode only selected rings.
export class FeatureIndex{
 constructor(buffer){
  this.buffer=buffer
  this.v=new DataView(buffer);this.cells=new Map();this.large=[]
  let p=0
  while(p<this.v.byteLength){
   const start=p
   p+=2
   let x=this.v.getInt32(p,true),y=this.v.getInt32(p+4,true);p+=8
   let l=x,r=x,b=y,t=y
   const read=()=>{let a=0,shift=0,n;do{n=this.v.getUint8(p++);a|=(n&127)<<shift;shift+=7}while(n>127);return a}
   const n=read(),delta=()=>{let u=read();return (u>>>1)^-(u&1)}
   for(let i=1;i<n;i++){
    x+=delta();y+=delta()
    l=Math.min(l,x);r=Math.max(r,x);b=Math.min(b,y);t=Math.max(t,y)
   }
   const f={k:this.v.getUint8(start),prop:this.v.getUint8(start+1),start,end:p,l:l/1e6,r:r/1e6,b:b/1e6,t:t/1e6}
   if((r-l)*(t-b)>1e8){this.large.push(f);continue}
   for(let i=Math.floor(l/5000);i<=Math.floor(r/5000);i++)for(let j=Math.floor(b/5000);j<=Math.floor(t/5000);j++){
    const key=i*20000+j
    if(!this.cells.has(key))this.cells.set(key,[])
    this.cells.get(key).push(f)
   }
  }
 }
 bounds(l,b,r,t){
  const found=new Set()
  const check=f=>{if(f.r>=l&&f.l<=r&&f.t>=b&&f.b<=t)found.add(f)}
  for(const f of this.large)check(f)
  for(let i=Math.floor(l*200);i<=Math.floor(r*200);i++)for(let j=Math.floor(b*200);j<=Math.floor(t*200);j++){
   const a=this.cells.get(i*20000+j)
   if(a)for(const f of a)check(f)
  }
  return found
 }
 points(f){
  let p=f.start+10
  const read=()=>{let a=0,shift=0,n;do{n=this.v.getUint8(p++);a|=(n&127)<<shift;shift+=7}while(n>127);return a}
  const n=read(),d=()=>{let u=read();return (u>>>1)^-(u&1)}
  let x=this.v.getInt32(f.start+2,true),y=this.v.getInt32(f.start+6,true)
  const a=new Float64Array(2*n)
  for(let i=0;i<2*n;i+=2){
   if(i){x+=d();y+=d()}
   a[i]=x/1e6;a[i+1]=y/1e6
  }
  return a
 }
}
let cached
export async function featureAtlas(){
 if(!cached)cached=fetch(url('scenery.bin')).then(r=>{if(!r.ok)throw Error('Атлас окружения недоступен');return r.arrayBuffer()}).then(b=>new FeatureIndex(b)).catch(err=>{cached=null;throw err})
 return cached
}
export function localFeatures(index,roads,x,z,side=128){
 const [lon,lat]=roads.route.roads[0][0],sy=111320,sx=sy*Math.cos(lat*Math.PI/180)
 const list=[]
 for(let f of index.bounds(lon+x/sx,lat-(z+side)/sy,lon+(x+side)/sx,lat-z/sy)){
  let cx=((f.r+f.l)/2-lon)*sx,cz=(lat-(f.b+f.t)/2)*sy
  const owned=cx>=x&&cx<x+side&&cz>=z&&cz<z+side
  const a=index.points(f)
  for(let i=0;i<a.length;i+=2){a[i]=(a[i]-lon)*sx;a[i+1]=(lat-a[i+1])*sy}
  list.push({k:f.k,prop:f.prop,a,owned,cx,cz,seed:f.start})
 }
 return list
}
