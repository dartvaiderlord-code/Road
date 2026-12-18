import {dish} from './yards.js'
import * as T from './lib/three.module.min.js'
import {localFeatures} from './features.js'
import {random,clamp} from './roads.js'
const S=128
const shape=()=>({pos:[],uv:[],col:[],idx:[]})
function panel(g,a,b,c,d,shade,x=1,y=1,u=0,v=0){
 const j=g.pos.length/3
 g.pos.push(...a,...b,...c,...d)
 g.uv.push(u,v,u+x,v,u+x,v+y,u,v+y)
 g.idx.push(j,j+1,j+2,j,j+2,j+3)
 for(let i=0;i<4;i++){const k=i<2?.78:1;g.col.push(shade[0]*k,shade[1]*k,shade[2]*k)}
}
export function cityMaterials(manager){
 const tex=new T.TextureLoader(manager).load(url('panels.webp'))
 tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=8
 const panels=new T.MeshStandardMaterial({map:tex,vertexColors:true,side:T.DoubleSide,roughness:.79})
 panels.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   float pane=(1.-smoothstep(.056,.178,diffuseColor.g))*smoothstep(-.046,.003,diffuseColor.b-diffuseColor.r);
   roughnessFactor=mix(roughnessFactor,.24,pane);
  `)
 }
 const concrete=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.83})
 return {panels,concrete}
}
function extrude(f,rd,wall,flats,details,shade,village){
 let {cx,cz,a}=f
 const rng=random(f.seed,0,9),ring=[],heights=[]
 let area=0
 for(let i=0;i<a.length;i+=2){
  let j=(i+2)%a.length
  ring.push(new T.Vector2(a[i],a[i+1]))
  area+=a[i]*a[j+1]-a[j]*a[i+1]
  heights.push(rd.height(a[i],a[i+1]))
 }
 area=Math.abs(area)*.5
 if(area<4)return
 const style=f.prop>>6,level=f.prop%64
 const floors=level||(style===2||area<142?1:area<230?2:style===1||area>410?(rng()>.8?9:5):3)
 const hi=Math.max(...heights),base=hi+.29,lo=Math.min(...heights)-.33,top=base+floors*3.04
 const cottage=floors===1&&area<300,tint=.66+rng()*.30
 const paint=[tint,tint*(.85+rng()*.17),tint*(.78+rng()*.24)]
 const palette=[[.87,.91,.96],[1.04,.93,.83],[1.04,.85,.77],[.72,.87,.82],[.86,.8,.68],[.84,.93,1]]
 const family=palette[f.seed%palette.length]
 if(!cottage)for(let k=0;k<3;k++)paint[k]*=family[k]
 const row=style===2?3:Math.floor(rng()*3)
 const trim=[.116,.108,.096],tone=cottage?[.128,.074,.052]:[.075,.079,.084]
 const roof=top+(cottage?1.64:.12)
 for(let i=0;i<ring.length;i++){
  const p=ring[i],q=ring[(i+1)%ring.length],w=p.distanceTo(q)
  if(w<.04)continue
  let A=y=>[p.x,y,p.y],B=y=>[q.x,y,q.y]
  panel(details,A(lo),B(lo),B(base),A(base),trim)
  if(cottage)panel(wall,A(base),B(base),B(top),A(top),paint,Math.min(.996,Math.max(.22,Math.round(w/2.75)*.248)),.239,.002,.755-row*.25)
  else if(w<2.1||style===2)panel(details,A(base),B(base),B(top),A(top),[.25,.236,.195])
  else panel(flats,A(base),B(base),B(top),A(top),paint,Math.max(1,Math.round(w/2.98))/6,floors/4,0,0)
  panel(details,A(top),B(top),B(top+.165),A(top+.165),trim)
  if(cottage&&ring.length<=6)panel(details,A(top+.165),B(top+.165),[cx,roof,cz],[cx,roof,cz],tone)
  if(village.distant)continue
  if(cottage&&w>4.5&&i%2===0&&style!==2){
   const dx=(q.x-p.x)/w,dz=(q.y-p.y)/w
   const normal=(p.x-cx)*-dz+(p.y-cz)*dx>0?1:-1
   const a=Math.atan2(-dz*normal,dx*normal)
   const frame=village.frame((p.x+q.x)/2,base,(p.y+q.y)/2,a)
   const {bar,box}=frame
   if(i===0&&f.seed%7<3)dish(frame,.36*w,2.52,.017)
   bar(0x413b32,0,3.04,.052,w+.24,.112,.29)
   bar(0x88847b,w*.46,1.34,.071,.082,3.51,.082)
   if(i===0&&ring.length<=6){
    box('brick',[.73,.69,.66],0,4,.02-1.42,.51,1.82,.47)
    bar(0x3f3b35,0,4.92,-1.39,.63,.1,.61)
   }
  }
  if(!cottage&&w>9){
   const dx=(q.x-p.x)/w,dz=(q.y-p.y)/w
   const door=(x,y,n)=>[p.x+x*dx-dz*n,y,p.y+x*dz+dx*n]
   const face=door(w*.5,0,.2)
   const normal=(face[0]-cx)*-dz+(face[2]-cz)*dx>0?1:-1
   const variation=random(f.seed,i,768)
   if(floors>=3&&style!==2){
    // Projecting sills, patched balcony cladding, air conditioners, and
    // exposed drain pipes follow the bays of the mapped building.
    const count=Math.max(1,Math.round(w/2.98)),bay=w/count
    const frame=village.frame((p.x+q.x)*.5,base,(p.y+q.y)*.5,Math.atan2(-dz*normal,dx*normal))
    const {bar,rect}=frame
    if(i%2===0&&f.seed%3===0)dish(frame,.428*w,3.04*(floors-1)+1.146,.041)
    bar(0x656765,.476*w,1.51*floors,.114,.117,3.04*floors,.122)
    bar(0x585447,0,3.04*floors-.11,.023,w+.08,.133,.16)
    for(let k=0;k<count;k++){
     const x=((k+.5)*bay-w/2)*normal
     if(k%3===1){
      for(let f=1;f<floors;f++){
       const y=f*3.04
       if(variation()>.23){
        const hue=[[.28,.32,.32],[.27,.36,.38],[.43,.34,.25],[.38,.36,.31],[.73,.7,.66]][Math.floor(variation()*5)]
        rect('galv',hue,x,y+.55,.886,bay-.065,1.02,1.18,.58)
        bar(0x585653,x,y+1.068,.91,bay,.057,.086)
       }
       if(variation()>.42)for(const d of [-1,0,1])bar(0xb1a797,x+d*bay*.308,y+1.95,.889,.047,1.81,.061)
      }
     }else{
      for(let f=0;f<floors;f++){
       const y=f*3.04
       if(variation()>.69){
        const x1=x+bay*.29
        bar(0xb6b8ad,x1,y+.67,.199,.81,.51,.38)
        rect('trim',0x535553,x1-.09,y+.67,.399,.43,.371)
        for(let l=0;l<4;l++)rect('trim',0x99978c,x1-.09,y+.544+l*.079,.413,.427,.02)
       }
      }
     }
    }
   }
   // Balcony geometry follows the six bays in the procedural facade texture.
   if(style!==2&&floors>=3){
    const count=Math.max(1,Math.round(w/2.98)),bay=w/count
    const front=(d,y,n)=>door(d,y,n*normal)
    for(let k=1;k<count;k+=3){
     const x=bay*k,x2=x+bay,y=base+3.04,z=top+.04,depth=.86
     const corner=(a,b)=>front(a,b,depth)
     panel(flats,corner(x,y),corner(x2,y),corner(x2,z),corner(x,z),paint,1/6,(floors-1)/4,k/6,.25)
     for(const d of [x,x2])panel(details,front(d,y,0),corner(d,y),corner(d,z),front(d,z,0),[.135,.139,.129])
     for(const h of [y,z])panel(details,front(x,h,0),front(x2,h,0),corner(x2,h),corner(x,h),trim)
     for(let level=1;level<=floors;level++){
      const h=base+3.04*level
      panel(details,front(x,h-.084,.88),front(x2,h-.084,.88),front(x2,h+.055,.88),front(x,h+.055,.88),trim)
     }
    }
   }
   for(let d=4.5;d<w-2;d+=17.7){
    const sill=door(d,0,0),h=rd.height(sill[0],sill[2])+.22
    const rect=(d0,d1,y0,y1,n,color)=>panel(details,door(d0,y0,n*normal),door(d1,y0,n*normal),door(d1,y1,n*normal),door(d0,y1,n*normal),color)
    if(variation()>.28&&d+5.8<w){
     const x=door(d+3.75,0,normal*2.15),n=rd.near(x[0],x[2])
     if(n.d>(n.line?.w||0)+1.85){
      const {bar}=village.frame(x[0],rd.height(x[0],x[2]),x[2],Math.atan2(-dz*normal,dx*normal))
      const c=[0x49584d,0x844e38,0x55646b][f.seed%3]
      for(const b of [-1,1])bar(0x363735,b*.79,.28,-.04,.068,.79,.27)
      for(let m=0;m<3;m++){
       bar(c,0,.49,.11*m,2,.064,.091);bar(c,0,.63+m*.106,-.13,2,.084,.06)
      }
      bar(0x3d4744,1.4,.31,-.045,.33,.62,.34)
     }
    }
    rect(d-1.11,d+1.11,h-.23,h+2.55,.03,trim)
    rect(d-.92,d+.92,h-.12,h+2.24,.05,[.03,.047,.049])
    rect(d-.07,d+.03,h,h+2.24,.06,[.012,.013,.013])
    rect(d+.15,d+.2,h+.86,h+1.18,.08,[.41,.4,.36])
    rect(d-1.6,d+1.6,h+2.39,h+2.54,1.4,trim)
    panel(details,door(d-1.6,h+2.45,0),door(d+1.6,h+2.45,0),door(d+1.6,h+2.4,1.4*normal),door(d-1.6,h+2.4,1.4*normal),trim)
    panel(details,door(d-1.3,h,0),door(d+1.3,h,0),door(d+1.3,h,1.1*normal),door(d-1.3,h,1.1*normal),trim)
    rect(d-1.3,d+1.3,h-.44,h,1.1,trim)
   }
  }
  const fade=(x,z)=>[x,rd.height(x,z)+.051,z]
  const ax=p.x-cx,az=p.y-cz,bx=q.x-cx,bz=q.y-cz
  panel(shade,fade(p.x,p.y),fade(q.x,q.y),fade(q.x+bx*.25,q.y+bz*.25),fade(p.x+ax*.25,p.y+az*.25),[1,1,1],.21,.48,.4,.5)
 }
 if(!cottage||ring.length>6)for(const [a,b,c] of T.ShapeUtils.triangulateShape(ring,[])){
  const at=i=>[ring[i].x,top+.105,ring[i].y]
  panel(details,at(a),at(b),at(c),at(c),tone)
 }
}
// One local mask for the ground shader, vegetation and wheel contact.
// Red encodes paving, green planted land, blue water. Raster rows follow +Z.
export function cover(features,X,Z,span=128){
 const ratio=256/span
 const ctx=document.createElement('canvas').getContext('2d',{alpha:false,willReadFrequently:true})
 ctx.canvas.width=ctx.canvas.height=256
 ctx.setTransform(ratio,0,0,ratio,-X*ratio,-Z*ratio)
 ctx.lineJoin=ctx.lineCap='round'
 const palette=['','#ff0000','#0000ff','#00ff00','#009900','#003500','#d50000','#00ff00','#ab0000','#de0000','#0000ff','#980000']
 for(const k of [5,4,3,7,6,8,11,9,10,2,1]){
  ctx.fillStyle=ctx.strokeStyle=palette[k]
  for(const f of features)if(f.k===k||f.k===k+16){
   let a=f.a;ctx.beginPath()
   ctx.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)ctx.lineTo(a[i],a[i+1])
   if(k<=6){ctx.closePath();ctx.fillStyle=f.k>16?'#000':palette[k];ctx.fill()}
   else{ctx.lineWidth=k===9?4.15:k===10?f.prop?9:2:k===7?4.6:k===11?1.43:.34;ctx.stroke()}
  }
 }
 const img=ctx.getImageData(0,0,256,256).data
 const texture=new T.DataTexture(new Uint8Array(img.buffer),256,256)
 texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipMapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true
 return {texture,img,X,Z,ratio}
}
export function pixel(mask,x,z){
 const t=(clamp(Math.floor((x-mask.X)*mask.ratio),0,255)+clamp(Math.floor((z-mask.Z)*mask.ratio),0,255)*256)*4
 return mask.img[t]+(mask.img[t+1]<<8)+(mask.img[t+2]<<16)
}
function ground(base,mask,uniforms){
 const mat=base.clone()
 mat.name='Archive';mat.customProgramCacheKey=()=> 'city-cover-v1'
 mat.onBeforeCompile=s=>{
  base.onBeforeCompile(s)
  Object.assign(s.uniforms,uniforms,{cover:{value:mask.texture},corner:{value:new T.Vector2(mask.X,mask.Z)}})
  s.fragmentShader='uniform sampler2D cover,puddleMap; uniform float t,day,reflectWet; uniform vec2 corner; uniform mat4 puddleVP;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 land=texture2D(cover,(wp.xz-corner)/128.).rgb;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.087,.113,.048)*(.58+field*3.),min(1.,land.g*1.6));
   vec3 paved=vec3(.101,.096,.089)*(.53+soil*4.+field);
   diffuseColor.rgb=mix(diffuseColor.rgb,paved,smoothstep(.18,.84,land.r));
  `).replace('#include <opaque_fragment>',`
   if(land.b>.015){
    vec3 n=normalize(cameraPosition-wp);
    float angle=pow(1.-clamp(n.y,0.,1.),3.);
    vec2 ripple=texture2D(mud,wp.xz*vec2(.042,.267)+vec2(.023,-.026)*t).rg-vec2(.074,.05);
    ripple+=.6*texture2D(mud,wp.zx*vec2(.18,.039)+vec2(.036,-.007)*t).gr;
    vec3 reflection=mix(vec3(.58,.373,.241),vec3(.322,.391,.455),day);
    if(reflectWet>.5){
     vec4 proj=puddleVP*vec4(wp,1.);
     vec2 st=proj.xy/max(proj.w,.001)*.5+.5+ripple*.17;
     float f=smoothstep(.0,.08,min(min(st.x,st.y),min(1.-st.x,1.-st.y)));
     reflection=mix(reflection,texture2D(puddleMap,st,1.).rgb,.79*f);
    }
    vec3 water=mix(vec3(.027,.059,.063),reflection,.16+.49*angle+ripple.y*.54);
    outgoingLight=mix(outgoingLight,water,smoothstep(.14,.83,land.b));
   }
   #include <opaque_fragment>`)
 }
 return mat
}
export function cityTile(world,root,X,Z,terrain,wall,shade,add,geometry,village){
 const index=world.roads.features
 if(!index)return
 const rd=world.roads,list=localFeatures(index,rd,X,Z)
 if(!list.length)return
 const mask=cover(list,X,Z)
 root.userData.mask=mask
 terrain.material=ground(world.mat.terrain,mask,world.uniforms)
 root.userData.localTerrain=terrain.material
 const flats=shape(),hard=shape(),edges=root.userData.edges=[]
 for(const f of list){
  const a=f.a
  if(f.k===1&&f.owned)extrude(f,rd,wall,flats,hard,shade,village)
  if(village.distant||f.k!==1&&f.k!==8)continue
  for(let i=0;i<a.length-(f.k===8?2:0);i+=2){
   const j=(i+2)%a.length,x=a[i],z=a[i+1],u=a[j],v=a[j+1]
   if(Math.min(x,u)>X+S+3||Math.min(z,v)>Z+S+3||Math.max(x,u)<X-3||Math.max(z,v)<Z-3)continue
   if(f.k===1){edges.push([x,z,u,v]);continue}
   if(x<X||z<Z||x>=X+S||z>=Z+S)continue
   let y=rd.height(x,z),h=rd.height(u,v)
   const len=Math.hypot(x-u,z-v),count=Math.ceil(len/2.85)
   if(len>.31&&len<80){
    const {bar,rect}=village.frame(x,0,z,Math.atan2(z-v,u-x))
    for(let k=0;k<count;k++){
     const t=k/count,ground=y+(h-y)*t
     bar(0x676056,t*len,ground+.61,0,.157,2.1,.171)
     if((f.seed%4)===1)rect('galv',[.45,.49,.46],(t+.5/count)*len,ground+.69,.014,len/count-.072,1.39)
    }
   }
   panel(hard,[x,y-.25,z],[u,h-.25,v],[u,h+1.47,v],[x,y+1.47,z],[.19,.176,.142])
   panel(hard,[x,y+1.38,z],[u,h+1.38,v],[u,h+1.5,v],[x,y+1.5,z],[.098,.089,.073])
  }
 }
 for(const [a,key] of [[flats,'panels'],[hard,'concrete']])if(a.pos.length)add(geometry(a.pos,a.uv,a.idx,null,a.col),key,true)
}
export function releaseTile(g){
 g.children.forEach(o=>o.geometry?.dispose())
 g.userData.mask?.texture.dispose();g.userData.localTerrain?.dispose()
}
