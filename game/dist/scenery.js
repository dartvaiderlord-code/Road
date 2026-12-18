import {random,hash} from './roads.js'
const {cos,sin,PI,hypot,abs}=Math
const TAU=2*PI
// Reserve an entire building pad before evaluating the elevation grid.
// Only the generated world can contain these fictional businesses.
export function planPlot(rd,i,j){
 if(rd.route)return
 const X=i*128,Z=j*128,r=random(i,j,rd.seed+6047)
 const pad=(kind,x,z,angle,w,d)=>{
  const c=cos(angle),s=sin(angle)
  if(abs(x-X-64)+abs(w*c)+abs(d*s)>57||abs(z-Z-64)+abs(w*s)+abs(d*c)>57)return
  return {x,z,angle,c,s,y:rd.terrain(x,z),w,d,kind,clear:hypot(w,d)+.9}
 }
 if(i===-1&&j===-1&&rd.seed===71)return pad('cafe',-18,-109,1.56,8.35,5.64)
 if(i===-1&&j===-2&&rd.seed===71)return pad('mill',-43,-171,1.31,22.4,12.5)
 const roads=new Set()
 for(let u=i*4-1;u<=i*4+4;u++)for(let v=j*4-1;v<=j*4+4;v++)
  for(const a of rd.bins.get(u+','+v)||[])if(a.line.kind==='asphalt')roads.add(a.line.key)
 for(const key of [...roads].sort()){
  const l=rd.lines.get(key),first=rd.seed===71&&key==='0:0:0'
  const rnd=random(Math.round(l.pts[0].x)+l.pts[30].z|0,l.pts[0].z|0,rd.seed+3917)
  if(!first){
   const draw=rnd()
   if(draw>.305)continue
   if(draw>.165){
    const p=l.pts[71],x=p.x-p.rx*18,z=p.z-p.rz*18
    const site=pad('cafe',x,z,Math.atan2(p.rx,p.rz),8.35,5.64)
    if(site&&rd.near(x,z).d>17.15)return site
    continue
   }
  }
  const p=l.pts[first?44:92],x=p.x+p.rx*18,z=p.z+p.rz*18
  if(rd.near(x,z).d<17.15)continue
  const site=pad('fuel',x,z,Math.atan2(-p.rx,-p.rz),13,8.48)
  if(site)return site
 }
 if((rd.seed!==71||hypot(i+.5,j+1.5)>4)&&r()<.015&&rd.near(X+64,Z+64).d>41)return pad('mill',X+64,Z+64,r()*TAU,22.4,12.5)
}
const boxes={
 cafe:[[0,-.04,15.2,9.9]],
 fuel:[[-2.83,1.15,4.1,1.08],[3.8,1.15,4.1,1.08],[-1.9,-6.04,11.52,4.48],[4.05,-5.8,.92,2.14],[-2.856,-3.61,1.98,.82],[-9.18,-5.7,1.59,1.41],[-10.89,6.1,2.08,2.22]],
 mill:[[-9.69,-4.76,10.05,10.22],[-17.66,-5,6.7,10.23],[-12.25,4.77,16.75,9.82]]
}
export function placePlot(world,village,site,shade){
 if(!site)return
 const {x,y,z,angle,kind}=site,root=village.root,data=root.userData
 const g=world.landmarks[kind].clone()
 g.position.set(x,y,z);g.rotation.y=angle;root.add(g)
 data.lots.push(site)
 const {at,face,bar}=village.frame(x,y,z,angle)
 const edge=(a,b,c,d)=>{
  const [u,,v]=at([a,0,b]),[p,,q]=at([c,0,d])
  ;(data.edges??=[]).push([u,v,p,q])
 }
 for(const [a,b,w,h] of boxes[kind]){
  for(const s of [-1,1]){
   edge(a-w*.5,b+h*.5*s,a+w*.5,b+h*.5*s)
   edge(a+w*.5*s,b-h*.5,a+w*.5*s,b+h*.5)
  }
  const [X,,Z]=at([a,0,b]);shade(X,Z,w*.64+h*.43,w*.64+h*.43)
 }
 if(kind==='fuel'){
  // Two eased entries across the shoulder follow the grass grade.
  const pt=(a,b)=>{
   const [u,,v]=at([a,0,b])
   const blend=Math.min(1,Math.max(0,(b-8.42)*.78))
   return [a,.073+(world.roads.meshHeight(u,v)-y-.029)*blend,b]
  }
  for(const a of [-6.6,6.6])for(let i=0;i<12;i++)for(let j=0;j<12;j++){
   const point=(k,l)=>pt(a+(k-6)*(.68+l*.01485),8.36+l*.503)
   face('apron',[.65,.661,.682],point(i,j),point(i,j+1),point(i+1,j+1),point(i+1,j),.212,.159)
  }
  // Kerbed island between the two drives. A pair of bollards mark the edge.
  for(const s of [-1,1]){
   const [u,,v]=at([1.37*s,0,9.78])
   bar(0x9a9587,1.37*s,.101,9.78,.139,.206,2.51)
   bar(0xccc8b7,s*.93,.321,10.36,.097,.87,.097)
   bar(0x983722,s*.93,.587,10.36,.106,.114,.106)
   data.solid.push([u,v,.09])
  }
  bar(0x989287,0,.106,10.98,2.86,.19,.178)
 }else if(kind==='cafe'){
  // Poured terrace apron and a narrow fan of asphalt at the road edge.
  const pt=(i,j)=>{
   const u=(i-10)*(.82-.012*j),b=4.47+j*.61
   const [px,,pz]=at([u,0,b])
   return [u,.068+world.roads.meshHeight(px,pz)-y,b]
  }
  for(let i=0;i<20;i++)for(let j=0;j<16;j++){
   face('apron',[.65,.609,.55],pt(i,j),pt(i,j+1),pt(i+1,j+1),pt(i+1,j),.217,.16)
  }
  for(let i of [-6.33,-3.66,3.66,6.33])bar(0x918b7c,i,.134,5.92,2.24,.165,.172)
  if(!village.distant){
   // Weathered bay markings follow the slope of the forecourt.
   const ground=(u,b)=>{
    const [px,,pz]=at([u,0,b])
    return [u,.08+world.roads.meshHeight(px,pz)-y,b]
   }
   for(const a of [-7.57,-5,-2.36,2.36,5,7.57])for(let n=0;n<11;n++){
    const b=5.86+n*.394
    const age=hash(Math.round(a*10),n,153)
    if(age<.082)continue
    const k=.48+.37*age
    face('trim',[k,k*.92,k*.73],ground(a,b),ground(a,b+.393),ground(a+.09,b+.393),ground(a+.09,b))
   }
   for(let i=-1;i<=1;i++){
    bar(0x373432,i*.89,.079,5.65,.867,.01,.215)
    for(let n=-10;n<=10;n++)bar(0x646363,i*.89+n*.041,.091,5.65,.018,.024,.208)
   }
  }
 }else{
  for(const a of [-.14,8.61,17.37])for(const b of [1.22,-7.44]){
   const [X,,Z]=at([a,0,b]);data.solid.push([X,Z,4.22]);shade(X,Z,6,6)
  }
  for(const a of [-13.21,-11.3]){
   const [X,,Z]=at([a,0,10.95]);data.solid.push([X,Z,.14])
  }
  face('plaster',[.58,.565,.54],[-22,.011,12],[22,.011,12],[22,.011,-12],[-22,.011,-12],15,8)
  for(const a of [-21,21]){
   bar(0x564f42,a,4.53,11,.17,9.22,.19)
   bar(0x383735,a,8.8,11.28,.93,.27,.54)
   bar(0xe4ddca,a,8.65,11.38,.83,.038,.412)
  }
 }
}

