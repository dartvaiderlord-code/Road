import * as T from './lib/three.module.min.js'
const kinds=['cross','stop','yield','donetsk','center','bend',...[5,10,20,30,40,50,60,70,80,90,100,110,120].map(v=>'speed'+v)]
export function signMaterial(){
 const ctx=document.createElement('canvas').getContext('2d')
 ctx.canvas.width=ctx.canvas.height=1536
 kinds.forEach((type,i)=>{
  ctx.save();ctx.translate(i%5*307+153.5,Math.floor(i/5)*307+153.5)
  const red='#cd231e',blue='#125695',white='#e9e9dc',black='#14191b'
  function fill(bg,line,w){
   ctx.fillStyle=bg;ctx.fill()
   if(w){ctx.lineWidth=w;ctx.strokeStyle=line;ctx.stroke()}
  }
  function polygon(p,bg,color,w){
   ctx.beginPath();for(const [x,y] of p)ctx.lineTo(x,y)
   ctx.closePath();fill(bg,color,w)
  }
  function disk(x,y,r,bg,color,w){
   ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);fill(bg,color,w)
  }
  function text(t,h,color,x,y,limit){
   ctx.fillStyle=color;ctx.font='bold '+h+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle'
   ctx.fillText(t,x,y,limit)
  }
  ctx.lineJoin='round'
  if(type.startsWith('speed')){
   disk(0,0,139,white,white,5);disk(0,0,123,white,red,23)
   text(type.slice(5),143,black,0,7,197)
  }else if(type==='stop'){
   polygon(Array.from({length:8},(_,k)=>[143*Math.sin((k+.5)*Math.PI/4),143*Math.cos((k+.5)*Math.PI/4)]),red,white,12)
   text('STOP',99,white,0,7,239)
  }else if(type==='yield')polygon([[-132,-112],[132,-112],[0,121]],white,red,22)
  else if(type==='cross'){
   ctx.beginPath();ctx.roundRect(-137,-137,274,274,10);fill(blue,white,10)
   polygon([[0,-119],[-122,101],[122,101]],white)
   disk(4,-45,15,black)
   polygon([[0,-35],[-16,22],[-54,68],[-34,68],[0,36],[26,68],[45,68],[4,14],[19,-27]],black)
   polygon([[4,-16],[-26,8],[-44,11],[-42,-2],[-25,-6],[2,-31],[32,-9],[34,21],[21,21],[18,1]],black)
   ctx.fillStyle=black;for(let k=-2;k<=2;k++)ctx.fillRect(k*38-13,76,26,12)
  }else if(type==='bend'){
   polygon([[0,-130],[-132,109],[132,109]],white,red,16)
   text('!',145,black,0,43,60)
  }else{
   ctx.beginPath();ctx.roundRect(-146,-79,292,158,9);fill(blue,white,6)
   text(type==='donetsk'?'ДОНЕЦК':'ЦЕНТР',63,white,24,0,200)
   polygon([[-117,47],[-117,-19],[-131,-19],[-111,-47],[-91,-19],[-105,-19],[-105,47]],white)
  }
  ctx.restore()
 })
 const map=new T.CanvasTexture(ctx.canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
 const m=new T.MeshStandardMaterial({map,alphaTest:.49,side:T.DoubleSide,roughness:.48,metalness:.18})
 m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n if(!gl_FrontFacing)diffuseColor.rgb=vec3(.16,.17,.174);')}
 return m
}
export function signage(signs,objects,block,add,geometry){
 if(!signs?.length)return
 let pos=[],uv=[],idx=[]
 for(let {x,z,y,type,rx,rz} of signs){
  const n=kinds.indexOf(type)
  if(n<0)continue
  let size=n===3||n===4?1.52:.49
  const p=pos.length/3,h=y+(size>1?3.16:2.33)
  block(objects,0x939594,x,y+1.29,z,.077,3.04,.077)
  block(objects,0x5c5b52,x,y+.08,z,.19,.23,.19)
  for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]])pos.push(x+rx*size*a-rz*.075,h+size*b,z+rz*size*a+rx*.075)
  const u=n%5*307/1536,v=1-Math.floor(n/5)*307/1536,s=307/1536
  uv.push(u,v-s,u+s,v-s,u+s,v,u,v);idx.push(p,p+1,p+2,p,p+2,p+3)
 }
 if(pos.length)add(geometry(pos,uv,idx),'signs',true)
}
export function span(objects,block,p,b,rd,w,k){
 const y=rd.height(p.x,p.z)+(p.lift||0),h=rd.height(b.x,b.z)+(b.lift||0)
 const beam=(color,j,lift,width,depth)=>{
  const x=p.x+p.rx*j,z=p.z+p.rz*j,u=b.x+b.rx*j,v=b.z+b.rz*j
  block(objects,color,(x+u)*.5,(y+h)*.5+lift,(z+v)*.5,width,depth,Math.hypot(u-x,v-z,h-y)+.065,Math.atan2(u-x,v-z),-Math.atan2(h-y,Math.hypot(u-x,v-z)))
 }
 beam(0x686763,0,-.21,w*2+1.44,.45)
 if(p.lift>.75)for(const d of [-.9,-.3,.3,.9])beam(0x434342,d*w,-.598,.52,.52)
 for(const s of [-1,1]){
  if((p.open|b.open)&(s===1?1:2))continue
  const j=s*(w+.55)
  beam(0x99978c,j,.163,.39,.295)
  if((p.lift||0)<.42)continue
  beam(0x858985,j,.82,.16,.135)
  beam(0x656861,j,.53,.12,.143)
  block(objects,0x686966,p.x+p.rx*j,y+.5,p.z+p.rz*j,.127,.91,.127)
  if(k%3===0)block(objects,0xeba239,p.x+p.rx*j,y+.91,p.z+p.rz*j,.15,.13,.14)
 }
 if(k%8===0&&p.lift>1){
  const ground=rd.height(p.x,p.z)
  const crossRoad=(rd.bins.get(Math.floor(p.x/32)+','+Math.floor(p.z/32))||[]).some(e=>(e.p.lift||0)<.1&&Math.hypot(e.p.x-p.x,e.p.z-p.z)<10)
  if(!crossRoad){
   const angle=-Math.atan2(p.rz,p.rx)
   block(objects,0x82817a,p.x,y-.98,p.z,7.77,.57,1.42,angle)
   for(const side of [-1,1]){
    const x=p.x+p.rx*side*2.15,z=p.z+p.rz*side*2.15
    block(objects,0x706f6b,x,(ground+y)/2-.73,z,1.19,p.lift-.88,1.21,angle)
    block(objects,0x494947,x,ground+.23,z,1.36,.71,1.36,angle)
    if(p.lift>3.1)for(let k=0;k<4;k++)block(objects,k%2?0xa9a89a:0x343632,x,ground+.68+.22*k,z,1.205,.22,1.225,angle)
   }
  }
 }
}
