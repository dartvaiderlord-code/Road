import {readFileSync as fs} from 'node:fs'
import {unpack,choose} from './dist/district.js'
import {Roads,importRoute} from './dist/roads.js'
const get=n=>fs('dist/assets/'+n),j=n=>JSON.parse(get(n+'.json'))
let data=Object.assign(unpack(get('roads.bin').buffer,get('dem.bin').buffer,j('towns')),{mainline:j('mainline'),strip:j('strip')})
console.time('clip');let pkg=choose(data,{mode:'highway'});console.timeEnd('clip')
console.log(pkg.name,pkg.area.trunk,pkg.area.length,pkg.roads.length,pkg.area.capped,pkg.dem.w,pkg.dem.h)
console.time('road');let rd=new Roads(71,importRoute(JSON.stringify(pkg)),{furniture:j('furniture')});console.timeEnd('road')
console.log(rd.lines.get(0).len,rd.start(),process.memoryUsage().heapUsed)
const [x0,y0]=data.mainline[0],local=([x,y])=>[(x-x0)*111320*Math.cos(y0*Math.PI/180),(y0-y)*111320]
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Events,trafficHit,linePoint} from './dist/actors.js'
import {Car,step} from './dist/physics.js'
import * as T from './dist/lib/three.module.min.js'
import {FeatureIndex} from './dist/features.js'
assert(!pkg.area.capped&&pkg.area.trunk>43400)
const raw=get('scenery.bin'),index=new FeatureIndex(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))
rd.features=index
const entries=[...index.bounds(36.5,46.75,40.5,50.25)]
console.log('archive',entries.length,'buildings',entries.filter(f=>f.k===1).length)
assert(entries.filter(f=>f.k===1).length>=103000)
if(process.env.PACKAGE_OUT)writeFileSync(process.env.PACKAGE_OUT,JSON.stringify(pkg))
const signs=[...rd.furniture.values()].flat()
console.log('signs',signs.length,signs.filter(s=>s.type==='cross').length)
assert(signs.some(s=>s.type==='donetsk')&&signs.some(s=>s.type==='cross'))
const V=i=>new T.Vector2(...local(data.mainline[i]))
const A=V(192),D=V(193).sub(A),C=V(207),E=V(208).sub(C)
const t=C.clone().sub(A).cross(E)/D.cross(E),u=C.clone().sub(A).cross(D)/D.cross(E)
assert(t>0&&t<1&&u>0&&u<1)
const {x,y:z}=A.clone().addScaledVector(D,t)
const low=rd.height(x,z),high=low+6.35
const cfg={spring:1,grip:1,power:1,sensitivity:1,abs:true,assist:true,tc:true}
const car=new Car(rd,cfg)
for(const [y,d] of [[low,D],[high,E]]){
 assert(Math.abs(rd.deck(x,z,y)-y)<.001)
 const dir=d.clone().normalize(),a=Math.atan2(dir.x,-dir.y)
 car.reset({x:x-9*dir.x,z:z-9*dir.y,a,y})
 car.u=11
 for(const w of car.wheels)w.omega=11/.29
 let max=0
 for(let k=0;k<200;k++){
  car.tick({gas:.2})
  max=Math.max(max,Math.abs(car.y-rd.height(car.x,car.z)-(y-low)-.055))
 }
 console.log('traverse deck',y-low,'max vertical error',max)
 assert(max<.2)
}
const other={x,z,a:1,y:high}
assert(!trafficHit({x,z,a:0,y:low},other))
assert(trafficHit({x,z,a:0,y:high},other))
assert(!trafficHit({x:x+2,z,a:0,y:high},{...other,a:0}))
const scene=new T.Scene(),ev=new Events(scene,{roads:rd,solids:()=>[],tile:()=>null},new T.Group())
for(const heavy of [false,true]){
 ev.reset();car.reset(rd.start());car.u=15
 ev.traffic.push({l:rd.lines.get(0),t:1,dir:1,heavy,obj:new T.Group(),speed:0,limit:0,wheels:[],...linePoint(rd.lines.get(0),1,1)})
 ev.cool=1;ev.tick(step,car,'traffic')
 assert.equal(car.crash?.reason,heavy?'heavy':'vehicle')
 const prev=car.x;car.tick({gas:1});assert.equal(car.x,prev);assert.equal(car.speed,0)
}
for(const [n,dodge] of [[1,true],[1,false],[2,false],[0,false]]){
 ev.reset();car.reset(rd.start());ev.encounters=n
 let states=new Set()
 for(let i=0;i<120*(n===1?6:n===2?10:29);i++){
  if(dodge&&i<110){car.x+=Math.cos(car.a)*.042;car.z+=Math.sin(car.a)*.042}
  ev.fly(step,car,true)
  if(ev.drone.visible)states.add(ev.state)
  if(car.crash)break
 }
 console.log({states:[...states],dodge,crash:car.crash})
 if(n===1)assert.equal(!!car.crash,!dodge)
}
ev.reset();car.reset(rd.start())
for(let i=0;i<200;i++)ev.tick(step,car,'free')
assert(!car.crash&&!ev.drone.visible&&!ev.traffic.length)

const l=rd.lines.get(0)
let bad=[],jitter=[],cnt=0,miss=[],hprev
for(let i=0;i<l.pts.length;i++){
 const p=l.pts[i]
 const x=p.x+p.rx*1.76,z=p.z+p.rz*1.76
 const height=rd.height(x,z)+(p.lift||0)
 const q=rd.sample(x,z,hprev??height)
 const delta=Math.abs(height+.055-q.y)
 if(delta>.115)bad.push([i,Math.round(p.t),delta,p.lift])
 if(q.surface==='dirt'||q.surface==='gravel')miss.push([i,p.t])
 if(hprev!=null&&Math.abs(q.y-hprev)>.47)jitter.push([i,p.t,q.y-hprev])
 hprev=q.y
 cnt++
}
console.log({cnt,heightUnexpected:bad.length,first:bad.slice(0,4),largest:bad.sort((a,b)=>b[2]-a[2]).slice(0,2),jumps:jitter.length,sample:jitter.slice(0,2),offroad:miss.length})

assert(!bad.length&&!miss.length&&!jitter.length)
