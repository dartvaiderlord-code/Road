import * as T from './lib/three.module.min.js'
import {random} from './roads.js'
let yarn
// Periodic 2/2 twill, with separate variation along warp and weft. R is
// the fibre value, GB the derivative of its rounded cross-section.
function twill(){
 const size=512,n=64,r=random(56,138,84),raw=new Uint8Array(size*size*4)
 const warp=Array.from({length:n},()=>r()-.5),weft=Array.from({length:n},()=>r()-.5)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x/8,v=y/8,i=Math.floor(u),j=Math.floor(v)
  const up=((i-j+64)%4)<2,coord=up?u:v,t=coord-Math.floor(coord)-.5
  const ridge=Math.sqrt(Math.max(0,1.-t*t*3.94))
  const flake=r()-.5,a=warp[i],b=weft[j],cross=a+b
  const k=4*(y*size+x)
  raw[k]=Math.min(255,Math.max(0,79+76*ridge+32*cross+44*flake+(up?a:b)*19))
  raw[k+1]=127+(up?161*t:0)+19*flake
  raw[k+2]=127+(up?0:161*t)-19*flake
  raw[k+3]=255
 }
 const tex=new T.DataTexture(raw,size,size)
 tex.wrapS=tex.wrapT=T.RepeatWrapping
 tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.anisotropy=8
 tex.needsUpdate=true
 return tex
}
export function textile(material,tint){
 if(material.userData.woven)return
 const full=material.name==='Upholstery'
 material.userData.woven=true
 if(full){material.roughness=.924;material.metalness=0}
 material.customProgramCacheKey=()=>full?'twill-lining-v8':'twill-bolster-v8'
 material.onBeforeCompile=s=>{
  s.uniforms.clothMap={value:yarn??=twill()}
  s.uniforms.upholsteryTone=tint
  s.vertexShader='varying vec3 seatPos,seatN;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n seatPos=position;seatN=normal;')
  s.fragmentShader='varying vec3 seatPos,seatN; uniform sampler2D clothMap;uniform vec3 upholsteryTone;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float widthFromCentre=abs(abs(seatPos.x)-.36);
   float fabricMask=${full?'1.':'float(widthFromCentre<.287&&seatPos.z>-.206&&seatPos.z<1.17&&seatPos.y>.349&&seatPos.y<1.233)'};
   vec3 fabricN=normalize(seatN);
   vec3 w=pow(abs(fabricN),vec3(5.));
   w/=w.x+w.y+w.z;
   vec3 p=seatPos*8.34;
   vec3 fibre=w.x*texture2D(clothMap,p.zy).rgb+w.y*texture2D(clothMap,p.xz).rgb+w.z*texture2D(clothMap,p.xy).rgb;
   float slub=texture2D(clothMap,vec2(p.x+p.z,p.y-p.z*.65)*.326).r;
   float lint=.97+(fibre.r-.51)*.65+(slub-.5)*.24;
   vec3 tintCloth=upholsteryTone;
   // Door cards, roof lining and seat bolsters use their own dye strengths.
   if(abs(seatPos.x)>.66)tintCloth*=.78;
   if(seatPos.y>1.23)tintCloth*=1.24;
   ${full?'':'tintCloth*=.56;'}
   if(seatPos.y<1.036&&seatPos.z>-.21&&abs(seatPos.x)<.606){
    float seam=abs(widthFromCentre-.173);
    float thread=step(.45,fract((seatPos.y-seatPos.z)*195.));
    float pixelWidth=max(.00025,fwidth(seam));
    float resolve=1.-smoothstep(.001,.004,pixelWidth);
    lint*=1.-.33*(1.-smoothstep(.001,.0035+pixelWidth,seam));
    lint+=.26*thread*resolve*(1.-smoothstep(.00046,.0013,abs(seam-.004)));
   }
   vec3 clothBase=tintCloth*lint;
   #ifdef USE_COLOR
    clothBase*=vColor.rgb;
   #endif
   diffuseColor.rgb=mix(diffuseColor.rgb,clothBase,fabricMask);
  `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   vec2 slope=(fibre.gb-.5)*.211;
   vec3 weaveN=w.x*vec3(0.,slope.y,slope.x)+w.y*vec3(slope.x,0.,slope.y)+w.z*vec3(slope,0.);
   normal=normalize(normal+fabricMask*normalMatrixCloth*weaveN);
   roughnessFactor=mix(roughnessFactor,clamp(.922+(.5-fibre.r)*.157,.78,.997),fabricMask);
  `).replace('#include <opaque_fragment>',`
   float fuzz=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
   outgoingLight+=clothBase*fabricMask*(.061+.286*fuzz);
   #include <opaque_fragment>`)
  // Carry object-space directions into view space for the tiny weave relief.
  s.vertexShader='varying mat3 normalMatrixCloth;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n normalMatrixCloth=normalMatrix;')
  s.fragmentShader='varying mat3 normalMatrixCloth;\n'+s.fragmentShader
 }
}
export function shadeCloth(uniform,id){
 uniform.value.setHex(id==='grey'?0x777878:0x8e887e)
}
