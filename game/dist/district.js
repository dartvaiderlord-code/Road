import {featureAtlas} from './features.js'
import {clamp} from './roads.js'
const W=36.5,N=50.25,E=40.5,S=46.75,latScale=111320
const dx=lat=>latScale*Math.cos(lat*Math.PI/180)
const get=id=>document.getElementById(id)
let loaded=null,last={lon:37.80422,lat:48.00108,side:2500,width:3500,height:2000,span:4600,mode:'box',path:[]}
export function unpack(buffer,grid,towns){
 const raw=new DataView(buffer),lines=[]
 let p=0
 while(p<raw.byteLength){
  let k=raw.getUint8(p),n=raw.getUint16(p+1,true)
  let a=new Float64Array(n*2),x1=999,y1=999,x2=-999,y2=-999
  p+=3
  for(let i=0;i<n*2;i+=2){
   let x=a[i]=raw.getUint32(p,true)*.00001,y=a[i+1]=raw.getUint32(p+4,true)*.00001
   x1=Math.min(x,x1);x2=Math.max(x,x2);y1=Math.min(y,y1);y2=Math.max(y,y2)
   p+=8
  }
  lines.push({a,k,x1,x2,y1,y2})
 }
 return {lines,grid:new Uint8Array(grid),towns}
}
export async function atlas(){
 if(loaded)return loaded
 const data=await Promise.all(['roads.bin','dem.bin','towns.json','mainline.json','strip.json'].map(async name=>{
  const res=await fetch(url(name))
  if(!res.ok)throw Error('Атлас не загрузился. Повторите попытку.')
  return name.endsWith('.json')?res.json():res.arrayBuffer()
 }))
 return loaded=Object.assign(unpack(...data),{mainline:data[3],strip:data[4]})
}
function cut(x,y,u,v,R,H=R){
 let t0=0,t1=1
 const a=u-x,b=v-y
 for(let [s,t] of [[-a,x+R],[a,R-x],[-b,y+H],[b,H-y]]){
  if(Math.abs(s)<1e-10){if(t<0)return null;continue}
  if(s<0)t0=Math.max(t0,t/s);else t1=Math.min(t1,t/s)
  if(t1<=t0)return null
 }
 return [[x+t0*a,y+t0*b],[x+t1*a,y+t1*b]]
}
function scan(lines,lon,lat,span,aspect){
 let x=span/dx(lat)*aspect*.5,y=span/latScale*.5
 return lines.filter(l=>l.x1<=lon+x&&l.x2>=lon-x&&l.y1<=lat+y&&l.y2>=lat-y)
}
function inPolygon(x,y,ring){
 let inside=false
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [a,b]=ring[i],[c,d]=ring[j]
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside
 }
 return inside
}
function intervals(x,y,u,v,ring){
 const vx=u-x,vy=v-y,cuts=[0,1],pairs=[]
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [a,b]=ring[i],[c,d]=ring[j],wx=c-a,wy=d-b
  if(Math.max(x,u)<Math.min(a,c)||Math.min(x,u)>Math.max(a,c)||Math.max(y,v)<Math.min(b,d)||Math.min(y,v)>Math.max(b,d))continue
  const det=vx*wy-vy*wx
  if(Math.abs(det)<1e-8)continue
  const t=((a-x)*wy-(b-y)*wx)/det,h=((a-x)*vy-(b-y)*vx)/det
  if(t>0&&t<1&&h>=0&&h<=1)cuts.push(t)
 }
 cuts.sort((a,b)=>a-b)
 const at=t=>[x+t*vx,y+t*vy]
 for(let i=1;i<cuts.length;i++){
  const a=cuts[i-1],b=cuts[i]
  if(b-a>1e-7&&inPolygon(...at((a+b)*.5),ring))pairs.push([at(a),at(b)])
 }
 return pairs
}
export function ringBounds(path){
 let l=Infinity,b=Infinity,r=-Infinity,t=-Infinity
 for(const [x,y] of path){l=Math.min(l,x);r=Math.max(r,x);b=Math.min(b,y);t=Math.max(t,y)}
 const lat=(b+t)/2
 return {lon:(l+r)/2,lat,width:(r-l)*dx(lat),height:(t-b)*latScale}
}
export function choose(data,options){
 const highway=options.mode==='highway',path=highway?data.strip:options.mode==='draw'?options.path:null
 if(path&&path.length<3)return null
 let {lon,lat,side,width=side,height=side}=path?ringBounds(path):options
 if(!(width>4&&height>4))return null
 let sx=dx(lat),sy=latScale,R=width/2,H=height/2
 const ring=path?.map(([x,y])=>[(x-lon)*sx,(y-lat)*sy])
 let pieces=[],total=0
 const edgeId=(x,y)=>Math.round(x*1e5)+','+Math.round(y*1e5)
 const edge=(x,y,u,v)=>[edgeId(x,y),edgeId(u,v)].sort().join(';')
 const used=new Set()
 let trunk=0
 if(highway)for(let i=1;i<data.mainline.length;i++){
  const [x,y]=data.mainline[i-1],[u,v]=data.mainline[i]
  used.add(edge(x,y,u,v));trunk+=Math.hypot((u-x)*sx,(v-y)*sy)
 }
 for(let {a,k} of scan(data.lines,lon,lat,height,width/height)){
  let points=[],len=0,dist=Infinity,start=0
  function save(){
   if(len>6){pieces.push({points,k,len,dist,start});total+=len}
   points=[];len=0;dist=Infinity;start=0
  }
  for(let i=2;i<a.length;i+=2){
   if(highway&&used.has(edge(a[i-2],a[i-1],a[i],a[i+1]))){save();continue}
   const x0=(a[i-2]-lon)*sx,y0=(a[i-1]-lat)*sy,x1=(a[i]-lon)*sx,y1=(a[i+1]-lat)*sy
   let pair0=cut(x0,y0,x1,y1,R,H)
   if(!pair0){save();continue}
   const parts=ring?intervals(x0,y0,x1,y1,ring):[pair0]
   if(!parts.length){save();continue}
   for(let pair of parts){
   let [[x,y],[u,v]]=pair
   if(points.length&&Math.hypot(x-points.at(-1)[0],y-points.at(-1)[1])>.15)save()
   if(!points.length)points.push([x,y])
   if(Math.hypot(u-x,v-y)<.15)continue
   len+=Math.hypot(u-x,v-y)
   const ex=u-x,ey=v-y,f=clamp(-(ex*x+ey*y)/(ex*ex+ey*ey)),px=x+f*ex,py=y+f*ey,d=Math.hypot(px,py)
   if(d<dist){
    dist=d;start=points.length-1
    if(Math.hypot(ex,ey)*Math.min(f,1-f)>1){points.push([px,py]);start++}
    else if(f>.5)start++
   }
   points.push([u,v])
   }
  }
  save()
 }
 pieces.sort((a,b)=>(a.dist+29*a.k+(a.len<75?159:0))-(b.dist+29*b.k+(b.len<75?159:0)))
 const roads=[],surfaces=[]
 let length=trunk
 total+=trunk
 if(highway){roads.push(data.mainline);surfaces.push('asphalt')}
 const toGeo=([x,y])=>[+(lon+x/sx).toFixed(7),+(lat+y/sy).toFixed(7)]
 for(let {points,k,len,start} of pieces){
  if(length+len>488000)continue
  length+=len
  const road=points.map(toGeo),surface=['asphalt','asphalt','asphalt','dirt'][k]
  if(!roads.length&&start>0&&Math.hypot(points[start][0]-points[0][0],points[start][1]-points[0][1])>9&&Math.hypot(points[start][0]-points.at(-1)[0],points[start][1]-points.at(-1)[1])>9){
   let r1=road.slice(start),r2=road.slice(0,start+1).reverse()
   if(r2.length>r1.length)[r1,r2]=[r2,r1]
   roads.push(r1,r2);surfaces.push(surface,surface)
  }else{
   if(!roads.length&&Math.hypot(...points.at(-1))<Math.hypot(...points[0]))road.reverse()
   roads.push(road);surfaces.push(surface)
  }
 }
 if(!roads.length)return null
 let stride=Math.max(1,Math.ceil(Math.max(width,height)/75000)),step=stride/600,u=clamp(Math.round((lon-W)/step),0,Math.floor(2400/stride)),v=clamp(Math.round((N-lat)/step),0,Math.floor(2100/stride))
 let rx=Math.ceil((R+830)/sx/step),ry=Math.ceil((H+830)/sy/step)
 let x0=Math.max(0,u-rx),x1=Math.min(Math.floor(2400/stride),u+rx),y0=Math.max(0,v-ry),y1=Math.min(Math.floor(2100/stride),v+ry)
 let heights=[]
 for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++)heights.push(2*data.grid[stride*(j*2401+i)])
 const dem={west:W+x0*step,north:N-y0*step,step,w:x1-x0+1,h:y1-y0+1,heights}
 let best=Infinity,name=''
 for(let [x,y,t,rank] of data.towns){
  const d=Math.hypot((x-lon)*sx,(y-lat)*sy)+rank*480
  if(d<best){best=d;name=t}
 }
 const size=m=>(m/1000).toLocaleString('ru',{maximumFractionDigits:2})
 const title=highway?'Горловка — Донецк':('Район · '+name+' · '+size(width)+(Math.abs(height-width)<.1?'':' × '+size(height))+' км')
 return {name:title,area:{lon,lat,side:width===height?width:undefined,width,height,path,mode:options.mode||'box',trunk,length,capped:length<total-1,atlas:2014},roads,surfaces,dem,source:'© OpenStreetMap contributors, 2014 · Geofabrik · Mapzen / USGS SRTM',license:'ODbL 1.0 · https://www.openstreetmap.org/copyright'}
}
export function districtPicker(box,submit,toast){
 let life=true,data,current,ctx,raf,state={...last,path:last.path.slice()},features,edit=-1,previousKey='',points=new Map(),Wpx,Hpx,scale
 box.innerHTML=`<div class="search-wrap"><input type="search" autocomplete="off" id="town" aria-label="Поиск населённого пункта" placeholder="Найти город или посёлок"><div id="results" hidden></div></div>
 <div class="select-mode"><button data-mode="box">Рамка</button><button data-mode="draw">Контур</button><button data-mode="highway">Горловка — Донецк</button></div>
 <div id="mapframe"><canvas id="atlas"></canvas>
 <div id="zoom"><button aria-label="Приблизить">+</button><button aria-label="Отдалить">−</button></div><div id="mapscale"></div><div id="atlasload">Загрузка карты…</div>
 <a class="attrib" href="https://www.openstreetmap.org/copyright" target="_blank">© OpenStreetMap · 2014</a></div>
 <div class="map-bottom"><div>
 <div id="sizes"><label>Ширина <input id="widthKm" aria-label="Ширина в километрах" type="number" step=".1" min=".1" max="120" value="${state.width/1000}"></label>
 <span>×</span><label>Высота <input id="heightKm" aria-label="Высота в километрах" type="number" step=".1" min=".1" max="120" value="${state.height/1000}"></label> км</div>
 <div id="edits" hidden><button id="undo">Убрать точку</button><button id="clear">Очистить</button></div>
 <strong id="highwayTitle" hidden>Горловка — Донецк · 43,5 км</strong>
 <div id="stats">Переместите карту, чтобы выбрать дороги</div></div>
 <button id="generate" class="action" disabled>Собрать маршрут</button></div>`
 const canvas=get('atlas'),query=get('town'),result=get('results'),submitBtn=get('generate')
 ctx=canvas.getContext('2d',{alpha:false})
 function redraw(){
  if(!life||!data)return
  cancelAnimationFrame(raf);raf=requestAnimationFrame(draw)
 }
 function draw(){
  if(!life)return
  Wpx=canvas.clientWidth;Hpx=canvas.clientHeight
  const dpr=Math.min(devicePixelRatio,2)
  canvas.width=Wpx*dpr;canvas.height=Hpx*dpr;ctx.scale(dpr,dpr)
  let {lon,lat,side,span}=state
  scale=Math.min(Hpx,Wpx)/span
  const X=x=>Wpx*.5+(x-lon)*dx(lat)*scale,Y=y=>Hpx*.5-(y-lat)*latScale*scale
  const v=scan(data.lines,lon,lat,Hpx/scale,Wpx/Hpx)
  ctx.fillStyle='#192327';ctx.fillRect(0,0,Wpx,Hpx)
  let m=10**Math.floor(Math.log10(95/scale));if(m*scale<21)m*=5;else if(m*scale<42)m*=2
  get('mapscale').textContent=m>=1000?m/1000+' км':m+' м'
  get('mapscale').style.width=m*scale+'px'
  ctx.strokeStyle='#ffffff0a';ctx.lineWidth=1;ctx.beginPath()
  let grid=m*scale
  for(let x=X(W)%grid;x<Wpx;x+=grid){ctx.moveTo(x,0);ctx.lineTo(x,Hpx)}
  for(let y=Y(N)%grid;y<Hpx;y+=grid){ctx.moveTo(0,y);ctx.lineTo(Wpx,y)}
  ctx.stroke();ctx.lineJoin='round'
  if(features&&span<42000){
   const f=features.bounds(lon-Wpx/scale/2/dx(lat),lat-Hpx/scale/2/latScale,lon+Wpx/scale/2/dx(lat),lat+Hpx/scale/2/latScale)
   const colors=['','#938e80','#244f64','#314e3d','#365141','#263035','#544f47','#668657','#6a6b63','#596367','#326380','#464e50']
   for(const k of [5,4,3,7,2,10,6,9,11,8,1]){
    if(span>9500&&![2,3,4,10].includes(k)||span>4300&&[8,11].includes(k))continue
    ctx.beginPath();ctx.fillStyle=ctx.strokeStyle=colors[k]
    ctx.lineWidth=Math.max(.65,(k===9?3:k===10?7:1.6)*scale)
    for(const obj of f)if(obj.k===k||obj.k===k+16){
     let a=features.points(obj)
     ctx.moveTo(X(a[0]),Y(a[1]));for(let i=2;i<a.length;i+=2)ctx.lineTo(X(a[i]),Y(a[i+1]))
     if(k<=6)ctx.closePath()
    }
    if(k<=6)ctx.fill('evenodd');else ctx.stroke()
   }
  }
  for(let k=3;k>=0;k--){
   if(span>62000&&k>1||span>30000&&k>2)continue
   ctx.strokeStyle=['#a69b83','#889697','#657172','#687052'][k]
   ctx.lineWidth=Math.max(.6,[2.45,1.8,1.27,1][k]*clamp(scale*16,.48,1.6))
   ctx.beginPath()
   for(let l of v)if(l.k===k){
    let a=l.a;ctx.moveTo(X(a[0]),Y(a[1]))
    for(let i=2;i<a.length;i+=2)ctx.lineTo(X(a[i]),Y(a[i+1]))
   }
   ctx.stroke()
  }
  ctx.fillStyle='#080d11b0';ctx.beginPath();ctx.rect(0,0,Wpx,Hpx)
  ctx.rect(X(W),Y(N),X(E)-X(W),Y(S)-Y(N));ctx.fill('evenodd')
  ctx.strokeStyle='#c2cec577';ctx.strokeRect(X(W),Y(N),X(E)-X(W),Y(S)-Y(N))
  const highway=state.mode==='highway',drawn=state.mode==='draw'
  const key=highway?'highway':drawn?JSON.stringify(state.path):[lon,lat,state.width,state.height].join('/')
  if(key!==previousKey){
   current=choose(data,state);previousKey=key
   if(current&&features){
    const ar=current.area,ys=ar.height/2/latScale,xs=ar.width/2/dx(ar.lat)
    const list=features.bounds(ar.lon-xs,ar.lat-ys,ar.lon+xs,ar.lat+ys)
    let buildings=0,levels=0,lakes=0,woods=0,yards=0
    for(const f of list){
     if(ar.path&&!inPolygon((f.l+f.r)*.5,(f.t+f.b)*.5,ar.path))continue
     if(f.k===1){buildings++;if(f.prop%64)levels++}
     if(f.k===2||f.k===10)lakes++
     if(f.k===3||f.k===4||f.k===7)woods++
     if(f.k===9||f.k===8||f.k===6)yards++
    }
    ar.counts={buildings,levels,lakes,woods,yards}
   }
  }
  submitBtn.disabled=!current||!features
  let w=state.width*scale,h=state.height*scale
  const path=highway?data.strip:drawn?state.path:null
  const outline=()=>{
   if(!path)ctx.rect((Wpx-w)/2,(Hpx-h)/2,w,h)
   else if(path.length){
    ctx.moveTo(X(path[0][0]),Y(path[0][1]))
    for(let i=1;i<path.length;i++)ctx.lineTo(X(path[i][0]),Y(path[i][1]))
    if(path.length>2)ctx.closePath()
   }
  }
  if(!path||path.length>2){
   ctx.fillStyle='#060b1068';ctx.beginPath();ctx.rect(0,0,Wpx,Hpx);outline();ctx.fill('evenodd')
  }
  ctx.beginPath();outline();ctx.strokeStyle=highway?'#fcaa5888':'#ff7935';ctx.lineWidth=1.5;ctx.stroke()
  if(current){
   ctx.strokeStyle=highway?'#c7936b':'#ff873c';ctx.lineWidth=highway?1:1.9;ctx.beginPath()
   for(let r of current.roads){ctx.moveTo(X(r[0][0]),Y(r[0][1]));for(let [x,y] of r)ctx.lineTo(X(x),Y(y))}
   ctx.stroke()
   if(highway){
    ctx.lineWidth=3.1;ctx.beginPath();ctx.strokeStyle='#ff752b'
    for(const [x,y] of data.mainline)ctx.lineTo(X(x),Y(y))
    ctx.stroke()
    const [x,y]=data.mainline.at(-1)
    ctx.fillStyle='#fff5dc';ctx.fillRect(X(x)-4,Y(y)-4,8,8)
   }
  }
  if(drawn)for(const [x,y] of path){
   ctx.fillStyle='#ff7935';ctx.strokeStyle='#fff4df';ctx.lineWidth=1.8;ctx.beginPath()
   ctx.arc(X(x),Y(y),5.4,0,Math.PI*2);ctx.fill();ctx.stroke()
  }
  const texts=[]
  for(let [u,v,name,rank] of data.towns){
   let x=X(u),y=Y(v)
   if(x<12||x>Wpx-8||y<13||y>Hpx-8)continue
   ctx.font=(rank===0?'700 16':'500 13')+'px Inter, sans-serif'
   let w=ctx.measureText(name).width+14;if(x<w/2||x>Wpx-w/2||y<21||rank>0&&span>24000)continue
   if(texts.some(([a,b,d])=>Math.abs(x-a)<(d+w)/2&&Math.abs(y-b)<23))continue
   texts.push([x,y,w]);ctx.fillStyle='#f6ede1';ctx.textAlign='center'
   ctx.lineWidth=4;ctx.strokeStyle='#142023';ctx.strokeText(name,x,y-9);ctx.fillText(name,x,y-9)
  }
  if(current){
   let [lon,lat]=current.roads[0][0]
   ctx.beginPath();ctx.arc(X(lon),Y(lat),5.7,0,Math.PI*2);ctx.fillStyle='#ff6220';ctx.fill()
   ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke()
  }
  const suffix=current&&current.area.counts?(' · домов '+current.area.counts.buildings):''
  get('stats').textContent=drawn&&path.length<3?'Добавьте не менее трёх точек на карте':current?((highway?'С ответвлениями':current.name.split(' · ')[1])+' · '+(current.area.length/1000).toFixed(1).replace('.',',')+' км'+(current.area.capped?' · часть сети':'')+suffix):'Нет дорог. Измените выделение.'
  get('sizes').hidden=drawn||highway;get('edits').hidden=!drawn;get('highwayTitle').hidden=!highway
  for(const btn of box.querySelectorAll('[data-mode]'))btn.classList.toggle('picked',btn.dataset.mode===state.mode)
  canvas.classList.toggle('drawing',drawn)
 }
 function fit(){
  const v=state.mode==='highway'?ringBounds(data.strip):state
  if(v!==state){state.lon=v.lon;state.lat=v.lat}
  const w=canvas.clientWidth,h=canvas.clientHeight
  state.span=Math.max(v.width/w,v.height/h)*Math.min(w,h)*1.32
 }
 const constrain=()=>{
  state.span=clamp(state.span,180,360000)
  let dy=state.mode==='box'?state.height/2/latScale:0,shift=state.mode==='box'?state.width/2/dx(state.lat):0
  state.lon=clamp(state.lon,W+shift,E-shift);state.lat=clamp(state.lat,S+dy,N-dy)
  submitBtn.disabled=true;redraw()
 }
 for(let b of box.querySelectorAll('[data-mode]'))b.onclick=()=>{
  if(!data)return
  state.mode=b.dataset.mode
  if(state.mode!=='draw')fit()
  constrain()
 }
 get('undo').onclick=()=>{state.path.pop();constrain()}
 get('clear').onclick=()=>{state.path=[];constrain()}
 for(const dim of ['width','height']){
  let field=get(dim+'Km')
  const apply=()=>{state[dim]=Math.round(clamp(+field.value,.1,120)*1000);fit();constrain()}
  field.oninput=()=>{if(+field.value>=.1&&+field.value<=120)apply()}
  field.onchange=()=>{apply();field.value=state[dim]/1000}
 }
 get('zoom').firstChild.onclick=()=>{state.span/=1.65;constrain()}
 get('zoom').lastChild.onclick=()=>{state.span*=1.65;constrain()}
 canvas.onwheel=e=>{e.preventDefault();state.span*=Math.exp(clamp(e.deltaY,-200,200)*.003);constrain()}
 let down
 canvas.onpointerdown=e=>{
  if(!data||!scale)return
  result.hidden=true;query.blur();canvas.setPointerCapture(e.pointerId)
  edit=state.mode==='draw'&&!points.size?state.path.findIndex(([x,y])=>Math.hypot((x-state.lon)*dx(state.lat)*scale+Wpx/2-e.offsetX,(state.lat-y)*latScale*scale+Hpx/2-e.offsetY)<15):-1
  points.set(e.pointerId,[e.clientX,e.clientY]);down=points.size===1?[e.clientX,e.clientY]:null
 }
 function move(x,y){
  state.lon-=x/scale/dx(state.lat);state.lat+=y/scale/latScale;constrain()
 }
 canvas.onpointermove=e=>{
  let p=points.get(e.pointerId)
  if(!p||!data||!scale)return
  let q=[e.clientX,e.clientY]
  if(edit>=0){
   state.path[edit]=coordinate(e)
   constrain()
  }else if(points.size===1)move(q[0]-p[0],q[1]-p[1])
  else{
   let other=Array.from(points.values()).find(o=>o!==p)
   let d=a=>Math.max(1,Math.hypot(a[0]-other[0],a[1]-other[1]))
   state.span*=d(p)/d(q);constrain()
  }
  points.set(e.pointerId,q)
 }
 function coordinate(e){
  const rect=canvas.getBoundingClientRect()
  return [clamp(state.lon+(e.clientX-rect.x-Wpx/2)/scale/dx(state.lat),W,E),clamp(state.lat-(e.clientY-rect.y-Hpx/2)/scale/latScale,S,N)]
 }
 canvas.onpointerup=e=>{
  if(edit<0&&down&&scale&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<4){
   let rect=canvas.getBoundingClientRect()
   if(state.mode==='draw'){state.path.push(coordinate(e));constrain()}
   else move(Wpx*.5+rect.x-e.clientX,Hpx*.5+rect.y-e.clientY)
  }
  down=null;points.delete(e.pointerId)
 }
 canvas.onpointercancel=e=>{down=null;points.delete(e.pointerId)}
 query.oninput=query.onfocus=()=>{
  if(!data)return
  const names={'Бахмут':'Артёмовск','Покровск':'Красноармейск','Мирноград':'Димитров','Торецк':'Дзержинск','Соледар':'Соледар','Краматорськ':'Краматорск','Донецьк':'Донецк','Луганськ':'Луганск','Маріуполь':'Мариуполь','Лисичанськ':'Лисичанск','Слов’янськ':'Славянск'}
  let clean=t=>t.toLocaleLowerCase().replaceAll('ё','е'),word=clean(query.value.trim())
  if(word.length>=3&&!data.towns.some(t=>clean(t[2]).startsWith(word))){
   let alias=Object.keys(names).find(s=>clean(s).startsWith(word))
   if(alias)word=clean(names[alias])
  }
  result.replaceChildren()
  let places=data.towns.filter(t=>clean(t[2]).includes(word)).sort((a,b)=>clean(a[2]).indexOf(word)-clean(b[2]).indexOf(word)).slice(0,7)
  if(!places.length)result.textContent='Не найдено в атласе 2014 года'
  for(let [lon,lat,name,rank] of places){
   let b=document.createElement('button');b.textContent=name+' · '+(rank<2?'город':rank===2?'посёлок':'село')
   b.onclick=()=>{Object.assign(state,{lon,lat,mode:state.mode==='highway'?'box':state.mode});fit();query.value=name;result.hidden=true;query.blur();constrain()}
   result.appendChild(b)
  }
  result.hidden=false
 }
 query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();result.firstChild?.click?.()}}
 submitBtn.onclick=()=>{if(life&&current){last={...state};submit(current)}}
 // Some touch browsers suppress the synthetic click right after dragging a map.
 let press
 submitBtn.addEventListener('touchstart',ev=>{press=ev.touches[0]},{passive:true})
 submitBtn.addEventListener('touchend',ev=>{
  let t=ev.changedTouches[0]
  if(press&&t&&Math.hypot(t.clientX-press.clientX,t.clientY-press.clientY)<12){
   ev.preventDefault();submitBtn.click()
  }
  press=null
 },{passive:false})
 const ro=new ResizeObserver(redraw);ro.observe(canvas)
 Promise.all([atlas(),featureAtlas()]).then(([map,f])=>{if(!life)return;data=map;features=f;get('atlasload').hidden=true;if(query.value)query.oninput();redraw()}).catch(e=>{if(life){get('atlasload').textContent='Карта недоступна';toast(e.message)}})
 return ()=>{life=false;ro.disconnect();cancelAnimationFrame(raf)}
}
