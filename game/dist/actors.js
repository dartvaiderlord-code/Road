import * as T from './lib/three.module.min.js'
import {mergeGeometries} from './lib/BufferGeometryUtils.js'
import {random,clamp,mix} from './roads.js'
import {block} from './landscape.js'
const {cos,sin,PI,hypot,abs}=Math
function model(parts){
 let b=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.65,metalness:.18}));b.castShadow=true;return b
}
function truck(){
 const g=new T.Group(),p=[],green=0x535740,dark=0x282925
 function turn(parts,color,x,y,z,r,w,n=28,side=false){
  const geom=new T.CylinderGeometry(r,r,w,n)
  if(side)geom.rotateZ(PI/2);else geom.rotateX(PI/2)
  geom.translate(x,y,z)
  const c=new T.Color(color),tint=[]
  for(let i=0;i<geom.attributes.position.count;i++)tint.push(c.r,c.g,c.b)
  geom.setAttribute('color',new T.Float32BufferAttribute(tint,3));parts.push(geom)
 }
 block(p,dark,0,.79,0,2.24,.49,6.83)
 block(p,green,0,1.52,-2.36,2.36,1.36,2.14)
 block(p,0x353c3b,0,2.28,-2.41,2.19,1.03,1.88)
 block(p,green,0,2.83,-2.43,2.39,.18,2.17)
 block(p,green,0,2.31,-3.38,.095,.99,.14)
 block(p,0x242825,0,1.37,-3.47,1.36,.62,.13)
 block(p,dark,0,.81,-3.54,2.53,.28,.2)
 for(let i=0;i<8;i++)block(p,green,0,1.13+i*.076,-3.55,1.43,.025,.02)
 block(p,green,0,1.47,1.11,2.51,.92,4.52)
 block(p,0x69654c,0,2.25,1.11,2.44,1.47,4.47)
 // Canvas bows, lashings and tailgate hardware.
 for(let j=0;j<18;j++){
  const a=(j+.5)*PI/18
  block(p,0x69654c,1.22*cos(a),2.972+.349*sin(a),1.11,.018,Math.hypot(1.22*sin(a),.349*cos(a))*.182,4.47,0,0,Math.atan2(1.22*sin(a),.349*cos(a)))
 }
 for(let f=0;f<6;f++){
  const t=(f+.5)/6
  block(p,0x5d5943,0,2.98+.338*t,1.11,2.437*Math.sqrt(1-t*t),.063,4.454)
 }
 for(let i=0;i<4;i++)block(p,0x34362b,0,1.2+i*.224,3.376,2.49,.018,.024)
 for(let x of [-1,-.38,.38,1])block(p,green,x,1.5,3.4,.09,.81,.083)
 block(p,dark,0,.671,3.426,2.38,.13,.097)
 block(p,0xc0bda6,0,.927,3.437,.49,.115,.019)
 for(let s of [-1,1]){
  turn(p,dark,.94*s,1.32,-3.462,.161,.123)
  turn(p,0xbcb8ae,.94*s,1.32,-3.531,.131,.035)
  turn(p,0xffe6af,.94*s,1.32,-3.552,.115,.022)
  block(p,0xca7924,.958*s,1.562,-3.446,.17,.061,.055)
  block(p,0xbc7813,.91*s,2.958,-3.193,.116,.061,.142)
  block(p,green,1.1*s,2.32,-3.32,.152,1.13,.185)
  block(p,green,1.087*s,2.34,-1.62,.165,1.11,.181)
  block(p,green,1.136*s,2.4,-2.88,.071,.721,.052)
  block(p,green,1.195*s,1.715,-2.49,.055,.836,1.65)
  block(p,dark,1.228*s,1.963,-1.824,.04,.055,.211)
  for(const z of [-3.187,-1.694])block(p,dark,1.221*s,1.726,z,.016,.745,.021)
  for(const h of [2.242,2.585])block(p,dark,1.28*s,h,-3.04,.36,.027,.039)
  block(p,dark,1.431*s,2.41,-3.03,.187,.435,.082)
  block(p,0x828885,1.431*s,2.41,-2.981,.163,.399,.017)
  block(p,0x141818,.529*s,2.305,-3.393,.864,.022,.021,0,0,.18*s)
  block(p,dark,.66*s,2.277,-3.39,.44,.037,.031,0,0,.49*s)
  block(p,0x2a2924,1.01*s,.803,-.48,.46,.575,1.181)
  for(let j of [-.88,-.093])block(p,0x696a5f,1.248*s,.804,j,.027,.58,.066)
  for(let k=0;k<8;k++){
   let z=k*.62-1.09
   block(p,0x474530,1.22*s,2.464,z,.033,1.06,.062)
   block(p,0x383728,1.26*s,1.508,z,.055,.886,.074)
   block(p,0xc3b99a,1.296*s,1.85,z,.013,.031,.042)
   for(let t=0;t<9;t++){
    const a=(t+.5)*PI/18
    block(p,0x544e38,1.221*cos(a)*s,2.977+.35*sin(a),z,.024,Math.hypot(1.22*sin(a),.349*cos(a))*.182,.05,0,0,s*Math.atan2(1.22*sin(a),.349*cos(a)))
   }
  }
  const lamp=new T.Mesh(new T.BoxGeometry(.423,.158,.092),new T.MeshStandardMaterial({name:'Brake',color:0x902012,emissive:0x91100b}))
  lamp.position.set(.897*s,.983,3.44);g.add(lamp)
  for(let [i,z] of [-2.26,1.01,2.48].entries()){
   const parts=[]
   for(let [r,c,w] of [[.577,0x1e1e1c,.43],[.38,0x323331,.461],[.344,green,.48],[.249,dark,.484],[.167,green,.51]])
    turn(parts,c,0,0,0,r,w,36,true)
   for(let j=0;j<32;j++){
    const a=j*PI/16
    block(parts,0x292925,0,.582*cos(a),.582*sin(a),.408,.043,.081,j%2?.14:-.14,a)
    if(j%4===0)turn(parts,0x858078,s*.251,.21*cos(a),.21*sin(a),.026,.028,6,true)
   }
   const wheel=model(parts);wheel.position.set(1.055*s,.603,z)
   wheel.name=['F','M','R'][i]+(s<0?'L':'R');g.add(wheel)
   block(p,dark,s*1.082,.681,z+.658,.476,.79,.047)
  }
 }
 g.add(model(p));return g
}
function copter(){
 const g=new T.Group(),parts=[],rotors=[],lights=[]
 function shell(geom,color,x,y,z,rx=0,ry=0,rz=0){
  geom.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x,y,z)
  let c=new T.Color(color),tint=[]
  for(let i=0;i<geom.attributes.position.count;i++)tint.push(c.r,c.g,c.b)
  geom.setAttribute('color',new T.Float32BufferAttribute(tint,3));parts.push(geom)
 }
 const pod=(c,x,y,z,w,h,d)=>shell(new T.SphereGeometry(1,20,12).scale(w,h,d),c,x,y,z)
 const tube=(c,x,y,z,r,h,rx=0,ry=0)=>shell(new T.CylinderGeometry(r*.92,r,h,14),c,x,y,z,rx,ry)
 pod(0x282e2e,0,0,0,.056,.043,.115)
 pod(0xc38d3f,0,.026,.008,.049,.024,.088)
 pod(0x161a1c,0,-.021,-.088,.032,.029,.035)
 tube(0x373d43,0,-.022,-.119,.022,.021,PI/2)
 tube(0x82adb9,0,-.022,-.13,.015,.006,PI/2)
 for(let i=-1;i<2;i++)block(parts,0x474846,0,.048,.047+i*.008,.043,.004,.003)
 // Segmented shell, hinge pins, side vents and bronze motor windings.
 pod(0x414949,0,.019,.063,.048,.03,.063)
 pod(0x1b2024,0,.03,.066,.041,.018,.057)
 block(parts,0xe68c23,0,.046,.069,.061,.006,.009)
 tube(0x13181d,0,-.022,-.134,.012,.008,PI/2)
 pod(0x5c8293,0,-.022,-.139,.0095,.0095,.003)
 for(let s of [-1,1]){
  pod(0x0d1114,.032*s,.013,-.092,.014,.014,.013)
  pod(0x5099ad,.032*s,.014,-.102,.008,.008,.006)
  for(let n=-2;n<=2;n++)block(parts,0x101419,.054*s,.004,n*.009,.008,.007,.004)
  tube(0x2d3539,.037*s,.048,.073,.0032,.068,-.49,s*.4)
  tube(0xd77825,.037*s,.078,.057,.0035,.008)
 }
 const blurMat=new T.MeshBasicMaterial({transparent:true,opacity:.195,color:0x252324,side:T.DoubleSide,depthWrite:false})
 const spinMat=new T.MeshStandardMaterial({color:0x2d2c2b,transparent:true,opacity:.56,side:T.DoubleSide,depthWrite:false})
 for(let a of [-1,1])for(let b of [-1,1]){
  const x=.164*a,z=.143*b,angle=Math.atan2(x,z)
  tube(0x4e5051,x*.51,.003,z*.51,.012,.213,PI/2,angle)
  tube(0x171b1b,x*.83,.004,z*.83,.013,.043,PI/2,angle)
  tube(0x202126,x,.015,z,.024,.051)
  tube(0x9a9585,x,.034,z,.022,.014)
  tube(0x25272a,x,.044,z,.015,.009)
  tube(0x645d50,x,.054,z,.006,.015)
  tube(0x171c1e,x,-.036,z,.006,.073)
  pod(0x1d1b19,x,-.069,z,.009,.006,.018)
  tube(0x373d40,x*.31,.002,z*.31,.015,.038)
  tube(0xaaaa9f,x*.31,.024,z*.31,.006,.007)
  tube(0xf59226,x*.78,.004,z*.78,.014,.011,PI/2,angle)
  tube(0xbf7843,x,.022,z,.0245,.008)
  for(let j=0;j<10;j++)block(parts,0x272929,x+.024*sin(j*.6283),.023,z+.024*cos(j*.6283),.006,.013,.004,j*.6283)
  const rotor=new T.Group()
  rotor.position.set(x,.052,z)
  for(let s of [-1,1]){
   const blade=new T.Mesh(new T.SphereGeometry(1,10,5).scale(.053,.002,.009),spinMat)
   blade.position.set(s*.054,0,.004*s);blade.rotation.x=.16*s;rotor.add(blade)
  }
  g.add(rotor);rotors.push({rotor,sign:a*b})
  const blur=new T.Mesh(new T.CircleGeometry(.107,28),blurMat)
  blur.rotation.x=-PI/2;rotor.add(blur)
  let light=new T.Mesh(new T.SphereGeometry(.011,9,5),new T.MeshBasicMaterial({color:b>0?0x863119:0x5c9280,toneMapped:false}))
  light.position.set(x,-.012,z);g.add(light);lights.push(light)
 }
 g.add(model(parts));g.userData.rotors=rotors;g.userData.lights=lights
 return g
}
export function linePoint(l,t,dir){
 let pts=l.pts,i=0,j=pts.length-1
 while(j>i+1){let k=(i+j)>>1;if(pts[k].t<t)i=k;else j=k}
 let p=pts[i],b=pts[j],f=clamp((t-p.t)/(b.t-p.t||1)),c=dir*mix(p.rx,b.rx,f),s=dir*mix(p.rz,b.rz,f)
 return {lift:mix(p.lift||0,b.lift||0,f),x:mix(p.x,b.x,f)+c*l.w*.47,z:mix(p.z,b.z,f)+s*l.w*.47,a:Math.atan2(s,c)}
}
// Two oriented footprints. Deck clearance is checked before horizontal overlap.
export function trafficHit(car,other){
 const x=other.x-car.x,z=other.z-car.z
 if(x*x+z*z>52||Math.abs(other.y-car.y)>(other.heavy?2.95:1.55))return false
 const c=cos(car.a),s=sin(car.a),u=cos(other.a),v=sin(other.a)
 const cw=.825,cl=2.095,ow=other.heavy?1.215:other.estate?.81:.848,ol=other.heavy?3.58:other.estate?2.12:2.08
 const parallel=abs(c*u+s*v),cross=abs(c*v-s*u)
 return abs(c*x+s*z)<cw+parallel*ow+cross*ol&&abs(s*x-c*z)<cl+parallel*ol+cross*ow&&
  abs(u*x+v*z)<ow+parallel*cw+cross*cl&&abs(v*x-u*z)<ol+parallel*cl+cross*cw
}
function endDrive(car,reason){
 if(car.crash)return
 car.crash={reason,speed:Math.round(car.speed),distance:car.distance}
 car.u=car.v=car.w=car.throttle=0;car.brake=1;car.collision=.39
}
function collide(car,x,z,r){
 let c=cos(car.a),s=sin(car.a)
 let across=(x-car.x)*c+(z-car.z)*s,fwd=(x-car.x)*s-(z-car.z)*c
 let dx=across-clamp(across,-.76,.76),dz=fwd-clamp(fwd,-1.84,1.84),d=hypot(dx,dz)
 if(d>r+.105)return
 if(d<.0001){dx=across<0?-1:1;dz=0;d=1}
 let a=dx/d,b=dz/d,m=Math.max(.02,r+.105-d)
 car.x-=(a*c+b*s)*m;car.z-=(a*s-b*c)*m
 let closing=car.u*b+car.v*a
 if(closing>0){car.u-=b*closing*1.14;car.v-=a*closing*1.14;car.w+=clamp(closing*(fwd*a-across*b)*.035,-1.8,1.8);if(closing>1.3)car.collision=.39}
}
export class Events{
 constructor(scene,world,sedan,wagon,shadow){
  this.scene=scene;this.world=world;this.roads=world.roads;this.traffic=[]
  this.r=random(world.roads.seed,191,8)
  this.models=[truck(),...['#889caa','#ded4ad','#365347','#4c5059','#a88153','#82949d'].map((hex,index)=>{
   const estate=!!wagon&&[0,3,5].includes(index)
   let g=(estate?wagon:sedan).clone()
   g.userData.estate=estate
   g.traverse(o=>{
    if(!o.isMesh)return
    o.castShadow=!o.material.transparent
    if(o.material.name==='Paint'){o.material=o.material.clone();o.material.color.set(hex)}
    if(o.material.name==='Brake'){o.material=o.material.clone();o.material.emissiveIntensity=.33}
   })
   return g
  })]
  if(shadow)for(const [i,obj] of this.models.entries()){
   const contact=shadow.clone(false);contact.position.y=.019
   if(!i)contact.scale.set(1.53,1,1.62)
   // LOD's clone stores only its levels. Put the same shadow in each.
   if(obj.isLOD)for(const l of obj.levels)l.object.add(contact.clone(false))
   else obj.add(contact)
  }
  this.drone=copter();scene.add(this.drone);this.drone.visible=false
  this.dvel=new T.Vector3();this.spin=1;this.breeze=0;this.state=0;this.timer=0;this.next=0;this.cool=0;this.encounters=0;this.history=[]
 }
 reset(){
  this.traffic.forEach(a=>this.scene.remove(a.obj));this.traffic=[];this.timer=0;this.next=0;this.drone.visible=false;this.cool=0;this.encounters=0;this.history=[]
 }
 spawn(car){
  const pool=[]
  for(let l of this.roads.lines.values()){
   if(l.kind==='dirt'||l.len<95)continue
   for(let p=10;p<l.pts.length-3;p+=21){
    let pt=l.pts[p],d=hypot(pt.x-car.x,pt.z-car.z)
    if(d>83&&d<265)pool.push([l,pt.t])
   }
  }
  for(let [i,obj] of this.models.entries()){
   if(obj.parent||!pool.length)continue
   let [l,t]=pool[Math.floor(this.r()*pool.length)],dir=this.r()<.5?1:-1
   if(!this.inited&&i===1&&(!this.roads.route||this.roads.lines.get(0)?.len>100)){l=this.roads.lines.get(this.roads.route?0:'0:1:0');t=this.roads.route?85:l.len-18;dir=-1}
   if(!this.inited&&i===0&&!this.roads.route){l=this.roads.lines.get('0:0:1');t=74;dir=-1}
   let q=linePoint(l,t,dir)
   if(hypot(q.x-car.x,q.z-car.z)<46)continue
   if(this.traffic.some(e=>hypot(e.x-q.x,e.z-q.z)<19))continue
   this.scene.add(obj)
   let limit=i?9+this.r()*8:7
   let brakes=[],wheels=[]
   obj.traverse(o=>{
    if(o.material?.name==='Brake')brakes.push(o.material)
    if(['FL','FR','ML','MR','RL','RR'].includes(o.name))wheels.push(o)
   })
   this.traffic.push({...q,obj,l,t,dir,heavy:i===0,estate:obj.userData.estate,steer:0,speed:limit,limit,wheels,brakes})
  }
  this.inited=true
 }
 tick(dt,car,mode){
  if(car.crash)return
  if(mode==='free'&&this.traffic.length)this.reset()
  this.cool-=dt
  if(mode!=='free'&&this.cool<=0){
   this.cool=1;this.traffic=this.traffic.filter(e=>{
    if(hypot(e.x-car.x,e.z-car.z)<340)return true
    this.scene.remove(e.obj);return false
   })
   this.spawn(car)
  }
  for(let e of this.traffic){
   let target=e.limit
   if(e.transition){target=0;e.transition-=dt;if(e.transition<=0){e.transition=0;this.branch(e)}}
   const size=e.heavy?3.7:2.2,s=sin(e.a),c=cos(e.a)
   for(let o of [car,...this.traffic]){
    if(o===e||abs(o.y-e.y)>3.1)continue
    let x=o.x-e.x,z=o.z-e.z,f=s*x-c*z,side=c*x+s*z
    if(f>0&&f<48&&abs(side)<(o.heavy||e.heavy?2.16:1.72))target=Math.min(target,Math.max(0,(f-size-(o.heavy?6:4))*.72))
   }
   for(const lamp of e.brakes||[])lamp.emissiveIntensity=target<e.speed-.5||e.speed<.24?4.4:.33
   e.speed+=clamp(target-e.speed,-7*dt,2.4*dt)
   e.t+=e.speed*dt*e.dir
   if(e.t>=e.l.len||e.t<0)this.branch(e)
   Object.assign(e,linePoint(e.l,e.t,e.dir))
   let h=e.y=this.roads.height(e.x,e.z)+e.lift,p=this.roads.deck(e.x+s,e.z-c,h)-h
   const slope=this.roads.deck(e.x+c,e.z+s,h)-h
   e.obj.position.set(e.x,h+(e.l.kind==='asphalt'?.074:.061),e.z);e.obj.rotation.set(p,-e.a,slope,'YXZ')
   const ahead=linePoint(e.l,e.t+4*e.dir,e.dir),angle=ahead.a-e.a
   const aim=clamp(Math.atan2(sin(angle),cos(angle))*(e.heavy?.94:.61),-.55,.55)
   e.steer+=(aim-e.steer)*(1-Math.exp(-dt*9))
   for(let w of e.wheels){
    const roll=w.rotation.x-e.speed*dt/(e.heavy?.603:e.estate?.299:.29)
    w.rotation.set(roll,w.name[0]==='F'?-e.steer:0,0,'YXZ')
   }
   if(trafficHit(car,e)){endDrive(car,e.heavy?'heavy':'vehicle');return}
  }
  const rise=car.y-this.roads.height(car.x,car.z)
  if(rise<1.6)for(let [x,z,r] of this.world.solids(car.x,car.z))collide(car,x,z,r)
  if(this.roads.bridgeLines&&rise>.28){
   // Use only barriers at the player's elevation. Project each bumper and
   // centre onto the same segments as the visible span, including tile seams.
   const bin=this.roads.bins.get(Math.floor(car.x/32)+','+Math.floor(car.z/32))||[]
   for(const {p,b,line} of bin){
    if(!(p.lift>.42)||abs((b.lift+p.lift)*.5-rise)>1.3||hypot(p.x-car.x,p.z-car.z)>10)continue
    for(const side of [-1,1]){
     if((p.open|b.open)&(side===1?1:2))continue
     const w=side*(line.w+.55),x=p.x+p.rx*w,z=p.z+p.rz*w
     const dx=b.x+b.rx*w-x,dz=b.z+b.rz*w-z
     for(const arm of [-1.84,0,1.84]){
      const t=clamp(((car.x+sin(car.a)*arm-x)*dx+(car.z-cos(car.a)*arm-z)*dz)/(dx*dx+dz*dz||1))
      collide(car,x+t*dx,z+t*dz,.17)
     }
    }
   }
  }
  if(rise<1.4)for(const [x,z,u,v] of this.world.tile(car.x,car.z)?.userData.edges||[]){
   const dx=u-x,dz=v-z,t=clamp(((car.x-x)*dx+(car.z-z)*dz)/(dx*dx+dz*dz||1))
   collide(car,x+dx*t,z+dz*t,.07)
  }
  this.fly(dt,car,mode==='all')
 }
 branch(e){
  let l=e.l,p=e.dir>0?l.pts.at(-1):l.pts[0],choices=[]
  for(let v of this.roads.lines.values())if(v!==l&&v.len>15){
   for(let dir of [1,-1]){
    let a=dir>0?v.pts[0]:v.pts.at(-1)
    if(hypot(p.x-a.x,p.z-a.z)<.5)choices.push({v,dir})
   }
  }
  let pick=choices.find(a=>a.v.kind===l.kind&&a.dir===e.dir)||choices[Math.floor(this.r()*choices.length)]
  if(!pick){e.dir*=-1;e.speed=0}else{e.l=pick.v;e.dir=pick.dir}
  e.t=e.dir>0?0:e.l.len
 }
 // The game samples an anchor once per scene and animates a world-space
 // spline. Turning the car never rotates a flight already in progress.
 flight(car,state){
  const r=this.r,s=this.side,d=this.drone
  this.state=state
  const heading=car.a,ca=cos(heading),sa=sin(heading)
  const point=(across,along,h)=>{
   const x=car.x+across*ca+along*sa,z=car.z+across*sa-along*ca
   return new T.Vector3(x,this.roads.deck(x,z,car.y)+h,z)
  }
  const span=clamp(car.u*1.6,0,30)
  const points=[d.position.clone()]
  if(state===0){
   points.push(point(s*8,22+span,3.8+r()),point(-s*1.8,14+span,2.1+r()),point(-s*10,8+span,4+r()))
  }else if(state===1){
   const radius=7+r()*8
   for(let j=0;j<4;j++){
    const a=PI*.79+j*.89
    points.push(point(s*radius*cos(a),span+radius*sin(a),3.7+r()*2))
   }
  }else if(state===4){
   this.history=[];this.duration=this.timer=4+r()*3;this.hold=0
   return
  }else if(state===5){
   // An oncoming obstacle follows a fixed path through the scene.
   points.push(point(s*.46,36,1.04),point(.16*s,24,.98),point(.1*s,8,1.04),point(0,-6,1.25),point(-s*6,-15,4))
  }else if(state===2){
   // Commit to a crossing once. This path is fixed once the encounter starts.
   points.push(point(s*2.9,5,2.1),point(.1,1.5,1.22),point(0,-1,.98),point(-s*4,-4,2.24))
  }else{
   const a=this.heading+(r()-.5)*1.3
   const start=d.position
   for(let f of [.12,.46,1])points.push(start.clone().add(new T.Vector3(sin(a)*65*f,2+14*f,-cos(a)*65*f)))
  }
  this.curve=new T.CatmullRomCurve3(points)
  const len=this.curve.getLength()
  this.duration=this.timer=Math.max([2.6,3,1.5,2.4,0,3.2][state]+r()*.48,len/[14,14,13,19,10,17][state])
  this.hold=state===2?.35+r()*1.25:r()*.35
 }
 fly(dt,car,active){
  const d=this.drone,r=this.r
  if(!active){d.visible=false;this.timer=0;return}
  this.timer-=dt
  if(this.timer<=0){
   if(!d.visible){
    d.visible=true;this.side=r()>.5?1:-1;this.heading=car.a+PI;this.dvel.set(0,0,0)
    const encounter=this.encounters++%4
    const next=encounter===1||encounter===3?5:encounter===2?4:0
    const a=car.a+this.side*(next===5?.013:next===4?2.56:.38+r()*.19)
    d.position.set(car.x+sin(a)*43,car.y+(next===5?1.52:7),car.z-cos(a)*43)
    this.flight(car,next)
   }else if(this.state===3||d.position.distanceToSquared(new T.Vector3(car.x,car.y,car.z))>94**2){
    d.visible=false;this.timer=1.6+r()*3.2;return
   }else this.flight(car,this.state===0?(r()<.5?1:2):this.state===1?(r()<.72?4:2):this.state===4?2:this.state===5&&r()<.5?4:3)
  }
  if(!d.visible)return
  this.breeze+=dt
  const t=this.breeze,q=clamp((this.duration-this.timer)/(this.duration-this.hold))
  const v=this.dvel,here=d.position
  let goal
  if(this.state===4){
   // The game follows delayed breadcrumb positions. It does not extrapolate motion.
   const h=this.history
   h.push([car.x,car.y,car.z])
   if(h.length>96)h.shift()
   const [x,y,z]=h[Math.floor((h.length-1)*q*.92)]
   goal=new T.Vector3(x+this.side*(1-q)*3,y+1.15+1.94*(1-q),z)
  }else goal=this.curve.getPointAt(q*(1+.25*(1-q)))
  const alert=[2,4,5].includes(this.state)
  // Dim physical navigation lights do not indicate gameplay state.
  goal.x+=.125*sin(1.71*t)+.104*cos(2.98*t)
  goal.y+=.084*sin(2.7*t)+.043*sin(4.79*t)
  goal.z+=.122*sin(t*2.35)
  const ground=this.roads.height(here.x,here.z)
  let floor=ground+.78
  for(let [x,z,r] of this.world.solids(here.x,here.z)){
   if(hypot(here.x-x,here.z-z)<r+1.6)floor=Math.max(floor,ground+(r>2?6.6:7.3))
  }
  goal.y=Math.max(floor,goal.y)
  const accel=goal.sub(here).multiplyScalar(15).addScaledVector(v,-7.2).clampLength(0,16)
  v.addScaledVector(accel,dt).clampLength(0,19)
  here.addScaledVector(v,dt);here.y=Math.max(here.y,ground+.59)
  if(hypot(v.x,v.z)>1.05){
   let a=Math.atan2(v.x,-v.z)-this.heading
   this.heading+=clamp(Math.atan2(sin(a),cos(a)),-1.7,1.7)*dt
  }
  this.spin+=dt*6*(.91+.019*v.y+.009*accel.length()+.017*sin(t*4.1)-this.spin)
  d.rotation.order='ZXY'
  d.rotation.x+=dt*6*(clamp(.035*accel.z+.009*v.z,-.39,.39)-d.rotation.x)
  d.rotation.z+=dt*6*(clamp(-.035*accel.x-.009*v.x,-.4,.4)-d.rotation.z)
  d.rotation.y=-this.heading
  for(let {rotor,sign} of d.userData.rotors)rotor.rotation.y+=sign*dt*424*this.spin
  const x=here.x-car.x,z=here.z-car.z
  if(alert&&abs(here.y-car.y-.78)<.75&&abs(x*cos(car.a)+z*sin(car.a))<1.02&&abs(x*sin(car.a)-z*cos(car.a))<2.22){
   endDrive(car,'drone')
  }
 }
}