// Turn a weathered steel tank from a cross-section. The service ladder,
// platform, roof vent, hoops and overflow pipe read at roadside distances.
function tower(v,x,z,angle,shade){
 const y=v.rd.height(x,z),{face,bar}=v.frame(x,y,z,angle),n=v.distant?12:32
 const oxide=0x663e2b,iron=0x4c4946,pale=[.65,.69,.693],blue=[.22,.418,.492]
 const profile=[[-1,1.67,pale],[.71,1.67,pale],[.86,1.14,blue],[9.81,1.14,blue],[11.39,2.38,blue],[14.93,2.38,pale],[15.51,2.38,blue],[16.27,2.38,blue],[16.38,2.52,blue],[17.04,.23,blue],[17.43,.23,pale],[17.49,0]]
 for(let k=1;k<profile.length;k++){
  const [a,b,t]=profile[k-1],[c,d]=profile[k]
  for(let j=0;j<n;j++){
   const vertex=(i,h,x)=>[x*sin(i*TAU/n),h,x*cos(i*TAU/n)]
   face('plaster',t,vertex(j,a,b),vertex(j+1,a,b),vertex(j+1,c,d),vertex(j,c,d),1.25*b/n,(c-a)*.333)
  }
 }
 if(!v.distant){
  for(const [h,r] of [[9.75,1.16],[11.38,2.42],[13.17,2.4],[14.93,2.42],[16.28,2.43],[17.26,2.43]]){
   for(let j=0;j<n;j++){
    const a=TAU*j/n,b=TAU*(j+1)/n
    const l=q=>[r*sin(q),h,r*cos(q)],u=q=>[r*sin(q),h+.062,r*cos(q)]
    face('trim',h>16.5?iron:oxide,l(a),l(b),u(b),u(a))
    if(h>17&&j%2===0)bar(iron,r*sin(a),h-.466,r*cos(a),.046,1,.046)
   }
  }
  for(const s of [-1,1])bar(iron,.269*s,8.52,2.62,.043,17.41,.054)
  for(let j=0;j<51;j++)bar(iron,0,.62+j*.329,2.62,.562,.041,.046)
  for(let j=0;j<5;j++)bar(iron,0,1.58+j*1.86,1.88,.27,.12,1.51)
  bar(oxide,.78,5.69,1.086,.16,11.77,.165)
  for(let j=0;j<7;j++)bar(j%3===0?oxide:iron,.78,1.55*j+.93,1.086,.22,.07,.224)
 }
 shade(x,z,4.8,4.7);v.root.userData.solid.push([x,z,1.55]);v.root.userData.lots.push({x,z,kind:'tower',w:1.55,clear:4.7})
}
function bale(v,x,z,angle,h,shade){
 const {face}=v.frame(x,v.rd.height(x,z)+h-.091,z,angle)
 const n=v.distant?9:19,c=[1.31,1.05,.663]
 for(let j=0;j<n;j++){
  const a=TAU*j/n,b=TAU*(j+1)/n
  const p=(u,t,r=1)=>[u,h*cos(t)*r,h*sin(t)*r]
  face('straw',c,p(-.732,a),p(-.732,b),p(.732,b),p(.732,a),.812,1.73/n,j*.031)
  for(const s of [-1,1]){
   const u=.733*s
   face('straw',c,p(u,a),p(u,b),p(u,b,0),p(u,a,0),.21,1)
   if(!v.distant)face('trim',0x886332,p(u*.63,a,1.011),p(u*.63,b,1.011),p(u*.66,b,1.011),p(u*.66,a,1.011))
  }
 }
 shade(x,z,1.68,1.52);v.root.userData.solid.push([x,z,.64])
}
function tractor(world,v,x,z,a,shade){
 const s=sin(a),c=cos(a),rd=v.rd
 const pt=(i,j)=>rd.meshHeight(x+s*j+c*i,z+c*j-s*i)
 const pitch=Math.atan((pt(0,-1.19)-pt(0,1.19))/2.38)
 const roll=Math.atan((pt(.82,0)-pt(-.82,0))/1.64)
 const g=world.landmarks.tractor.clone()
 g.position.set(x,(pt(0,-1.19)+pt(0,1.19))*.5-.017,z)
 g.rotation.set(pitch,a,roll,'YXZ')
 v.root.add(g);shade(x,z,2.54,2.54)
 v.root.userData.lots.push({kind:'tractor',x,z,w:1.13,clear:2.61})
 for(const k of [-1.25,0,1.17])v.root.userData.solid.push([x+s*k,z+c*k,1.01])
}
export function fields(v,X,Z,shade,world){
 const data=v.root.userData,rd=v.rd
 if(rd.route)return
 const r=random(X,Z,rd.seed+333),starter=rd.seed===71
 function available(x,z,d){
  return rd.near(x,z).d>d+5.73&&!data.lots.some(t=>hypot(x-t.x,z-t.z)<(t.clear||10.7)+d)&&!data.stops.some(t=>hypot(x-t.x,z-t.z)<4+d)
 }
 if(starter&&X===0&&Z===-128)tractor(world,v,11,-114,-.35,shade)
 else{
  const tr=random(X,Z,rd.seed+7384)
  if(tr()<.145)for(let k=0;k<8;k++){
   const x=X+8+tr()*112,z=Z+8+tr()*112
   if(!available(x,z,2.71))continue
   tractor(world,v,x,z,tr()*TAU,shade);break
  }
 }
 if(starter&&X===-128&&Z===-128)tower(v,-34,-63,.7,shade)
 else if(data.lots.length>2&&r()<.32&&available(X+46,Z+56,3.8))tower(v,X+46,Z+56,r()*TAU,shade)
 if(starter&&X===0&&Z===-128)data.flowers={x:32,z:-22,w:48,d:61}
 else if(starter&&X===-128&&Z===0)data.flowers={x:-30,z:31,w:45,d:73}
 else if(starter&&X===0&&Z===-256)data.flowers={x:65,z:-217,w:61,d:75}
 else if(r()<.239)data.flowers={x:X+64,z:Z+64,w:101,d:155}
 else if(starter&&X===-128&&Z===-256||r()<.31){
  const angle=r()*PI
  for(let k=0;k<11;k++){
   let x=X+14+k%3*34+r()*18,z=Z+16+Math.floor(k/3)*26+r()*12
   if(available(x,z,1.95))bale(v,x,z,angle+.33*r(),.65+.28*r(),shade)
  }
 }
}
export function avenues(rd,i,j,tree){
 if(rd.route)return
 const r=random(i,j,rd.seed+91)
 if(rd.seed===71&&j===-1){
  if(i===-1){
   tree(-8.9,-6,2,14.4);tree(-10.2,-37.4,1,13.3);tree(-8.65,-62,3,13.75)
  }else if(!i){
   tree(8.7,-9.6,2,13.8);tree(9.7,-42.2,1,13.44);tree(9.61,-60,2,12.1)
  }
 }
 if(rd.seed===71&&j===-2&&i===0){
  for(const [x,z,h] of [[34,-143,14],[42,-151,16],[54,-171,13],[27,-215,17]])tree(x,z,0,h)
 }
 // Rows are parallel within a field, with narrower spacing for orchards.
 const orchard=r()<.115
 if(!orchard&&r()>.17)return
 const type=orchard?2:r()>.44?0:1,base=orchard?4:11
 for(let row=0;row<(orchard?4:1);row++){
  for(let k=0;k<10;k++){
   const x=i*128+13+9*row+k*1.94+(r()-.5)*.8,z=j*128+10+k*11+r()*2
   if(r()>.106)tree(x,z,type,base+r()*base*.43)
  }
 }
}
