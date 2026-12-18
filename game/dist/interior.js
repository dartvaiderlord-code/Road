import * as T from './lib/three.module.min.js'
import {mergeGeometries} from './lib/BufferGeometryUtils.js'
import {textile,shadeCloth} from './textile.js'
function instrumentClock(material){
 const ctx=document.createElement('canvas').getContext('2d')
 ctx.canvas.width=480;ctx.canvas.height=128
 const map=new T.CanvasTexture(ctx.canvas)
 map.colorSpace=T.SRGBColorSpace;map.flipY=false
 material.map=map;material.emissiveMap=map;material.emissiveIntensity=.85
 let last=''
 return ()=>{
  const now=new Date(),time=[now.getHours(),now.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':')
  if(last===time)return
  last=time
  ctx.fillStyle='#101d22';ctx.fillRect(0,0,480,128)
  let x=92
  for(const digit of time){
   if(digit===':'){
    ctx.fillStyle='#a2edd8';for(const y of [42,80])ctx.fillRect(x,y,8,8)
    x+=21;continue
   }
   const segments=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'][+digit]
   const lines=[[9,0,42,0],[46,5,46,39],[46,51,46,85],[8,90,42,90],[3,51,3,85],[3,5,3,39],[8,45,41,45]]
   lines.forEach(([a,b,c,d],j)=>{
    ctx.strokeStyle=segments.includes('abcdefg'[j])?'#9cf0d9':'#203938'
    ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(x+a+7-b*.075,18+b);ctx.lineTo(x+c+7-d*.075,18+d);ctx.stroke()
   })
   x+=67
  }
  map.needsUpdate=true
 }
}
export function cabinDetails(game){
 const {cockpit,mats}=game
 game.seatTone={value:new T.Color()}
 shadeCloth(game.seatTone,game.cfg.fabric)
 for(const m of [mats.Upholstery,mats.Trim])if(m)textile(m,game.seatTone)
 const soft=new T.MeshStandardMaterial({color:0x252629,roughness:.81})
 const satin=new T.MeshStandardMaterial({color:0x535455,roughness:.47,metalness:.26})
 const dark=new T.MeshStandardMaterial({color:0x111215,roughness:.78})
 const speaker=new T.MeshStandardMaterial({color:0x323234,roughness:.67})
 const collections=new Map()
 function part(m,geo,x,y,z,rx=0,ry=0,rz=0){
  if(!collections.has(m))collections.set(m,[])
  collections.get(m).push(geo.rotateZ(rz).rotateY(ry).rotateX(rx).translate(x,y,z))
 }
 const bar=(m,x,y,z,w,h,d)=>part(m,new T.BoxGeometry(w,h,d),x,y,z)
 for(const s of [-1,1]){
  const x=s*.367
  bar(dark,x,.342,-.531,.487,.014,.683)
  for(const k of [-1,1]){
   bar(soft,x+.241*k,.351,-.531,.009,.009,.684)
   bar(soft,x,.351,-.531+.34*k,.47,.009,.009)
  }
  for(let i=0;i<29;i++){
   const h=-.832+i*.021
   bar(soft,x,.351,h,.447,.005,.006)
  }
  for(let i=0;i<16;i++)bar(soft,x-.214+i*.0285,.351,-.537,.006,.004,.605)
  // Door speaker basket, perforations, recessed lock and power switches.
  const dx=.694*s
  part(soft,new T.CylinderGeometry(.085,.089,.023,42),s*.706,.474,-.517,0,0,Math.PI/2)
  part(satin,new T.TorusGeometry(.081,.0027,6,48),dx,.474,-.517,0,Math.PI/2)
  part(dark,new T.CircleGeometry(.076,48),dx,.474,-.517,0,-s*Math.PI/2)
  for(let n=-14;n<=14;n++){
   const v=n*.0052,r=Math.sqrt(.076**2-v*v)
   bar(speaker,dx-s*.0013,.474+v,-.517,.002,.0031,r*2)
   bar(speaker,dx-s*.0013,.474,-.517+v,.002,r*2,.0027)
  }
  part(dark,new T.CylinderGeometry(.008,.009,.043,18),s*.72,.872,.107)
  part(satin,new T.SphereGeometry(.008,12,8),s*.72,.893,.107)

 }
 for(const [m,parts] of collections){
  const merged=mergeGeometries(parts)
  const o=new T.Mesh(merged,m);o.receiveShadow=true;cockpit.add(o)
  for(const p of parts)p.dispose()
 }
 const clock=instrumentClock(mats.ClockGlass)
 // Cylindrical rollers, from the leftmost odometer digit to trip tenths.
 // Move only during the last few metres before a carry, then wrap the atlas.
 let rollers
 cockpit.traverse(o=>{if(o.material?.name==='Odometer')rollers=o.geometry.attributes.uv})
 const initial=rollers.array.slice(),stride=rollers.count/10
 let last=-1
 mats.Odometer.map.wrapT=mats.Odometer.emissiveMap.wrapT=T.RepeatWrapping
 return ()=>{
  clock()
  const metres=Math.floor(game.car.distance*10)/10
  if(metres===last)return
  last=metres
  for(let j=0;j<10;j++){
   const scale=j<6?1000*10**(5-j):100*10**(9-j)
   const m=metres+(j<6?57218000:357400)
   const carry=Math.max(0,1-(scale-m%scale)/(j===9?19:5))
   const delta=(Math.floor(m/scale)%10+carry-Number('0572183574'[j]))*.1
   for(let i=stride*j;i<stride*(j+1);i++)rollers.setY(i,initial[i*2+1]+delta)
  }
  rollers.needsUpdate=true
 }
}
