import * as T from './lib/three.module.min.js'
import {random} from './roads.js'
const {cos,sin,PI}=Math
export function numbers(){
 const c=document.createElement('canvas').getContext('2d')
 c.canvas.width=2048;c.canvas.height=112
 c.textAlign='center';c.font='bold 73px sans-serif'
 for(let i=0;i<16;i++){
  const x=i*128
  c.fillStyle=['#284053','#295554','#315275','#6f3a29'][i%4];c.fillRect(x,0,128,112)
  c.strokeStyle='#e7e1c9';c.lineWidth=3;c.strokeRect(x+6,7,116,97)
  c.fillStyle='#efe6cf';c.fillText(String(3+i*2),x+64,82)
  c.fillStyle='#9ca0a0';c.fillRect(x+10,52,5,5);c.fillRect(x+113,52,5,5)
 }
 const t=new T.CanvasTexture(c.canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8
 return new T.MeshStandardMaterial({map:t,side:T.DoubleSide,roughness:.48,metalness:.18})
}
export function dish({bar,face},u,h,d){
 const bracket=0x5b5750
 bar(bracket,u,h-.253,d+.21,.066,.059,.415)
 bar(bracket,u,h-.152,d+.38,.058,.27,.059)
 const ring=(j,r)=>{
  const a=j*PI/10,t=sin(a)*.37*r,k=.128*r*r
  return [u+cos(a)*.37*r+.27*k,h+t*.898+k*.39,d+.41-t*.4+k*.86]
 }
 for(let j=0;j<20;j++)for(let k=0;k<3;k++){
  const i=k/3,a=(k+1)/3
  face('trim',k===2?0xa9a89f:0xbdb9ae,ring(j,i),ring(j,a),ring(j+1,a),ring(j+1,i))
 }
 bar(bracket,u+.055,h-.177,d+.75,.026,.023,.55)
 bar(0xbbbeb9,u+.055,h-.121,d+.986,.081,.101,.149)
 bar(0x493f3a,u+.055,h-.121,d+.967,.103,.08,.04)
}
// Hinged shutters, grape arbour, bolt heads, porch flowers and cellar stores.
export function frontage(v,x,y,z,angle,w,d,h,side,trim){
 const r=random(x*13|0,z*16|0,55)
 const frame=v.frame(x,y,z,angle),{box,bar,face,rect,at}=frame
 const sideWindow=-side*w*.75
 const num=Math.floor(r()*16)
 rect('numbers',0xffffff,-side*(w-.29),2.29,d+.148,.363,.321,.061,.974,num*.0625+.0008)
 if(r()<.48)dish(frame,side*(w-.43),h-.344,d+.14)
 if(r()<.55){
  for(const s of [-1,1]){
   const X=sideWindow+s*.907
   box('board',[.45,.63,.64],X,1.81,d+.084,.367,1.48,.055)
   for(let j=0;j<12;j++)bar(trim,X,1.19+.112*j,d+.137,.35,.037,.046)
   for(const k of [-1,1])bar(0x474440,X,1.81+k*.51,d+.165,.272,.047,.03)
  }
 }
 if(r()<.62){
  const u=-side*w*.25
  bar(0x693e2b,u,1.093,d+.272,1.21,.17,.22)
  bar(0x97583b,u,1.189,d+.272,1.26,.039,.25)
  bar(0x3c3028,u,1.212,d+.272,1.16,.009,.192)
  for(let i=0;i<28;i++){
   const X=u+r()*1.08-.54,b=1.28+r()*.19,t=d+.21+r()*.154
   face('trim',i%2?0x4c5621:0x435321,[X,1.21,t],[X+.031,1.21,t],[X+.079,b,t+.049],[X+.008,b-.05,t+.029])
   const hue=[0x9d282a,0xd18c2d,0xc0ad81][num%3]
   if(i%3)bar(hue,X+.04,b,t+.031,.047,.043,.039)
  }
 }
 const rear=d+1.12,front=d+2.99,a=side*(w-1.08)
 if(r()<.49){
  for(const i of [-1,1]){
   const U=a+i*1.028
   bar(0x584a38,U,1.04,front,.087,3.04,.082)
   bar(0x5f5545,U,2.52,(front+rear)*.5,.102,.136,front-rear+.387)
   for(let k=0;k<4;k++)bar(0x786146,U,1.022+.371*k,(front+rear)*.5,.038,.036,front-rear)
  }
  for(let j=0;j<7;j++)bar(0x71614d,a,2.606,rear+.317*j,2.431,.064,.088)
  for(let j=0;j<145;j++){
   const X=a+r()*2.13-1.065,Z=rear+r()*1.98,B=2.634+r()*.15
   const c=[0x4c5921,0x69722d,0x595c25,0x836329][j%4]
   face('trim',c,[X-.075,B,Z],[X,B+.033,Z-.094],[X+.115,B-.043,Z],[X+.031,B-.091,Z+.154])
  }
 }else{
  const u=side*(w+1.41),len=5
  const [X,,Z]=at([u,0,-.52])
  if(v.rd.near(X,Z).d<9.5)return
  const metal=0x7d847c
  const pt=(q,b,r=1)=>[u+1.23*r*cos(q),.58+1.47*r*sin(q),-3.02+b]
  for(let k=0;k<11;k++){
   const q=k*PI/11,t=(k+1)*PI/11
   face('film',0xc6cdc0,pt(q,0),pt(t,0),pt(t,len),pt(q,len))
   for(let n=0;n<6;n++)face('trim',metal,pt(q,n,1.008),pt(t,n,1.008),pt(t,n+.043,1.008),pt(q,n+.043,1.008))
   for(let n of [0,len])face('film',0xb7c0b6,pt(q,n),pt(t,n),pt(t,n,0),pt(q,n,0))
  }
  for(let i of [-1,1]){
   box('board',[.63,.65,.59],u+i*1.21,.038,-.5,.08,1.16,5.04)
   bar(metal,u+i*.42,.818,2.069,.06,2.15,.049)
  }
  bar(metal,u,1.87,2.069,.9,.061,.059)
  bar(0x888d84,u,1.14,2.069,.88,.043,.058)
  v.root.userData.solid.push([X,Z,1.4])
 }
}
