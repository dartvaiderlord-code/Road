const key=(x,z)=>Math.floor(x/32)+','+Math.floor(z/32)
export function overpasses(rd,features){
 const [lon,lat]=rd.route.roads[0][0],sy=111320,sx=sy*Math.cos(lat*Math.PI/180)
 const point=([x,y])=>[(x-lon)*sx,(lat-y)*sy]
 let raised=new Set()
 rd.furniture=new Map()
 for(const path of features.bridges)for(let i=1;i<path.length;i++){
  const [x,z]=point(path[i-1]),[u,v]=point(path[i])
  const dx=u-x,dz=v-z,len=Math.hypot(dx,dz)
  for(let ix=Math.floor((Math.min(x,u)-2)/32);ix<=Math.floor((Math.max(x,u)+2)/32);ix++)
  for(let iz=Math.floor((Math.min(z,v)-2)/32);iz<=Math.floor((Math.max(z,v)+2)/32);iz++){
   for(const e of rd.bins.get(ix+','+iz)||[]){
    const a=e.p.x+e.dx*.5-x,b=e.p.z+e.dz*.5-z
    const t=(a*dx+b*dz)/len
    if(t<-.08||t>len+.08||Math.abs(a*dz-b*dx)>.135*len||Math.abs(dx*e.dz-dz*e.dx)>.1*len*Math.sqrt(e.dd))continue
    for(const p of [e.p,e.b]){p.deck=true;p.ramp=1}
    raised.add(e.line)
   }
  }
 }
 // Spread ramps along the road graph, never across a grade-separated crossing.
 const joint=new Map(),id=p=>Math.round(p.x*10)+','+Math.round(p.z*10)
 for(let l of rd.lines.values())for(let p of [l.pts[0],l.pts.at(-1)])joint.set(id(p),0)
 for(let pass=0;pass<6&&raised.size;pass++){
  let changed=false
  for(const l of rd.lines.values()){
   const a=l.pts
   for(const p of [a[0],a.at(-1)])if(joint.get(id(p))>(p.ramp||0)+.001){
    p.ramp=joint.get(id(p));raised.add(l);changed=true
   }
   if(!raised.has(l))continue
   for(const inc of [1,-1]){
    let prev=null
    for(let i=inc===1?0:a.length-1;i>=0&&i<a.length;i+=inc){
     const p=a[i]
     if(prev?.ramp)p.ramp=Math.max(p.ramp||0,prev.ramp-Math.abs(prev.t-p.t)/112)
     if(p.ramp>0){
      p.lift=p.ramp*p.ramp*(3-2*p.ramp)*6.35
      const k=id(p)
      if(joint.has(k)&&joint.get(k)<p.ramp){joint.set(k,p.ramp);changed=true}
     }
     prev=p
    }
   }
  }
  if(!changed)break
 }
 // At a shallow merge the two carriageways overlap before they share a
 // vertex. Keep the primary profile through that overlap and ease the side
 // road back to its own profile once the two edges separate.
 const main=rd.lines.get(0)
 const projection=(e,x,z)=>{
  const t=Math.max(0,Math.min(1,((x-e.p.x)*e.dx+(z-e.p.z)*e.dz)/e.dd))
  return {d:Math.hypot(x-e.p.x-t*e.dx,z-e.p.z-t*e.dz),lift:(e.p.lift||0)*(1-t)+(e.b.lift||0)*t}
 }
 if(raised.has(main)){
  const joins=new Set(main.pts.filter(p=>p.lift>.03).map(id))
  for(const l of raised)if(l!==main)for(const dir of [1,-1]){
   const at=k=>dir===1?l.pts[k]:l.pts.at(-1-k)
   if(!joins.has(id(at(0))))continue
   let end=0,anchor=at(0).lift||0
   for(let j=1;j<l.pts.length;j++){
    const p=at(j),dist=Math.abs(p.t-at(0).t)
    if(dist>135||p.deck)break
    let close=null
    for(const e of rd.bins.get(key(p.x,p.z))||[])if(e.line===main){
     const n=projection(e,p.x,p.z)
     if(!close||n.d<close.d)close=n
    }
    if(!end&&close&&close.d<main.w+l.w+1){
     p.lift=anchor=close.lift
    }else{
     if(!end)end=dist
     const f=Math.min(1,(dist-end)/75)
     if(f>=1)break
     p.lift=anchor+((p.lift||0)-anchor)*f*f*(3-2*f)
    }
   }
  }
 }
 // Open the inner guardrails at each junction while keeping bridges above
 // unrelated roads fully protected.
 for(const l of raised)for(const p of l.pts)if(p.lift>.025)for(const side of [-1,1]){
  const x=p.x+p.rx*(l.w+.55)*side,z=p.z+p.rz*(l.w+.55)*side
  for(const e of rd.bins.get(key(x,z))||[])if(e.line!==l||Math.abs(e.p.t-p.t)>40){
   const n=projection(e,x,z)
   if(n.d<e.line.w+.7&&Math.abs(n.lift-p.lift)<1.2){
    p.open=(p.open||0)|(side===1?1:2)
    break
   }
  }
 }
 rd.bridgeLines=raised.size
 function sign(x,z,type,rx,rz,lift,w,offset=0){
  let a=x+rx*(w+1.47)+rz*offset,b=z+rz*(w+1.47)-rx*offset
  const k=Math.floor(a/128)+','+Math.floor(b/128)
  if(!rd.furniture.has(k))rd.furniture.set(k,[])
  rd.furniture.get(k).push({x:a,z:b,y:rd.height(a,b)+(lift||0),type,rx,rz})
 }
 for(const s of features.signs){
  const [x,z]=point(s),type=s[2]
  let n=rd.near(x,z)
  if(n.d>2||!n.p)continue
  if(type==='speed90'&&rd.route.area?.mode==='highway'&&n.line.key===0)continue
  const p=n.p
  sign(x,z,type,p.rx,p.rz,p.lift,n.line.w,type==='cross'?-2:-3)
  if(type==='cross'){
   sign(x,z,type,-p.rx,-p.rz,p.lift,n.line.w,-2)
   for(const e of rd.bins.get(key(x,z))||[])if(e.line===n.line&&Math.hypot(e.p.x-x,e.p.z-z)<4.4){
    e.p.cross=(e.p.x-x)*p.rz-(e.p.z-z)*p.rx
    e.b.cross=(e.b.x-x)*p.rz-(e.b.z-z)*p.rx
   }
  }
 }
 if(rd.route.area?.mode==='highway'){
  const l=rd.lines.get(0)
  for(const [d,type] of [[85,'donetsk'],[5600,'donetsk'],[18400,'donetsk'],[26200,'donetsk'],[l.len-5800,'center'],[l.len-2100,'center']]){
   const p=l.pts.find(p=>p.t>d)
   if(p)sign(p.x,p.z,type,p.rx,p.rz,p.lift,l.w)
  }
 }
}
