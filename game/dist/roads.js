import {overpasses} from './overpass.js'
export const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n)), mix=(a,b,t)=>a+(b-a)*t
export function hash(x,z,k=0){
 let t=Math.imul(x,1597334677)^Math.imul(z,3812015801)^Math.imul(k,2654435761)
 t=Math.imul(t^t>>>16,0x7feb352d);t=Math.imul(t^t>>>15,0x846ca68b)
 return ((t^t>>>16)>>>0)/4294967296
}
export function random(x,z,k){
 let n=hash(x,z,k)*4294967296
 return ()=>{n=(Math.imul(1664525,n)+1013904223)>>>0;return n/4294967296}
}
const sin=Math.sin,cos=Math.cos,cell=330
function extend(p,q,step,out){
 let n=Math.ceil(Math.hypot(p.x-q.x,p.z-q.z)/step)
 for(let i=1;i<=n;i++)out.push({x:mix(p.x,q.x,i/n),z:mix(p.z,q.z,i/n),h:p.h==null||q.h==null?null:mix(p.h,q.h,i/n)})
}
export class Roads{
 constructor(seed=71,route=null,geo=null){
  this.plots=new Map();this.seed=seed;this.route=route;this.lines=new Map();this.bins=new Map();this.last=''
  if(route){
   const [lon,lat]=route.roads[0][0],scale=Math.cos(lat*Math.PI/180)*111320
   this.dem=route.dem
   this.toUV=(x,z)=>[(lon+x/scale-this.dem.west)/this.dem.step,(this.dem.north-lat+z/111320)/this.dem.step]
   route.roads.forEach((road,i)=>{
    const pts=road.map(([u,v,h])=>({x:(u-lon)*scale,z:(lat-v)*111320,h}))
    const line=[pts[0]]
    pts.slice(1).forEach((q,j)=>extend(pts[j],q,3,line))
    this.add(i,line,route.surfaces?.[i]||'asphalt')
   })
   if(geo){this.features=geo.index;overpasses(this,geo.furniture)}
  }else this.stream(0,0)
 }
 node(i,j){
  if(i==0 && (j===0||j===-1||j===1))return {x:0,z:cell*j-86}
  let r=random(i,j,this.seed)
  return {x:i*cell+(r()-.5)*140,z:j*cell-86+(r()-.5)*140}
 }
 make(i,j,axis){
  let key=i+':'+j+':'+axis
  if(this.lines.has(key))return
  const {pts,kind}=this.curve(i,j,axis)
  this.add(key,pts,kind)
 }
 curve(i,j,axis,count=150){
  const p=this.node(i,j),q=this.node(i+axis,j+axis-1),r=random(i,j,this.seed+axis+551)
  let a=(r()-.5)*107,b=(r()-.5)*49,kind=axis?(['dirt','gravel','asphalt'][Math.floor(r()*3)]):i%3===0?'asphalt':r()>.5?'gravel':'asphalt'
  if(i===0&&j===1&&!axis){a=0;b=0}
  if(!axis&&i===0&&j===0){a=39;b=-14}
  if(!j&&axis&&(i===0||i===-1))kind=i===0?'dirt':'gravel'
  let line=[]
  for(let n=0;n<=count;n++){
   const t=n/count,k=sin(t*Math.PI)**2*(a+b*sin(t*2*Math.PI))
   line.push({x:mix(p.x,q.x,t)+k*(1-axis),z:mix(p.z,q.z,t)+k*axis})
  }
  if(count!==150)for(let k=0;k<=count;k++){
   const a=line[Math.max(0,k-1)],b=line[Math.min(k+1,count)],d=Math.hypot(a.x-b.x,a.z-b.z)||1
   line[k].rx=(a.z-b.z)/d;line[k].rz=(b.x-a.x)/d
  }
  return {pts:line,kind}
 }
 stream(x,z,radius=3){
  if(this.route)return
  let cx=Math.round(x/cell),cz=Math.round((z+86)/cell),name=cx+'_'+cz+'_'+radius
  if(name===this.last)return
  this.last=name
  for(const [k,l] of this.lines){
   const [i,j]=k.split(':').map(Number)
   if(Math.abs(i-cx)>radius||Math.abs(j-cz)>radius){
    this.lines.delete(k)
    for(const id of l.bins){let b=this.bins.get(id).filter(e=>e.line!==l);if(b.length)this.bins.set(id,b);else this.bins.delete(id)}
   }
  }
  for(let i=cx-radius;i<=cx+radius;i++)for(let j=cz-radius;j<=cz+radius;j++){this.make(i,j,0);this.make(i,j,1)}
 }
 add(key,pts,kind){
  if(pts.length<2)return
  const line={key,pts,kind,w:kind==='asphalt'?3.75:kind==='gravel'?3.08:2.63,bins:new Set()}
  this.lines.set(key,line)
  let along=0
  for(let j=0;j<pts.length;j++){
   let p=pts[j],b=pts[Math.min(j+1,pts.length-1)],a=pts[Math.max(0,j-1)]
   let d=Math.hypot(b.x-a.x,b.z-a.z)||1
   p.rx=(a.z-b.z)/d;p.rz=(b.x-a.x)/d;p.t=along
   if(p===b)break
   const dx=b.x-p.x,dz=b.z-p.z,dd=dx*dx+dz*dz
   if(dd<1e-8)continue
   let seg={p,b,dx,dz,dd,line,j};along+=Math.sqrt(dd)
   for(let ix=Math.floor((p.x-22)/32);ix<=Math.floor((p.x+22)/32);ix++)
   for(let iz=Math.floor((p.z-22)/32);iz<=Math.floor((p.z+22)/32);iz++){
    const id=ix+','+iz
    if(!this.bins.has(id))this.bins.set(id,[])
    this.bins.get(id).push(seg);line.bins.add(id)
   }
  }
  line.len=along
 }
 near(x,z,y){
  let best=1e6,s=null,f=0,real=best,above=this.bridgeLines&&y!=null?y-this.terrain(x,z):null
  const list=this.bins.get(Math.floor(x/32)+','+Math.floor(z/32))
  if(list)for(let e of list){
   let u=x-e.p.x,v=z-e.p.z,t=clamp((u*e.dx+v*e.dz)/e.dd),d=(u-t*e.dx)**2+(v-t*e.dz)**2
   const height=mix(e.p.lift||0,e.b.lift||0,t)
   // A dirt track crossing a paved corridor cannot replace its contact patch.
   const paved=this.features&&y!=null&&e.line.kind==='asphalt'&&d<(e.line.w+.05)**2
   const score=(above==null?d:d+Math.min(130,(above-height)**2*4))-(paved?15:0)
   if(score<best){best=score;real=d;s=e;f=t}
  }
  return {d:Math.sqrt(real),lift:s?mix(s.p.lift||0,s.b.lift||0,f):0,line:s?.line,p:s?.p,b:s?.b,f}
 }
 terrain(x,z){
  if(this.dem){
   let {w,h,heights:a}=this.dem,[u,v]=this.toUV(x,z)
   u=clamp(u,0,w-1.00001);v=clamp(v,0,h-1.00001)
   let i=Math.floor(u),j=Math.floor(v),t=j*w+i
   return mix(mix(a[t],a[t+1],u-i),mix(a[t+w],a[t+w+1],u-i),v-j)
  }
  let s=this.seed%211
  return 4.9*sin(.008*x-.013*z+.01*s)+4.8*sin(z*.009+.004*x)+2.4*sin(.024*x+.009*z+s)+.95*cos(.024*z-.018*x)
 }
 plot(x,z){return this.plots.get(Math.floor(x/128)+','+Math.floor(z/128))}
 // Interpolate the exact two triangles rendered in a four metre ground cell.
 meshHeight(x,z){
  const u=Math.floor(x/4)*4,v=Math.floor(z/4)*4,a=(x-u)*.25,b=(z-v)*.25
  const p=this.height(u+4,v),q=this.height(u,v+4)
  return a+b<=1?this.height(u,v)*(1-a-b)+p*a+q*b:this.height(u+4,v+4)*(a+b-1)+p*(1-b)+q*(1-a)
 }
 yard(x,z){
  const lot=this.plot(x,z)
  if(!lot)return false
  let a=x-lot.x,b=z-lot.z,u=Math.abs(a*lot.c-b*lot.s),v=a*lot.s+b*lot.c
  if(u<lot.w&&Math.abs(v)<lot.d)return true
  if(lot.kind==='cafe')return v>4.47&&v<14.23&&u<8.2-.197*(v-4.47)
  return lot.kind==='fuel'&&v>8.3&&v<14.41&&Math.abs(u-6.6)<4.08+.19*(v-8.36)
 }
 height(x,z,n){
  let y=this.terrain(x,z)
  if(!this.route){
   const lot=this.plot(x,z)
   if(!lot)return y
   const a=x-lot.x,b=z-lot.z
   const edge=Math.max(Math.abs(a*lot.c-b*lot.s)-lot.w,Math.abs(a*lot.s+b*lot.c)-lot.d)
   if(edge>=5.9)return y
   const f=clamp((edge-1.6)/4.3)
   return mix(lot.y,y,f*f*(3-2*f))
  }
  if(this.dem)return y
  n=n||this.near(x,z)
  if(n.p?.h==null||n.b.h==null)return y
  return mix(mix(n.p.h,n.b.h,n.f),y,clamp((n.d-6)/12))
 }
 deck(x,z,y){
  const h=this.height(x,z)
  if(!this.bridgeLines)return h
  const n=this.near(x,z,y)
  return h+(n.d<5.4?n.lift:0)
 }
 sample(x,z,refY){
  const n=this.near(x,z,refY)
  const kind=n.line&&n.d<n.line.w+.05?n.line.kind:n.line&&n.d<n.line.w+1?'gravel':this.paving?.(x,z)?'asphalt':'dirt'
  let surface=kind==='asphalt'?(!(this.rain>.18)&&sin(z*.013-x*.007)+.34*cos(x*.021+z*.017)>1?'asphalt':'wet'):kind
  let rough=surface==='dirt'?.019:surface==='gravel'?.011:.0018
  const noise=sin(x*1.8+z*2.7)*sin(z*1.7-x)+.42*cos(x*.82-z*3.1)
  return {surface,y:this.height(x,z,n)+(this.yard(x,z)?.065:0)+(n.d<5.4?n.lift:0)+rough*noise+.055*clamp((n.line?.w||0)+1-n.d)}
 }
 start(){
  const l=this.lines.get(this.route?0:'0:1:0'),p=l.pts[0]
  return this.route?{x:p.x+p.rx*1.66,z:p.z+p.rz*1.66,a:Math.atan2(p.rz,p.rx)}:{x:1.75,z:0,a:0}
 }
}
export function importRoute(text,filename){
 let route
 if(text.trim().startsWith('{'))route=JSON.parse(text)
 else{
  const doc=new DOMParser().parseFromString(text,'application/xml')
  let rows=[...doc.querySelectorAll('trkseg, rte')].map(seg=>[...seg.querySelectorAll('trkpt, rtept')].map(p=>[parseFloat(p.getAttribute('lon')),parseFloat(p.getAttribute('lat')),p.querySelector('ele')?Number(p.querySelector('ele').textContent):null])).filter(r=>r.length>1)
  route={name:filename.replace(/\.gpx$/i,''),source:'GPX',roads:rows}
 }
 if(!route.roads?.length||!Array.isArray(route.roads))throw Error('Не найдены треки GPX или дороги пакета.')
 let d=route.dem
 if(d&&(!Number.isInteger(d.w)||!Number.isInteger(d.h)||d.w<2||d.h<2||d.w*d.h!==d.heights?.length||!Array.isArray(d.heights)||![d.west,d.north,d.step].every(Number.isFinite)||!d.heights.every(Number.isFinite)||d.step<=0))throw Error('Повреждена сетка рельефа.')
 let total=0
 for(const r of route.roads){
  if(!Array.isArray(r)||r.length<2)throw Error('Недостаточно точек.')
  let len=0
  r.forEach(([lon,lat,h],i)=>{
   if(!Number.isFinite(lat+lon)||Math.abs(lat)>90||Math.abs(lon)>180||h!=null&&!Number.isFinite(h))throw Error('Ошибка координат.')
   if(i)len+=111320*Math.hypot((lon-r[i-1][0])*Math.cos(lat*Math.PI/180),lat-r[i-1][1])
  })
  if(len<5|| (total+=len)>(route.area?500000:120000))throw Error('Минимум 5 м на линию. До 120 км для треков и 500 км для районов.')
 }
 route.name=String(route.name||filename).slice(0,80)
 return route
}
