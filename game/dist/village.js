import {frontage,numbers} from './yards.js'
import * as T from './lib/three.module.min.js'
import {random} from './roads.js'
const {cos,sin,PI,hypot}=Math
const pick=(r,a)=>a[Math.floor(r()*a.length)]
export function villageMaterials(manager){
 const load=(path,albedo)=>{
  const t=new T.TextureLoader(manager).load(url(path+'.jpg'))
  t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8
  if(albedo)t.colorSpace=T.SRGBColorSpace
  return t
 }
 const types={numbers:numbers(),film:new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.36,transparent:true,opacity:.61,vertexColors:true,depthWrite:false,forceSinglePass:true})}
 for(const [key,n,rough,metal] of [
  ['brick','brick_wall_005',.84,0],['plaster','grey_plaster_02',.92,0],
  ['board','wood_planks_grey',.83,0],['tile','roof_tiles_14',.68,0],['galv','corrugated_iron_02',.52,.46]
 ]){
  types[key]=new T.MeshStandardMaterial({map:load(n+'_Diffuse',true),vertexColors:true,side:T.DoubleSide,roughness:rough,metalness:metal})
  if(key!=='tile'&&key!=='galv'){
   types[key].normalMap=load(n+'_nor_gl',false)
   types[key].normalScale.set(.66,.66)
  }
 }
 types.trim=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.65,metalness:.18})
 // Small variable curtains, blinds and plants are visible behind the window
 // frames. Varying reflectance keeps rooms on the same facade independent.
 const c=document.createElement('canvas').getContext('2d')
 c.canvas.width=1024;c.canvas.height=256
 const r=random(6,89,387)
 for(let i=0;i<4;i++){
  c.save();c.translate(i*256,0)
  c.fillStyle=['#354045','#484542','#3d4149','#41444a'][i];c.fillRect(0,0,256,256)
  for(let n=0;n<256;n++){
   c.fillStyle='rgba(201,197,173,'+(.17+.11*sin(n*.27)+.102*r())+')'
   if(i===2)c.fillRect(0,n,256,1)
   else for(const s of [-1,1]){
    const gap=i===1?98:138
    c.fillRect(s===1?0:256,n,s*(gap-46*sin(2.27*n/256)),1)
   }
  }
  for(const s of [-1,1])for(let n=0;n<94;n++){
   c.fillStyle='rgba(218,207,178,'+(.4+.26*sin(n*.29)+.055*r())+')'
   c.fillRect(s===1?n:255-n,0,1,n<55?256:(94-n)*3.3)
  }
  if(i===3)for(let k=0;k<19;k++){
   c.fillStyle='#252b1f';c.beginPath();c.ellipse(145+r()*44,242-r()*51,4,19,(r()-.5)*3,0,PI*2);c.fill()
  }
  c.restore()
 }
 const curtain=new T.CanvasTexture(c.canvas);curtain.colorSpace=T.SRGBColorSpace;curtain.anisotropy=4
 types.pane=new T.MeshStandardMaterial({map:curtain,side:T.DoubleSide,vertexColors:true,roughness:.138,metalness:.36,envMapIntensity:.74})
 // Weathered enamel signs with a thin light keyline. Use one atlas
 // across all markets in the generated countryside.
 const sign=document.createElement('canvas').getContext('2d')
 sign.canvas.width=2048;sign.canvas.height=144
 for(let k=0;k<2;k++){
  const x=k*1024
  sign.fillStyle=k?'#815332':'#1c534c';sign.fillRect(x,0,1024,144)
  sign.strokeStyle='#e2cc9c';sign.lineWidth=4;sign.strokeRect(x+12,11,1000,122)
  sign.font='bold 86px sans-serif';sign.textAlign='center'
  sign.fillStyle='#ffedc3';sign.fillText(k?'П Р О Д У К Т Ы':'ОВОЩИ  •  ФРУКТЫ',x+512,104,929)
 }
 for(let i=0;i<13000;i++){
  sign.fillStyle=i%3?'#1e2d262e':'#c3aea42d'
  sign.fillRect(r()*2048,r()*144,1+r()*4,1+r()*2)
 }
 const shop=new T.CanvasTexture(sign.canvas);shop.colorSpace=T.SRGBColorSpace;shop.anisotropy=8
 types.market=new T.MeshStandardMaterial({map:shop,side:T.DoubleSide,roughness:.43,metalness:.27,vertexColors:true})
 return types
}
// Faces of each surface are batched per terrain cell, including the small
// parts. No individual draw call for every fence board, bracket or sill.
export class Village{
 constructor(root,rd){
  this.root=root;this.rd=rd;this.distant=root.userData.distant;this.blocks={};root.userData.lots=[]
 }
 draw(add,geometry){
  for(const [name,b] of Object.entries(this.blocks))add(geometry(b.p,b.uv,b.i,null,b.c),name,name!=='pane'&&name!=='film')
 }
 frame(x,y,z,angle){
  const u=cos(angle),v=sin(angle),cl=new T.Color()
  const at=([a,b,c])=>[x+a*u+c*v,y+b,z-a*v+c*u]
  const face=(name,col,p,q,r,s,w=1,h=1,o=0)=>{
   const m=this.blocks[name]??={p:[],uv:[],i:[],c:[]}
   const start=m.p.length/3
   if(typeof col==='number')cl.setHex(col)
   else cl.setRGB(...col)
   for(const a of [p,q,r,s]){
    m.p.push(...at(a));m.c.push(cl.r,cl.g,cl.b)
   }
   m.uv.push(o,0,o+w,0,o+w,h,o,h)
   m.i.push(start,start+1,start+2,start,start+2,start+3)
  }
  const rect=(name,col,a,b,c,w,h,us=w*.5,vs=h*.5,o=0)=>{
   const i=a-w/2,j=a+w/2,l=b-h/2,t=b+h/2
   face(name,col,[i,l,c],[j,l,c],[j,t,c],[i,t,c],us,vs,o)
  }
  const box=(name,col,a,b,c,w,h,d)=>{
   const i=a-w/2,j=a+w/2,l=b-h/2,t=b+h/2,m=c-d/2,n=c+d/2
   for(const k of [-1,1]){
    const f=k>0?n:m,r=k>0?j:i,s=k>0?i:j
    face(name,col,[s,l,f],[r,l,f],[r,t,f],[s,t,f],w*.45,h*.45)
    face(name,col,[r,l,m],[r,l,n],[r,t,n],[r,t,m],d*.45,h*.45)
    const b0=k>0?t:l
    face(name,col,[i,b0,n],[j,b0,n],[j,b0,m],[i,b0,m],w*.45,d*.45)
   }
  }
  const bar=(colour,...a)=>box('trim',colour,...a)
  return {at,rect,box,bar,face}
 }
 stopDetails(x,y,z,angle){
  if(this.distant)return
  const {box,bar,at}=this.frame(x,y,z,angle)
  // Pivoting square litter bin with a steel liner by the open end.
  const metal=0x335056
  for(const s of [-1,1]){
   bar(metal,2.369+s*.236,.365,.822,.04,.72,.045)
   bar(0x282c2d,2.369+s*.236,.048,.822,.093,.055,.32)
   bar(0x99978c,2.369+s*.236,.577,.822,.092,.057,.063)
  }
  bar(metal,2.369,.434,.822,.405,.566,.37)
  bar(0x94948b,2.369,.714,.822,.424,.044,.389)
  bar(0x181919,2.369,.739,.822,.383,.009,.351)
  for(const a of [-1,1])bar(0x283c42,2.369+a*.174,.441,1.012,.025,.49,.022)
  const pt=at([-3.95,0,-.224]),rd=this.rd
  if(rd.near(pt[0],pt[2]).d<5.68)return
  const f=this.frame(pt[0],rd.height(pt[0],pt[2]),pt[2],angle)
  // Separate slats over a cast steel support on both sides.
  for(let i=0;i<6;i++)f.box('board',[1.1,.69,.38],0,.439,(i-2.5)*.084,1.87,.046,.078)
  for(let i=0;i<4;i++)f.box('board',[1.03,.62,.32],0,.583+i*.095,-.23-i*.017,1.87,.085,.043)
  for(const k of [-.729,.729]){
   f.bar(metal,k,.386,0,.068,.07,.513)
   f.bar(metal,k,.354,-.263,.059,1.12,.062)
   f.bar(metal,k,.082,.201,.058,.64,.06)
   for(let i=0;i<4;i++)f.bar(0x878777,k,.583+i*.095,-.206-i*.017,.019,.019,.012)
  }
  this.root.userData.solid.push([pt[0],pt[2],.54])
 }
 stall(x,z,angle,kind){
  const rd=this.rd,rem=random(Math.round(x*5),Math.round(z*7),rd.seed+4)
  const y=rd.height(x,z)+.146
  const {box,bar,face,rect,at}=this.frame(x,y,z,angle)
  this.root.userData.lots.push({x,y,z,angle,w:2.68,d:1.9,kind:'market'})
  for(let i=-1;i<2;i++){
   const p=at([i*1.72,0,.23])
   this.root.userData.solid.push([p[0],p[2],1.61])
  }
  const enamel=kind?0x794133:0x2a5a55,cream=0xd2caaa
  box('plaster',[.45,.46,.44],0,-.312,0,5.51,.705,3.8)
  box('galv',kind?[1.03,.89,.75]:[.73,.884,.838],0,1.424,0,5.39,2.79,3.64)
  box('galv',[.47,.47,.47],0,2.869,0,5.88,.18,4.14)
  bar(enamel,0,2.985,2.079,5.65,.719,.148)
  rect('market',0xffffff,0,2.985,2.16,5.59,.685,.497,.998,kind*.5+.001)
  bar(0x353c3b,0,1.64,1.834,4.75,1.577,.091)
  for(const s of [-1,1])bar(enamel,2.647*s,1.41,1.849,.119,2.79,.138)
  if(this.distant)return
  // Slab apron follows the grade between the road shoulder and the counter.
  for(let i=-3;i<=3;i++)for(let j=0;j<3;j++){
   const a=i*1.053,b=2+j*1.18
   const pt=(u,v)=>{
    const p=at([u,0,v])
    return [u,rd.height(p[0],p[2])-y+.058,v]
   }
   face('plaster',[.557,.541,.498],pt(a-.519,b+.579),pt(a+.519,b+.579),pt(a+.519,b-.579),pt(a-.519,b-.579))
  }
  bar(enamel,0,.663,1.883,5.346,.761,.165)
  for(let i=0;i<5;i++){
   const a=(i-2)*.927
   rect('pane',0xc1c5cd,a,1.673,1.895,.906,1.384,.25,1,(i%4)*.25)
   bar(cream,a+.456,1.69,1.934,.054,1.436,.091)
  }
  // Timber ledge, metal drip edges, roller shutters and cantilevered awning.
  for(const h of [1.01,2.148,2.411])bar(cream,0,h,1.935,4.7,.057,.084)
  for(let i=0;i<6;i++)bar(0x8e9082,0,2.416-i*.036,1.994,4.735,.033,.041)
  box('board',[1.26,1.08,.839],0,.957,2.16,4.969,.087,.53)
  for(const s of [-1,1]){
   bar(enamel,s*2.381,1.089,3.07,.061,2.715,.061)
   bar(enamel,s*2.381,2.409,2.491,.053,.077,1.193)
   bar(0x777262,s*2.381,2.117,3.076,.071,.056,.075)
  }
  for(let i=0;i<24;i++){
   const a=(i-12)*.228,b=a+.228,col=i%2?enamel:cream
   face('trim',col,[a,2.453,3.22],[b,2.453,3.22],[b,2.573,1.868],[a,2.573,1.868])
   face('trim',col,[a,2.284,3.225],[b,2.284,3.225],[b,2.453,3.22],[a,2.453,3.22])
  }
  for(let k=0;k<6;k++){
   let x=(k-2.5)*.69
   const wood=[1.257,.914,.558],tints=[0x963c26,0x93904a,0xd28a38,0x4d6939,0xc0ad57,0xa34b37]
   for(let j=0;j<3;j++)box('board',wood,x,1.032+j*.057,2.403,.64,.046,.022)
   for(let s of [-1,1])box('board',wood,x+s*.31,1.094,2.208,.03,.203,.399)
   bar(0x392c1f,x,1.12,2.189,.593,.139,.373)
   // Rounded piles of produce are part of the same tile geometry.
   for(let u=-2;u<=2;u++)for(let v=0;v<3;v++){
    const a=x+u*.113+rem()*.021,z=2.06+v*.122,y=1.169+rem()*.034
    const p=(j,r,h)=>[a+cos(j*PI/3)*r,y+h,z+sin(j*PI/3)*r]
    const tint=new T.Color(tints[k]).multiplyScalar(.69+rem()*.6).toArray()
    for(let j=0;j<6;j++){
     face('trim',tint,p(j,.055,0),p(j+1,.055,0),p(j+1,.03,.046),p(j,.03,.046))
     face('trim',tint,p(j,.03,.046),p(j+1,.03,.046),p(j+2,.006,.05),p(j,.006,.05))
    }
   }
  }
  for(const s of [-1,1])for(let n=0;n<3;n++){
   const a=s*1.87,b=.144+n*.223
   box('board',[1,.721,.522],a,b,2.316,.744,.195,.622)
   for(let j=0;j<2;j++)bar(0x422f23,a,b+j*.057,2.63,.69,.013,.018)
   for(const k of [-1,1])bar(0x806344,a+k*.319,b,2.65,.052,.203,.033)
  }
  // Door and handle on the short end wall.
  const q=at([2.7,0,0]),f=this.frame(q[0],y,q[2],angle+PI/2)
  f.box('board',[.43,.57,.53],0,1.136,0,1.03,2.17,.071)
  f.rect('pane',0xa3a5a3,0,1.63,.046,.773,.826,.25,1)
  f.bar(0xb7b5a4,-.347,1.061,.081,.178,.035,.077)
 }
 cottage(x,z,angle,seed){
  const r=random(Math.round(31*x),Math.round(11*z),seed),rd=this.rd,y=rd.height(x,z)
  const {face,box,bar,at}=this.frame(x,y,z,angle)
  const w=3.95+r()*1.23,d=2.86+r()*.71,h=3.12+r()*.48,top=h+1.3+r()*.82
  const kind=pick(r,['brick','plaster','plaster','board'])
  const wall=kind==='plaster'?pick(r,[[1.66,1.81,1.88],[.97,1.57,1.9],[1.61,1.35,1.07],[1.48,1.83,1.45]]):kind==='board'?pick(r,[[1.1,1.02,.86],[.78,1.16,1.24],[1.18,.92,.72]]):[.96,.97,.94]
  const trim=pick(r,[0x417064,0x405e6c,0x864e32,0xcac1aa,0x4a7389,0x4b4945])
  const roof=pick(r,['tile','galv','galv']),roofTint=roof==='tile'?[.75,.71,.64]:pick(r,[[.46,.48,.53],[.76,.46,.39],[.45,.64,.59]])
  const doorSide=r()<.5?1:-1,door=doorSide*(w-1.08)
  this.root.userData.lots.push({x,y,z,angle,kind,w,d})
  this.root.userData.solid.push([x,z,Math.min(w,d)+.64])
  box('plaster',[.4,.4,.43],0,-.394,0,w*2+.21,1.55,d*2+.21)
  box(kind,wall,0,(.35+h)*.5,0,w*2,h-.35,d*2)
  const W=w+.38,D=d+.41,R=top-h,hip=r()<.46,Q=hip?W*.57:W
  for(const k of [-1,1]){
   face(roof,roofTint,[-W,h,k*D],[W,h,k*D],[Q,top,0],[-Q,top,0],W*.75,hypot(D,R)*.34)
   if(hip)face(roof,roofTint,[W*k,h,D],[W*k,h,-D],[Q*k,top,0],[Q*k,top,0],D*.73,R*.81)
   else{
    face(kind,wall,[w*k,h,d+.07],[w*k,h,-d-.07],[w*k,top,0],[w*k,top,0],d,R*.54)
    for(let i=0;i<6;i++)bar(0x443f39,(w+.02)*k,h+.39+.065*i,0,.05,.034,.49)
   }
   bar(0x675c51,0,h-.039,D*k,W*2+.03,.129,.117)
   bar(0x4a4641,0,h+.029,(D+.07)*k,W*2+.034,.084,.093)
   bar(0x80796b,k*(w-.06),h*.46,d+.078,.095,h*1.14,.089)
   for(let j=0;j<3;j++)bar(0x453c35,k*(w-.06),h*.23+j*.92,d+.078,.131,.037,.113)
  }
  if(this.distant)return
  bar(0x524f47,0,top,0,2*Q+.22,.118,.185)
  const cx=-w*.49*doorSide
  box('brick',[.69,.67,.67],cx,top-.36,-.84,.48,2.38,.54)
  bar(0x453c35,cx,top+.87,-.84,.61,.104,.68)
  if(r()<.7){
   bar(0x746e64,cx,top+1.14,-.38,.032,2.46,.032)
   for(let j=0;j<5;j++)bar(0x64635c,cx,top+1.78+j*.127,-.38,1.14-j*.127,.021,.022)
  }
  for(let side=0;side<4;side++){
   const {box,bar,rect}=this.frame(x,y,z,angle+side*PI/2)
   let f=side%2?w:d,L=side%2?d:w
   const bays=side%2?2:4
   for(let j=0;j<bays;j++){
    const a=2*L*(j+.5)/bays-L
    if(!side&&Math.abs(a-door)<.63)continue
    const width=1.19+r()*.19
    rect('trim',0x2a2923,a,1.81,f+.018,width+.19,1.71)
    const t=.69+r()*.47
    rect('pane',[t,t,t],a,1.81,f+.035,width,1.45,.244,.981,.25*Math.floor(r()*4)+.003)
    for(const k of [-1,1]){
     bar(trim,a+width*.5*k,1.82,f+.068,.103,1.62,.12)
     bar(trim,a,1.82+k*.754,f+.062,width+.19,.096,.14)
     bar(0xc3bba4,a+width*.425*k,1.82,f+.095,.037,1.39,.046)
    }
    bar(0xbab9af,a,1.82,f+.078,.046,1.4,.059)
    bar(0xbab9af,a,2.15,f+.08,width-.09,.048,.057)
    bar(0x979084,a,1.013,f+.12,width+.27,.077,.29)
    bar(trim,a,2.655,f+.085,width+.26,.093,.162)
   }
  }
  const {rect}=this.frame(x,y,z,angle)
  bar(0x312c29,door,1.46,d+.033,1.17,2.3,.14)
  box('board',[.51,.67,.73],door,1.46,d+.109,1.02,2.17,.09)
  rect('pane',0xb7aea1,door,2.05,d+.169,.75,.53,.244,.87,.002)
  bar(0xa6a090,door-.4,1.35,d+.21,.146,.039,.08)
  for(let j=0;j<3;j++)box('plaster',[.73,.69,.66],door,.27-j*.123,d+.51+j*.33,1.73,.24,j?.354:.81)
  for(let k of [-1,1])bar(trim,door+k*.94,1.31,d+1.13,.061,2.95,.072)
  face('galv',roofTint,[door-1.17,2.65,d+1.42],[door+1.17,2.65,d+1.42],[door+1.17,2.99,d],[door-1.17,2.99,d],1.2,.72)
  frontage(this,x,y,z,angle,w,d,h,doorSide,trim)
  const f=d+3.49,front=at([0,0,f])
  if(rd.near(front[0],front[2]).d<6.9)return
  const paint=pick(r,[0x49695d,0x486570,0x76604a,0x884639,0x545754])
  const metal=r()>.49
  this.fence(x,z,angle,f,door,r,paint,metal)
  if(r()<.64){
   const b=-doorSide*2.35
   for(const k of [-1,1])bar(0x373835,b+k*.78,.21,d+1.09,.076,.65,.38)
   for(let j=0;j<4;j++)bar(paint,b,.58+j*.112,d+.89,1.97,.087,.067)
   for(let j=0;j<4;j++)bar(paint,b,.496,d+.94+j*.1,1.97,.075,.098)
  }
  if(r()<.68){
   const a=-doorSide*(w+1.95)
   box('plaster',[.64,.63,.58],a,.89,.06,3.54,2.94,5.8)
   box('galv',[.47,.5,.5],a,2.43,.06,3.77,.16,6.11)
   bar(paint,a,1.042,3.02,3.22,2.33,.115)
   for(let j=-4;j<=4;j++)bar(0x414442,a+j*.36,1.14,3.091,.02,2.14,.031)
   for(const k of [-1,1])bar(0xb0a391,a+k*.082,1.21,3.15,.03,.19,.04)
   const m=at([a,0,0]);this.root.userData.solid.push([m[0],m[2],2.08])
  }else{
   const a=doorSide*(w+1.49)
   for(const k of [-1,1])bar(0x6a685b,a,1.1,k*2,.067,2.7,.067)
   bar(0x393631,a,2.15,0,.014,.014,4.14)
   for(let j=0;j<4;j++)bar(pick(r,[0xcac4bb,0x7d8174,0x766763,0x777e8a]),a,1.71,j*.88-1.32,.031,.89,.73)
  }
 }
 fence(x,z,angle,f,door,r,paint,metal){
  const {at}=this.frame(x,0,z,angle)
  const A=at([0,0,f]),terrain=(x,z)=>this.rd.height(x,z)
  const {bar,box}=this.frame(A[0],0,A[2],angle)
  const width=8.3,gate=1.38,h=.98+r()*.57
  const H=a=>{const [u,,v]=at([a,0,f]);return terrain(u,v)}
  for(const [left,right] of [[-width,door-gate],[door+gate,width]]){
   const bays=Math.ceil((right-left)/2.31),L=(right-left)/bays
   for(let k=0;k<bays;k++){
    const b=left+k*L,c=b+L/2,t=H(c)
    bar(0x514b43,b,H(b)+h*.47,0,.147,h+.47,.17)
    if(metal)box('galv',[.44,.55,.57],c,t+h*.45,0,L,h+.25,.055)
    else for(let j=0;j<12;j++){
     const a=b+(j+.5)*L/12
     bar(paint,a,H(a)+h*.45,0,L*.068,h+.19+r()*.084,.047)
    }
    bar(0x59544b,c,t+h*.74,.038,L,.068,.071)
    bar(0x454239,c,t+.217,.038,L,.06,.062)
   }
  }
  const y=H(door)
  for(const k of [-1,1]){
   box('brick',[.77,.81,.82],door+k*gate,y+.68,0,.256,1.97,.32)
   bar(0x453f3b,door+k*gate,y+1.71,0,.34,.1,.39)
   bar(paint,door+k*.64,y+.66,0,1.235,1.39,.072)
   for(let i=0;i<6;i++)bar(0x474740,door+k*(.1+i*.208),y+1.42,0,.028,.38,.034)
   bar(0x3f433f,door+k*.64,y+1.53,0,1.25,.04,.05)
  }
  bar(0x5d6772,door+gate,y+1.16,.22,.346,.407,.132)
  bar(0x23252b,door+gate,y+1.26,.3,.28,.038,.034)
 }
}
