import {Horizon} from './horizon.js'
import {Meadow} from './meadow.js'
import {Harvest} from './harvest.js'
import {planPlot,placePlot,fields,avenues} from './scenery.js'
import {Village,villageMaterials} from './village.js'
import {Grove} from './grove.js'
import {Verge} from './verge.js'
import {cityTile,cityMaterials,pixel,releaseTile} from './city.js'
import {signMaterial,signage,span} from './signs.js'
import * as T from './lib/three.module.min.js'
import {mergeGeometries} from './lib/BufferGeometryUtils.js'
import {random,clamp} from './roads.js'
const V=T.Vector3, sin=Math.sin,cos=Math.cos,PI=Math.PI,sz=128
function materials(uniforms,manager){
 const texture=(name,srgb=true)=>{
 let m=new T.TextureLoader(manager).load(url(name+'.jpg'))
 m.wrapS=m.wrapT=T.RepeatWrapping;m.anisotropy=4
 if(srgb)m.colorSpace=T.SRGBColorSpace
 return m
}
 const worldV='varying vec3 wp;\n',vertex='#include <begin_vertex>\nwp=position;'
 let grass=texture('withered_grass_Diffuse'),mud=texture('brown_mud_02_Diffuse'),stone=texture('gravel_road_Diffuse')
 let asphalt=texture('asphalt_02_Diffuse'),normal=texture('asphalt_02_nor_gl',false),rough=texture('asphalt_02_Rough',false)
 let road=new T.MeshStandardMaterial({map:asphalt,normalMap:normal,normalScale:new T.Vector2(.47,.47),side:T.DoubleSide,roughness:.5})
 const cracks=texture('aerial_asphalt_01_Diffuse'),litter=texture('dry_decay_leaves_Diffuse'),sparse=texture('sparse_grass_Diffuse'),tracks=texture('muddy_tracks_Diffuse'),clayN=texture('brown_mud_02_nor_gl',false),chipN=texture('gravel_road_nor_gl',false)
 road.userData.maps=[mud,stone,rough,cracks,litter,tracks,clayN,chipN,sparse]
 road.onBeforeCompile=s=>{
  Object.assign(s.uniforms,uniforms,{mud:{value:mud},stone:{value:stone},wear:{value:rough},cracks:{value:cracks},litter:{value:litter},clayN:{value:clayN},chipN:{value:chipN},tracks:{value:tracks}})
  s.vertexShader=worldV+'attribute vec3 lane; varying vec3 vLane;attribute float zebra; varying float stripes;\n'+s.vertexShader.replace('#include <begin_vertex>',vertex+' vLane=lane;stripes=zebra;')
  s.fragmentShader=worldV+`uniform sampler2D mud,stone,wear,cracks,litter,tracks,clayN,chipN; varying vec3 vLane;varying float stripes;
  uniform vec3 vehicle; uniform float yaw,stopping,reflectWet,day,t,rain,lamps,pavement;
  uniform sampler2D puddleMap;
  uniform mat4 puddleVP;
  uniform float surfaceDetail;
  // Continuous, world-locked hollows. No extra textures or noise buffers.
  float roadSeed(vec2 uv){
    vec3 a=fract(uv.xyx*vec3(.1031,.11369,.13787));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float roadNoise(vec2 uv){
    vec2 i=floor(uv), f=fract(uv);
    f=f*f*(3.-2.*f);
    return mix(mix(roadSeed(i),roadSeed(i+vec2(1.,0.)),f.x),
               mix(roadSeed(i+vec2(0.,1.)),roadSeed(i+vec2(1.)),f.x),f.y);
  }
  float laneInk(float delta,float halfWidth,float aa){
   return (1.-smoothstep(max(0.,halfWidth-aa),halfWidth+aa,abs(delta)))*min(1.,1.6*halfWidth/aa);
  }
  `+s.fragmentShader.replace('#include <map_fragment>',`
  vec2 q=wp.xz;
  float crossroad=vLane.z;
  float dist=abs(vLane.x),metres=vLane.y;
  float roadRange=distance(cameraPosition,wp);
  float aaX=max(.009,.63*fwidth(vLane.x)), aaY=max(.027,.56*fwidth(metres));
  vec2 foot=fwidth(q);
  float pixelSpan=max(foot.x,foot.y);
  float roadClose=1.-smoothstep(.013,.066,pixelSpan);
  float fresh=clamp(pavement,0.,1.);
  float dust=texture2D(wear,q*.65).r;
  // The mapped road follows the traffic tangent. World-space wear crosses
  // the UV seams between road segments and offsets the repeating scan.
  float hollows=roadNoise(mat2(.43,.17,-.17,.43)*q);
  float weathering=roadNoise(mat2(-.087,.052,.052,.087)*q+32.);
  float phase=(weathering-.5)*.24+(hollows-.5)*.049;
  float trackGap=abs(abs(dist-1.84+phase)-.776);
  float polished=1.-smoothstep(.095,.323+aaX,trackGap);
  polished*=1.-smoothstep(.24,.91,aaX);
  float tread=crossroad>.5?polished:1.-smoothstep(.096,.405,abs(dist-.87+phase));
  vec3 bits=texture2D(mud,q*.092).rgb;
  vec3 gr=texture2D(stone,q*.45).rgb;
  float d=texture2D(wear,q*.07).r;
  float n=texture2D(wear,q*.197).r;
  float noise=bits.r*2.7+gr.g*1.6+d*.36;
  float wet=1.-smoothstep(.93,1.08,sin(q.y*.013-q.x*.007)+.34*cos(q.x*.021+q.y*.017));
  wet=max(wet,smoothstep(.04,.18,fresh));
  // Water sits preferentially in ruts and low spots. Separate wet film,
  // flatter pools and the narrow dark ring as water recedes.
  float basin=.57*hollows+.23*weathering+.12*n+.08*d+.09*tread
              +.13*clamp(noise-.48,-.3,.3)+.112*(dust-.48)*roadClose;
  float threshold=.715-.174*fresh;
  float fringe=.038+min(.09,pixelSpan*.22);
  float stain=wet*smoothstep(threshold-.105,threshold,basin);
  float pool=wet*smoothstep(threshold-fringe,threshold+fringe,basin);
  float track=1.-polished;
  vec3 stoneColor=mix(gr,vec3(gr.r*.5),.72)*(.32+.45*d);
  vec3 albedo=texture2D(map,vMapUv).rgb;
  albedo*=vec3(.75,.775,.803)*(.64+d*.69)*(.81+.19*track)*(.72+.42*weathering);
  albedo*=1.+roadClose*clamp((dust-.48)*.39,-.17,.16);
  // The aerial scan adds cracks at metre scale over the aggregate scan.
  vec3 fractures=texture2D(cracks,vMapUv*vec2(.31,.287)+vec2(.472,.012)+vec2(weathering,hollows)*.047).rgb;
  float seal=smoothstep(.058,.136,fractures.g);
  float repairs=smoothstep(.34,.58,d)*smoothstep(.41,.78,n);
  albedo*=mix(.53,1.04,seal)*(.8+1.26*fractures.g);
  albedo*=.97-.23*repairs;
  // Paint is eroded at the edges and in traffic rub zones. Keep a
  // measurable footprint when the stripe becomes narrower than one pixel.
  float chipped=roadClose*((dust-.45)*.046+(gr.r-.17)*.055);
  float dashed=laneInk(mod(metres+3.,10.)-5.,1.99,aaY);
  dashed=mix(dashed,.398,smoothstep(.81,3.8,aaY));
  float strip=max(laneInk(vLane.x+chipped,.065,aaX)*dashed,laneInk(dist-3.42+chipped,.059,aaX));
  strip*=smoothstep(.25,.58,n+.14*d)*smoothstep(4.,11.,min(metres,abs(vLane.y-330.)));
  float walk=laneInk(mod(dist+.21,.86)-.43,.216,aaX);
  strip=max(strip,walk*laneInk(stripes,2.05,aaY)*laneInk(dist,3.51,aaX));
  float lost=smoothstep(.16,.405,dust+.158*gr.r);
  float paint=strip*lost*(.24+.76*seal)*(1.-.24*polished);
  albedo+=vec3(.382,.366,.321)*paint;
  float patchWear=smoothstep(.4,.55,d+bits.r*.4);
  albedo*=.74+.28*patchWear+.16*bits.r;
  albedo*=1.-wet*.172-stain*.132-pool*.228;
  if(crossroad<.5){
   float paths=1.-smoothstep(.16,.47,abs(dist-.87)+.09*(n-.5));
   albedo=mix(texture2D(mud,vMapUv).rgb*vec3(1.,.86,.68),stoneColor,step(-1.5,crossroad)*.63);
   vec3 tyreTracks=texture2D(tracks,vec2(vMapUv.x*.95,vMapUv.y*.74)).rgb;
   albedo=mix(albedo,tyreTracks,crossroad< -1.5?.54:.17);
   albedo*=.84+.54*d-.51*paths;
   albedo+=vec3(.033,.035,.01)*smoothstep(.72,.86,1.-dist+.16*n);
   paint=0.;
   wet=.29+.71*fresh;
   pool=wet*paths*smoothstep(.48,.71,basin+.072*fresh);
   albedo*=1.-fresh*.24-pool*.34;
  }
  float width=crossroad>.5?3.75:crossroad< -1.5?2.63:3.08;
  float shoulder=smoothstep(width-.184,width+.081,dist+.44*(noise-.45)+.31*(hollows-.5));
  // Loose gravel gathers on the crumbling lip and around depressed edges.
  float lip=smoothstep(width-.45,width-.082,dist+.25*(n-.5))*(1.-shoulder);
  albedo=mix(albedo,stoneColor,lip*smoothstep(.33,.56,dust+.23*gr.r)*.61);
  pool*=1.-shoulder;
  if(crossroad<.5){
   shoulder*=.22;
   float verge=smoothstep(width-.99,width+.31,dist+.63*(noise-.45));
   albedo=mix(albedo,bits*vec3(.85,.78,.51),verge);
   if(dist>width+.05+.32*noise)discard;
  }
  albedo=mix(albedo,stoneColor*(.5+.66*seal),shoulder);
  if(dist>width+.21+.78*noise)discard;
  vec3 leaves=texture2D(litter,q*.35).rgb;
  float deposit=smoothstep(width-1.6,width+.2,dist)*smoothstep(.32,.68,noise+.1*n);
  deposit*=smoothstep(.04,.155,leaves.r)*.88;
  albedo=mix(albedo,leaves*vec3(.88,.9,.72),deposit);
  pool*=1.-deposit;
  float clouds=.43*sin(q.x*.039+q.y*.063+.21*t)+.63*cos(q.x*.031-q.y*.034+.126*t);
  diffuseColor.rgb=albedo*(.86+.25*smoothstep(-.96,.81,clouds));
  `).replace('#include <roughnessmap_fragment>',`
  float dryGrain=clamp(.65+.21*d+.095*dust-.103*tread+.04*paint,.58,.94);
  float coat=clamp(.46+.22*(d-.49)-.119*tread-.069*stain-.056*fresh,.18,.61);
  float roughnessFactor=mix(dryGrain,coat,wet);
  roughnessFactor=mix(roughnessFactor,.83-.16*fresh,max(shoulder,deposit));
  roughnessFactor=mix(roughnessFactor,.074+.038*rain+.061*(1.-roadClose),pool);
  `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   vec2 slope=vec2(0.);
   if(crossroad<.5||shoulder>.03){
    // Use the same planar axes as the respective diffuse scans.
    vec3 granules=texture2D(chipN,q*.45).xyz*2.-1.;
    vec3 clay=texture2D(clayN,q*.092).xyz*2.-1.;
    vec3 coarseN=mix(clay,granules,step(-1.5,crossroad));
    vec3 gravelN=normalize(nonPerturbedNormal+mat3(viewMatrix)*vec3(coarseN.x,0.,coarseN.y)*.69);
    normal=normalize(mix(normal,gravelN,crossroad<.5?.92:shoulder));
   }
   if(surfaceDetail>.5){
    // Cross-grain normal detail at sub-centimetre spacing, filtered out
    // before it can glitter at grazing incidence. Reuse the aggregate map.
    vec2 grit=texture2D(normalMap,mat2(.8,-.6,.6,.8)*q*.97).xy*2.-1.;
    slope=mat2(.8,.6,-.6,.8)*grit*(.294-.128*tread)*roadClose;
    normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,slope.y));
   }
   normal=normalize(mix(normal,nonPerturbedNormal,min(.98,.19*wet+.16*tread+.77*pool)));
   vec2 rippleSlope=vec2(0.);
   if(rain>.025&&pool>.032&&roadRange<31.&&surfaceDetail>.5){
    // Offset two independent impact layers and transform their radial
    // slopes from world into view space, so camera rotations stay coherent.
    for(int k=0;k<2;k++){
     vec2 grid=q*(2.46+float(k)*.49)+float(k)*.51;
     float seed=roadSeed(floor(grid));
     float cycle=fract(seed*26.+t*mix(1.43,3.54,seed));
     vec2 center=fract(grid)-.5+.125*(fract(vec2(513.,332.)*seed)-.5);
     float radius=length(center);
     float d0=radius-.37*cycle;
     float ripple=sin(d0*81.)*exp(-abs(d0)*22.)*(1.-cycle);
     rippleSlope+=center/max(.02,radius)*ripple*(1.-smoothstep(.38,.435,radius));
    }
    rippleSlope*=.14*pool*rain*(1.-smoothstep(.009,.051,pixelSpan))*(1.-smoothstep(20.,31.,roadRange));
    normal=normalize(normal+mat3(viewMatrix)*vec3(rippleSlope.x,0.,rippleSlope.y));
   }`).replace('#include <opaque_fragment>',`
  vec2 dir=vec2(sin(yaw),-cos(yaw));vec2 rel=wp.xz-vehicle.xz;
  float behind=-dot(rel,dir);float side=dot(rel,vec2(-dir.y,dir.x));
  float tailGap=abs(side)-.62;
  float tail=exp(-tailGap*tailGap*16.-abs(behind-2.34)*1.45);
  float beam=clamp(1.-abs(side)/max(.2,2.-behind*.28),0.,1.)*smoothstep(1.,3.,-behind)*exp(min(0.,behind*.085));
  if(reflectWet>.5&&wet>.01&&roadRange<61.&&(crossroad>.5||pool>.02)){
   vec4 proj=puddleVP*vec4(wp,1.);
   vec2 st=proj.xy/max(.001,proj.w)*.5+.5;
   vec2 surfaceSlope=(normal.xy-nonPerturbedNormal.xy);
   vec2 ofs=surfaceSlope*mix(.061,.098,pool)+vec2(d-.49,n-.53)*mix(.018,.002,pool);
   st+=ofs;
   float fade=smoothstep(.002,.066,min(min(st.x,st.y),min(1.-st.x,1.-st.y)))*(1.-smoothstep(19.,61.,roadRange));
   float fres=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),5.);
   // Blur the wet film, leave collected water sharp. Explicit LOD avoids
   // large derivatives at the water's edge smearing the reflected trees.
   vec3 tint=textureLod(puddleMap,st,mix(2.62-.66*tread,.26+.36*rain,pool)).rgb;
   float intensity=wet*(1.-shoulder)*(1.-deposit)*fade;
   intensity*=mix(.051+.352*fres+.085*tread,.155+.762*fres,pool);
   if(crossroad<.5)intensity*=pool;
   outgoingLight=mix(outgoingLight,tint*mix(vec3(.79,.81,.853),vec3(.94,.965,.983),pool),intensity);
  }
  // Keep the chassis grounded even at grazing angles where the ordinary
  // planar shadow can intersect the camber or cut through a wet road.
  vec2 edgeToCar=abs(vec2(side,behind)) - vec2(.64,1.81);
  float occlusion=1.-smoothstep(-.06,.53,length(max(edgeToCar,vec2(0.))));
  float underTire=1.-smoothstep(.068,.231,length(abs(vec2(side,behind))-vec2(.705,1.26)));
  outgoingLight*=1.-.49*occlusion-.365*underTire;
  float reflectionTrail=exp(-tailGap*tailGap*23.-abs(behind-2.95)*1.6)*smoothstep(1.94,2.4,behind);
  float coloured=(tail*.78+reflectionTrail*.51)*(.67+.53*d+.32*noise);
  outgoingLight+=vec3(1.,.023,.004)*coloured*wet*(.31+.64*pool)*(.205*lamps+stopping)+vec3(.24,.182,.098)*beam*lamps*(.4+noise);
  #include <opaque_fragment>`)
 }
 let terrain=new T.MeshLambertMaterial({map:grass})
 terrain.onBeforeCompile=s=>{
  s.uniforms.soilNormal={value:clayN};s.uniforms.fieldWater=uniforms.pavement;s.uniforms.surfaceDetail=uniforms.surfaceDetail
  s.uniforms.fieldTime=uniforms.t;s.uniforms.mud={value:mud};s.uniforms.sparse={value:sparse};s.uniforms.litter={value:litter}
  s.vertexShader=worldV+s.vertexShader.replace('#include <begin_vertex>',vertex)
  s.fragmentShader=worldV+'uniform float fieldTime,fieldWater,surfaceDetail; uniform sampler2D mud,sparse,litter,soilNormal;\n'+s.fragmentShader.replace('#include <map_fragment>',`
  float soilMix=texture2D(mud,wp.xz*.011).r;
  vec3 field=texture2D(map,vMapUv).rgb;
  vec3 soil=texture2D(mud,wp.xz*.18).rgb;
  float row=.5+.5*sin(wp.x*.031+sin(wp.z*.018));
  float ridges=wp.x*12.+wp.z*5.+sin(wp.x*.11);
  float plough=.5+.5*cos(ridges)*(1.-smoothstep(.93,3.06,fwidth(ridges)));
  field*=mix(vec3(.68,.53,.291),vec3(.59,.62,.345),row)*(.85+3.1*soilMix);
  field*=mix(1.,.63+.42*plough,smoothstep(.57,.74,row)*smoothstep(.08,.14,soilMix));
  // Windrows, dark organic soil and pale dry patches, with smaller detail at the verge.
  float wetGround=smoothstep(.012,.065,texture2D(mud,wp.xz*.031).r);
  vec3 meadowColor=texture2D(sparse,wp.xz*.182).rgb;
  vec3 leaf=texture2D(litter,wp.xz*.29).rgb;
  field=mix(field,meadowColor*vec3(.8,1.04,.877),.33+.36*wetGround);
  field=mix(field,leaf*.73,smoothstep(.083,.175,texture2D(mud,wp.xz*.058).r)*.62);
  vec3 stubble=texture2D(map,vMapUv*3.1).rgb;
  // Unbroken strips of tilled loam, brass-coloured stubble and fallow growth.
  vec2 farm=mat2(.954,-.3,.3,.954)*wp.xz;
  farm.x+=1.17*sin(farm.y*.046)+.39*sin(farm.y*.083);
  float parcel=floor(farm.x/44.)+3.*floor(farm.y/174.);
  float variety=fract(sin(parcel*.725+8.37)*537.514);
  float edgeField=abs(fract(farm.x/44.)-.5)*88.;
  float furrow=sin(farm.x*9.34)*(1.-smoothstep(.88,3.8,fwidth(farm.x)*9.34));
  float wheelTrack=1.-smoothstep(.09,.27,abs(abs(mod(farm.x,11.)-5.5)-.86));
  wheelTrack*=1.-smoothstep(.08,.47,fwidth(farm.x));
  vec3 harvest=mix(vec3(.74,1.033,.692),vec3(1.21,.913,.55),smoothstep(.16,.88,variety));
  harvest*=.93+furrow*.13-wheelTrack*.28;
  field*=mix(vec3(.8,.87,.69),harvest,1.-smoothstep(41.,44.,edgeField));
  float clouds=.43*sin(wp.x*.039+wp.z*.063+.21*fieldTime)+.63*cos(wp.x*.031-wp.z*.034+.126*fieldTime);
  field*=.78+.38*smoothstep(-.96,.81,clouds);
  float loam=smoothstep(.089,.236,soilMix+.037*(1.-plough)+.045*wheelTrack);
  float soaked=fieldWater*(.21+.53*wetGround+.26*loam);
  vec2 groundFoot=fwidth(wp.xz);
  float nearDirt=1.-smoothstep(.026,.15,max(groundFoot.x,groundFoot.y));
  // A second, differently oriented near-field exposure interrupts tiled
  // stems and produces smaller clumps of stubble around bare soil.
  vec2 clumpUv=mat2(.78,-.6258,.6258,.78)*wp.xz*.51;
  if(surfaceDetail>.5){
   vec3 tufts=texture2D(sparse,clumpUv).rgb;
   field=mix(field,tufts*vec3(.83,.874,.611),nearDirt*.31*(1.-loam));
  }
  diffuseColor.rgb=mix(field,soil*vec3(1.06,.96,.89),loam)+.103*stubble*vec3(.82,.66,.421);
  diffuseColor.rgb*=1.-.33*soaked;
  `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   if(surfaceDetail>.5){
    vec2 slopeSoil=texture2D(soilNormal,wp.xz*.18).xy*2.-1.;
    vec2 tilt=slopeSoil*(.31+.47*loam)*nearDirt;
    tilt+=vec2(.954,.3)*furrow*.092*(1.-wheelTrack);
    normal=normalize(normal+mat3(viewMatrix)*vec3(tilt.x,0.,tilt.y));
   }
  `)
 }
 let trees=new T.MeshBasicMaterial({map:new T.TextureLoader(manager).load(url('trees.webp')),alphaTest:.32,side:T.DoubleSide,vertexColors:true})
 trees.map.colorSpace=T.SRGBColorSpace
 const shelterbelt=new T.MeshBasicMaterial({map:new T.TextureLoader(manager).load(url('shelter.webp')),vertexColors:true,side:T.DoubleSide,alphaTest:.49,alphaToCoverage:true})
 shelterbelt.map.colorSpace=T.SRGBColorSpace;shelterbelt.map.anisotropy=4
 const tex=new T.TextureLoader(manager).load(url('facades.webp'));tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
 const facades=new T.MeshStandardMaterial({map:tex,vertexColors:true,roughness:.82,side:T.DoubleSide})
 const c=document.createElement('canvas').getContext('2d');c.canvas.width=c.canvas.height=96
 const falloff=c.createRadialGradient(48,48,1,48,48,48)
 falloff.addColorStop(0,'rgba(12,9,4,.78)');falloff.addColorStop(.44,'rgba(13,11,8,.35)');falloff.addColorStop(1,'rgba(17,11,6,0)')
 c.fillStyle=falloff;c.fillRect(0,0,96,96)
 const shadows=new T.MeshBasicMaterial({map:new T.CanvasTexture(c.canvas),transparent:true,opacity:.83,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2})
 for(let m of [trees,shelterbelt])m.onBeforeCompile=s=>{
  s.uniforms.t=uniforms.t;s.uniforms.day=uniforms.day;s.uniforms.woods=uniforms.woods;s.uniforms.car=uniforms.vehicle
  s.fragmentShader='uniform float day;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n diffuseColor.rgb*=mix(vec3(1.13,.934,.79),vec3(.88,.96,1.05),day);')
  s.vertexShader='uniform float t,woods;uniform vec3 car;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   transformed.y-=30.*smoothstep(woods*.91,woods,distance(position.xz,car.xz));
   ${m===shelterbelt?'transformed.y-=24.*(1.-smoothstep(97.,156.,distance(position.xz,cameraPosition.xz)));':''}
   float gust=sin(position.x*.13+position.z*.07+t*1.72);
   transformed.x+=uv.y*(.083*gust+.052*sin(t*2.75+position.x*.45+position.z*.24)+.023*sin(t*4.6+position.z));
   transformed.z+=uv.y*.041*sin(t*2.31+position.x*.16);
  `)
 }
 const buildings=new T.MeshStandardMaterial({vertexColors:true,roughness:.84})
 const slab=texture('concrete_layers_02_Diffuse'),roof=texture('roof_tiles_14_Diffuse'),zinc=texture('corrugated_iron_02_Diffuse')
 road.userData.maps.push(slab,roof,zinc)
 buildings.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{slab:{value:slab},roof:{value:roof},zinc:{value:zinc}})
  s.vertexShader='varying vec3 wpos,wn;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n wpos=position;wn=normal;')
  s.fragmentShader='uniform sampler2D slab,roof,zinc; varying vec3 wpos,wn;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 face=abs(wn);
   vec2 surface=face.y>.55?wpos.xz:vec2(face.z>face.x?wpos.x:wpos.z,wpos.y);
   vec3 tile=texture2D(roof,surface*.34).rgb;
   vec3 concrete=texture2D(slab,surface*.236).rgb;
   vec3 iron=texture2D(zinc,surface*.3).rgb;
   float lum=dot(diffuseColor.rgb,vec3(.299,.587,.114));
   if(face.y>.55&&face.y<.989&&lum<.16){
    diffuseColor.rgb=mix(tile*vec3(.72,.67,.68),iron*.76,step(diffuseColor.r,diffuseColor.b))*.64+diffuseColor.rgb*.45;
   }else if(lum>.007&&lum<.48){
    diffuseColor.rgb*=clamp(.31+2.76*concrete,vec3(.37),vec3(1.48));
   }
  `)
 }
 const straw=new T.MeshLambertMaterial({map:grass,vertexColors:true,side:T.DoubleSide})
 straw.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',"\n #include <color_fragment>\n diffuseColor.rgb*=vec3(2.28,1.76,1.16)*(.94+.11*cos(vMapUv.y*303.));")
 }
 const apron=new T.MeshStandardMaterial({map:asphalt,normalMap:normal,normalScale:new T.Vector2(.29,.29),vertexColors:true,side:T.DoubleSide,roughness:.48})
 apron.onBeforeCompile=s=>{
  s.uniforms.moisture=uniforms.pavement
  s.vertexShader=s.vertexShader.replace('#include <uv_vertex>',`
   #include <uv_vertex>
   vMapUv=position.xz*.179;
   vNormalMapUv=vMapUv;
  `)
  s.fragmentShader='uniform float moisture;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   float water=moisture*smoothstep(.011,.09,diffuseColor.g);
   roughnessFactor=mix(.63,.24,water);
   diffuseColor.rgb*=1.-.33*water;
  `)
 }
 return {road,terrain,trees,shelterbelt,buildings,shadows,facades,straw,apron}
}
function geometry(pos,uv,idx,attr,color){
 let g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 if(idx)g.setIndex(idx)
 if(attr)g.setAttribute('lane',new T.Float32BufferAttribute(attr,3))
 if(color)g.setAttribute('color',new T.Float32BufferAttribute(color,3))
 g.computeVertexNormals()
 return g
}
const base=new T.BoxGeometry(1,1,1)
export function block(out,color,x,y,z,w,h,d,ry=0,rx=0,rz=0){
 let g=base.clone().scale(w,h,d)
 if(rx)g.rotateX(rx)
 if(rz)g.rotateZ(rz)
 if(ry)g.rotateY(ry)
 g.translate(x,y,z)
 let c=new T.Color(color),a=[]
 for(let i=0;i<24;i++)a.push(c.r,c.g,c.b)
 g.setAttribute('color',new T.Float32BufferAttribute(a,3));out.push(g)
}
function quad(buf,points,u0=0,v0=0,u1=1,v1=1,tint=[1,1,1]){
 const p=buf.pos.length/3
 for(const pt of points){buf.pos.push(...pt);buf.col.push(...tint)}
 buf.uv.push(u0,v0,u1,v0,u1,v1,u0,v1);buf.idx.push(p,p+1,p+2,p,p+2,p+3)
}
export class World{
 constructor(scene,roads,uniforms,shelter,stops,landmarks){
  this.landmarks=landmarks
  const manager=new T.LoadingManager()
  this.ready=new Promise((resolve,reject)=>{
   manager.onLoad=resolve
   manager.onError=()=>reject(Error('Не удалось загрузить текстуры'))
  })
  this.shelter=shelter
  this.stops=new Map()
  if(roads.features){
   const [lon,lat]=roads.route.roads[0][0],scale=Math.cos(lat*PI/180)*111320
   for(const [a,b] of stops){
    const x=(a-lon)*scale,z=(lat-b)*111320,n=roads.near(x,z)
    if(!n.p||n.d>12||n.lift>.12||n.line.kind!=='asphalt')continue
    const px=n.p.x+(n.b.x-n.p.x)*n.f,pz=n.p.z+(n.b.z-n.p.z)*n.f
    const side=(x-px)*n.p.rx+(z-pz)*n.p.rz<0?-1:1
    const u=n.p.rx*side,v=n.p.rz*side,d=Math.max(n.d,n.line.w+3.12)
    const X=px+u*d,Z=pz+v*d,key=Math.floor(X/sz)+','+Math.floor(Z/sz)
    if(!this.stops.has(key))this.stops.set(key,[])
    const list=this.stops.get(key)
    if(roads.near(X,Z).d>5.85&&!list.some(s=>Math.hypot(s.x-X,s.z-Z)<8))list.push({x:X,z:Z,u,v})
   }
  }
  uniforms.woods={value:600}
  uniforms.surfaceDetail={value:1}
  this.verge=new Verge(scene,this,uniforms)
  this.scene=scene;this.roads=roads;this.mat={...materials(uniforms,manager),...cityMaterials(manager),...villageMaterials(manager),signs:signMaterial()};this.tiles=new Map();this.uniforms=uniforms
  this.horizon=new Horizon(this);this.meadow=new Meadow(this);this.grove=new Grove(this,manager);this.harvest=new Harvest(this)
  roads.paving=(x,z)=>{if(roads.yard(x,z))return true;let mask=this.tile(x,z)?.userData.mask;return mask&&(pixel(mask,x,z)&255)>200}
  this.peaks=new T.Group();scene.add(this.peaks)
  for(let i=0;i<(roads.features?9:15);i++){
   let r=random(roads.seed,i,822),a=i*2.4,h=37+r()*61,d=680+r()*470
   let geom=new T.CylinderGeometry(5+r()*24,101+r()*130,h+48,109,24)
   let p=geom.attributes.position,cols=[]
   for(let j=0;j<p.count;j++){
    let x=p.getX(j),z=p.getZ(j),m=1+.054*sin(Math.atan2(x,z)*11)+.048*sin(z*.064+x*.089)+.114*sin(z*.043)
    const theta=Math.atan2(x,z)
    const channel=.064*sin(theta*33)+.037*cos(theta*58)+.018*cos(theta*83)
    const u=p.getY(j)/(h+48)+.5
    const terrace=Math.max(0,cos(u*29))**1.5
    const radius=m+channel*(1.-u*.73)-.041*terrace
    p.setXYZ(j,x*radius+14*u,p.getY(j)+sin(x*.07)*3+sin(z*.04)*2+1.5*terrace+sin(theta*8)*1.54,z*radius)

    let t=.044+.055*r()+.024*sin(Math.atan2(x,z)*24.);cols.push(t,t*.86,t*.72)
   }
   geom.setAttribute('color',new T.Float32BufferAttribute(cols,3));geom.computeVertexNormals()
   let peakmat=new T.MeshLambertMaterial({vertexColors:true})
   peakmat.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,.47+.25*smoothstep(480.,1250.,vFogDepth)+.16*(1.-smoothstep(.0,90.,mistHeight)));')}
   let peak=new T.Mesh(geom,peakmat)
   if(roads.features)peak.scale.y=.74
   peak.position.set(sin(a)*d,h*.5*peak.scale.y-24,-cos(a)*d);this.peaks.add(peak)
  }
 }
 configure(settings){
  this.ultra=settings.ultra
  // Reuse the same material programs when quality changes. Only the long
  // oblique gradients on asphalt and lane-scale aggregate need 8x sampling.
  this.uniforms.surfaceDetail.value=settings.high?(settings.ultra?2:1):0
  const aniso=settings.high?(settings.ultra?8:4):2
  for(const tex of [this.mat.road.map,this.mat.road.normalMap,this.mat.terrain.map]){
   if(tex.anisotropy!==aniso){tex.anisotropy=aniso;tex.needsUpdate=true}
  }
  this.distance=clamp(+settings.drawDistance||600,250,4000)
  this.core=Math.min(this.distance,1000)
  this.density=1.84/this.distance
  this.scene.fog.density=this.density
  this.treeDistance=Math.min(this.distance,clamp(+settings.treeDistance||600,100,4000))
  this.treeDetail=Math.min(this.treeDistance,clamp(+settings.treeDetail||90,20,1000))
  this.grassDistance=Math.min(this.distance,clamp(+settings.grassDistance||50,10,600))
  this.uniforms.woods.value=this.treeDistance
  // Small trim, porch furniture and individual balcony rails are only
  // needed in the inner ring. Keep the same road, roof and terrain seams.
  this.detailRadius=Math.min(this.distance,settings.ultra?385:settings.high?306:218)
 }
 build(i,j,distant=false){
  const root=new T.Group(),X=i*sz,Z=j*sz,r=random(i,j,this.roads.seed),rd=this.roads
  const site=planPlot(rd,i,j)
  if(site)rd.plots.set(i+','+j,site)
  root.userData.solid=[];root.userData.distant=distant;root.userData.cx=X+64;root.userData.cz=Z+64
  const add=(g,m,shadow=false)=>{
   let o=new T.Mesh(g,this.mat[m]);o.receiveShadow=true;o.castShadow=shadow;root.add(o);return o
  }
  const stops=[...(this.stops.get(i+','+j)||[])]
  root.userData.stops=stops
  let pos=[],uv=[],idx=[],q=32
  for(let v=0;v<=q;v++)for(let u=0;u<=q;u++){
   let x=X+u*sz/q,z=Z+v*sz/q,p=pos.length/3
   pos.push(x,rd.height(x,z)-.014,z);uv.push(x/8,z/8)
   if(u<q&&v<q)idx.push(p,p+q+1,p+1,p+1,p+q+1,p+q+2)
  }
  const terrain=add(geometry(pos,uv,idx),'terrain')
  pos=[];uv=[];idx=[];let lanes=[],zebra=[],objects=[],lines=new Map(),signs=[...(rd.furniture?.get(i+","+j)||[])]
  for(let a=0;a<4;a++)for(let b=0;b<4;b++)for(let e of rd.bins.get((i*4+a)+','+(j*4+b))||[]){
   if(e.p.x<X||e.p.z<Z||e.p.x>=X+128||e.p.z>=Z+128)continue
   if(!lines.has(e.line))lines.set(e.line,new Set())
   lines.get(e.line).add(e.j)
  }
  for(let [l,indices] of lines){
   let paved=l.kind==='asphalt',w=l.w+1
   for(let k of indices){
    let p=l.pts[k],next=l.pts[k+1]
    if(p.x<X||p.z<Z||p.x>=X+sz||p.z>=Z+sz)continue
    let across=[-w,-l.w,-l.w*.47,0,l.w*.47,l.w,w],n=across.length
    for(let b of [p,next])for(let u of across){
     const x=b.x+b.rx*u,z=b.z+b.rz*u,index=pos.length/3
     let h=rd.height(x,z)+(b.lift||0)+.051+(paved?.023:l.kind==='gravel'?.01:0)
     pos.push(x,h,z);uv.push(u/4,b.t/4);zebra.push(b.cross??80);lanes.push(u,b.t,paved?1:l.kind==='gravel'?-1:-2)
     if(b===p&&u!==w)idx.push(index,index+1,index+n,index+n,index+1,index+n+1)
    }
    if(p.lift>.03||next.lift>.03){span(objects,block,p,next,rd,l.w,k);continue}
    if(!rd.route&&paved&&((l.key==='0:1:0'&&k===119)||(k===64&&l.key!=='0:1:0'&&random(Math.round(p.x),Math.round(p.z),rd.seed+71)()>.83))){
     stops.push({x:p.x+p.rx*6.92,z:p.z+p.rz*6.92,u:p.rx,v:p.rz})
    }
    if(!rd.route&&k===124){
     const n=paved?'bend':'yield'
     signs.push({x:p.x+p.rx*(l.w+1.43),z:p.z+p.rz*(l.w+1.43),y:rd.height(p.x,p.z),type:n,rx:p.rx,rz:p.rz})
    }
    if(!paved)continue
    if(k%15===0&&l.len>71&&(!rd.features||lines.size<5)){
     // Leave the approaches free of decorative utility wires across ramps.
     if(rd.bridgeLines&&l.pts.slice(k, k+16).some(q=>{
      const bin=rd.bins.get(Math.floor(q.x/32)+','+Math.floor(q.z/32))||[]
      return bin.some(e=>e.p.lift>.29&&Math.hypot(e.p.x-q.x,e.p.z-q.z)<15)
     }))continue
     let px=p.x-p.rx*6.7,pz=p.z-p.rz*6.7,h=rd.height(px,pz)
     if(rd.near(px,pz).d<=5.2)continue
     {
      block(objects,0x676056,px,h+3,pz,.19,7.8,.21)
      block(objects,0x463c32,px,h+6.53,pz,2.05,.12,.13,-Math.atan2(p.rz,p.rx))
      if(!distant){
       const angle=-Math.atan2(p.rz,p.rx)
       for(let s of [-1,1]){
        const a=px+p.rx*.83*s,b=pz+p.rz*.83*s
        block(objects,0x443b31,a,h+6.698,b,.054,.247,.054,angle)
        for(let q=0;q<3;q++)block(objects,0xb4b0a1,a,h+6.622+q*.044,b,.123,.027,.119,angle)
       }
       if(k%30===0){
        // Tapered swan-neck fixture, mounted below the cross-arm.
        for(const y of [5.1,5.37])block(objects,0x494741,px,h+y,pz,.235,.047,.245,angle)
        let prev=0
        for(let q=1;q<=6;q++){
         const a=(q-.5)*.31,dy=.716*(1-(1-q/6)**2)
         block(objects,0x6e726e,px+p.rx*a,h+5.253+(dy+prev)*.5,pz+p.rz*a,Math.hypot(.31,dy-prev)+.013,.061,.064,angle,0,Math.atan2(dy-prev,.31))
         prev=dy
        }
        block(objects,0x56574f,px+p.rx*1.926,h+5.919,pz+p.rz*1.926,.716,.134,.285,angle)
        block(objects,0xd1cbbb,px+p.rx*1.956,h+5.83,pz+p.rz*1.956,.582,.08,.23,angle)
       }
      }
      root.userData.solid.push([px,pz,.18])
     }
     let e=l.pts[k+15]
     if(e)for(let s of [-1,1]){
      let ax=p.x-p.rx*(6.7+s*.83),az=p.z-p.rz*(6.7+s*.83),bx=e.x-e.rx*(6.7+s*.83),bz=e.z-e.rz*(6.7+s*.83)
      let dh=rd.height(bx,bz)-h
      for(let f=0;f<4;f++){
       let t=(f+.5)/4,dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz)/4
       block(objects,0x191714,ax+dx*t,h+6.65+dh*t-.41*sin(t*PI),az+dz*t,.036,.036,len+.05,Math.atan2(dx,dz),-(dh-1.28*cos(t*PI))/4/len)
      }
     }
    }
    if(!distant&&!rd.route?.area&&k%10===4)for(let s of [-1,1]){
     let x=p.x+p.rx*4.75*s,z=p.z+p.rz*4.75*s,y=rd.height(x,z)
     if(rd.near(x,z).d>4.4&&!rd.yard(x,z)){
      block(objects,0xe2ddca,x,y+.34,z,.15,.86,.12);block(objects,0x322d29,x,y+.62,z,.16,.17,.13)
      block(objects,0xe77136,x,y+.62,z,.071,.074,.14)
     }
    }
   }
  }
  if(pos.length){
   const g=geometry(pos,uv,idx,lanes);g.setAttribute('zebra',new T.Float32BufferAttribute(zebra,1));add(g,'road')
  }
  if(!distant)signage(signs,objects,block,add,geometry)
  let settlement=r()>.745||i===0&&j===-2||rd.route?.area&&lines.size>3
  const wall={pos:[],uv:[],col:[],idx:[]},shade={pos:[],uv:[],col:[],idx:[]}
  const groundShade=(x,z,w,d)=>{
   const pt=(u,v)=>[u,rd.height(u,v)+.071,v]
   quad(shade,[pt(x-w,z+d),pt(x+w,z+d),pt(x+w,z-d),pt(x-w,z-d)])
  }
  const village=new Village(root,rd)
  cityTile(this,root,X,Z,terrain,wall,shade,add,geometry,village)
  placePlot(this,village,site,groundShade)
  for(const stop of stops){
   const {x,z,u,v}=stop
   const c=root.userData.mask?pixel(root.userData.mask,x,z):0
   if((c&255)>230||c>65535)continue
   const angle=Math.atan2(-u,-v)
   let h=rd.height(x,z)
   for(let a of [-1,1])for(let b of [-1,1])h=Math.max(h,rd.height(x+a*u-v*2.7*b,z+a*v+u*2.7*b))
   const mesh=this.shelter.clone();mesh.position.set(x,h+.027,z);mesh.rotation.y=angle
   root.add(mesh);stop.ready=true
   block(objects,0x585852,x,h-.312,z,5.63,.67,2.54,angle)
   const step=rd.height(x-u*1.6,z-v*1.6)
   block(objects,0x76736b,x-u*1.65,(h+step)*.5-.14,z-v*1.65,5.72,.27,1.08,angle)
   groundShade(x,z,3.8,3.8)
   village.stopDetails(x,h+.027,z,angle)
   for(const k of [-2.27,-1.19,0,1.19,2.27])root.userData.solid.push([x-v*k+u*.44,z+u*k+v*.44,.65])
  }
  if(!rd.route&&rd.seed===71&&j===-1){
   for(const [x,z,turn] of (i===-1?[[-18,-23,1.53],[-19.8,-49,1.48],[-21,-75,1.47]]:i===0?[[17.8,-53,-1.62],[18.9,-79,-1.63]]:[])){
    if(rd.near(x,z).d>12){
     village.cottage(x,z,turn,rd.seed)
     groundShade(x,z,10,9)
    }
   }
  }
  if(!rd.route)for(let {x,z,u,v,ready} of stops){
   if(!ready)continue
   const starter=rd.seed===71&&Math.abs(z+17.8)<.2&&i===0
   const chance=random(Math.round(x*41),Math.round(z*17),rd.seed)
   if(!starter&&chance()<.49)continue
   const a=x+u*3.58+v*15.3,b=z+v*3.58-u*15.3
   if(a<X+6||b<Z+6||a>X+122||b>Z+122||rd.near(a,b).d<9.5)continue
   if(root.userData.lots.some(t=>Math.hypot(a-t.x,b-t.z)<(t.clear||10)+7))continue
   if(stops.some(o=>Math.hypot(o.x-a,o.z-b)<10))continue
   village.stall(a,b,Math.atan2(-u,-v),starter?0:+(chance()>.5))
   groundShade(a,b,4.71,4.71)
  }
  if(!rd.features&&settlement){
   for(let a=0;a<4;a++)for(let b=0;b<3;b++){
    let x=X+16+a*28+r()*6,z=Z+18+b*35+r()*3
    if(rd.near(x,z).d<14||r()<.28||root.userData.lots.some(t=>Math.hypot(t.x-x,t.z-z)<(t.clear||10)+13))continue
    const p=rd.near(x,z).p
    let bearing=p?Math.atan2(p.rx,p.rz):.13
    if(p&&(x-p.x)*p.rx+(z-p.z)*p.rz>0)bearing+=PI
    village.cottage(x,z,bearing,rd.seed)
    groundShade(x,z,9,7)
   }
  }
  fields(village,X,Z,groundShade,this)
  village.draw(add,geometry)
  if(wall.pos.length)add(geometry(wall.pos,wall.uv,wall.idx,null,wall.col),"facades",true)
  if(objects.length)add(mergeGeometries(objects),'buildings',true)
  pos=[];uv=[];idx=[];let cols=[]
  const grove=root.userData.grove=[]
  const tree=(x,z,type,h)=>{
   if(rd.near(x,z).d<5.68||stops.some(o=>Math.hypot(o.x-x,o.z-z)<4))return
   let y=rd.height(x,z)-.21,tint=.38+r()*.47
   if(root.userData.lots?.some(a=>Math.abs(a.x-x)<(a.clear||6)&&Math.abs(a.z-z)<(a.clear||6)))return
   grove.push({x,y,z,type,h,roll:random(Math.round(x*13),Math.round(z*7),rd.seed)(),first:pos.length/3})
   if(!distant&&h>6)groundShade(x,z,h*.39,h*.293)
   let [u1,u2,top]=[[.008,.153,1],[.157,.486,.815],[.495,.825,.81],[.837,.996,.82]][type]
   let w=h*(u2-u1)/top
   for(let b=0;b<2;b++){
    let a=b*1.571+.31+sin(x+z),dx=cos(a)*w,dz=sin(a)*w,p=pos.length/3
    pos.push(x-dx,y,z-dz,x+dx,y,z+dz,x+dx,y+h,z+dz,x-dx,y+h,z-dz)
    uv.push(u1,0,u2,0,u2,top,u1,top);idx.push(p,p+1,p+2,p,p+2,p+3)
    for(let k of [.48,.48,1.12,1.12])cols.push(tint*k,tint*k,tint*k)
   }
  }
  const mask=root.userData.mask
  if(mask){
   for(let j=0;j<390;j++){
    const x=X+r()*128,z=Z+r()*128,c=pixel(mask,x,z),green=(c>>8)&255
    if((c&255)||c>65535||green<25)continue
    if(green>220||green>85&&j<116||green>25&&j<27)tree(x,z,Math.floor(r()*4),green>230?7+r()*11:4+r()*8)
   }
  }
  const plants=rd.seed===71&&Math.abs(i)<=1&&Math.abs(j)<=2?r:random(i,j,rd.seed+792)
  const count=rd.features?0:settlement?24:plants()>.76?42:12
  for(let n=0;n<count;n++){
   let x=X+plants()*128,z=Z+plants()*128
   if(count===42)x=X+40+plants()*12
   tree(x,z,Math.floor(plants()*4),5+plants()*11)
  }
  if(!rd.features&&i===-1&&j===-1)for(let k=0;k<8;k++)tree(-10-r()*4,-13-k*8,0,11+r()*7)
  avenues(rd,i,j,tree)
  const brush=random(i,j,rd.seed+337)
  for(let m=0;m<(mask?35:18);m++){
   const X1=X+brush()*128,Z1=Z+brush()*128
   const c=mask?pixel(mask,X1,Z1):0
   if(rd.features&&(!mask||c>65535||(c&255)>20||((c>>8)&255)<32))continue
   const n=rd.near(X1,Z1)
   if(n.d<6.36||n.d>31||stops.some(o=>Math.hypot(o.x-X1,o.z-Z1)<5))continue
   if(root.userData.lots?.some(a=>Math.abs(a.x-X1)<(a.clear||6.4)&&Math.abs(a.z-Z1)<(a.clear||6.4)))continue
   for(let j=0;j<3;j++){
    const x=X1+brush()*1.95-.9,z=Z1+brush()*1.95-.9
    grove.push({type:4,x,z,y:rd.height(x,z)-.06,roll:brush(),h:.66+brush()*1.66})
   }
  }
  if(grove.length)root.userData.farTrees=add(geometry(pos,uv,idx,null,cols),'trees',true)
  // Two photographic cutouts bend over the grade in short sections. Never
  // span a road or place a shelterbelt across an archival water boundary.
  pos=[];uv=[];idx=[];cols=[]
  for(let m=0;m<(mask?17:6);m++){
   const x=X+r()*128,z=Z+r()*128
   const planted=mask&&(pixel(mask,x,z)>>8&255)>86
   if(rd.features&&!planted)continue
   const high=m<2||planted&&m%3===0,angle=r()*PI
   const h=high?8+r()*10:1.55+r()*1.7,w=(high?3.5:6.4)*h
   const left=r()>.5,v0=high?.425:.041,v1=high?.995:.291
   let start=-1
   for(let k=0;k<=14;k++){
    const t=k/14,u=x+cos(angle)*w*(t-.5),v=z+sin(angle)*w*(t-.5)
    let cover=mask?pixel(mask,u,v):0
    if(site&&Math.hypot(site.x-u,site.z-v)<site.clear+3||rd.near(u,v).d<(high?13:7.8)||rd.features&&(cover>65535||(cover&255)>30||(cover>>8&255)<68)||stops.some(o=>Math.hypot(o.x-u,o.z-v)<4)){
     start=-1;continue
    }
    const l=rd.height(u,v)-.11*h,idx0=pos.length/3,tx=left?t:1-t
    pos.push(u,l,v,u,l+h,v);uv.push(tx,v0,tx,v1);cols.push(.27,.26,.23,.77,.71,.64)
    if(start>=0)idx.push(start,idx0,start+1,start+1,idx0,idx0+1)
    start=idx0
   }
  }
  if(idx.length)root.userData.belt=add(geometry(pos,uv,idx,null,cols),'shelterbelt',false)
  if(shade.pos.length)add(geometry(shade.pos,shade.uv,shade.idx),'shadows')
  this.scene.add(root);this.tiles.set(i+','+j,root)
 }
 update(x,z,high,initial=false){
  const reach=this.core,step=sz,preload=58
  // Road edges can begin one coarse cell outside a visible terrain tile.
  this.roads.stream(x,z,Math.max(3,Math.ceil((reach+step+preload+190)/330)+1))
  const cx=Math.floor(x/step),cz=Math.floor(z/step),r=Math.ceil((reach+preload)/step),queue=[]
  const edge=(i,j)=>Math.hypot(Math.max(0,Math.abs((i+.5)*step-x)-step*.5),Math.max(0,Math.abs((j+.5)*step-z)-step*.5))
  for(let i=cx-r;i<=cx+r;i++)for(let j=cz-r;j<=cz+r;j++){
   const d=edge(i,j)
   if(d>reach+preload)continue
   const tile=this.tiles.get(i+','+j)
   const far=d>this.detailRadius+(tile&&!tile.userData.distant?68:0)
   if(!tile||tile.userData.distant!==far)queue.push({i,j,d,far,tile})
  }
  queue.sort((a,b)=>a.d-b.d)
  let changed=false,work=0
  for(const {i,j,d,far,tile} of queue){
   if(!initial&&work>=2&&d>96)break
   this.build(i,j,far)
   if(tile){this.scene.remove(tile);releaseTile(tile)}
   if(d<Math.max(180,this.treeDetail+24))changed=true
   work+=far?1:2
  }
  for(const [key,t] of this.tiles){
   const [i,j]=key.split(',').map(Number),d=edge(i,j)
   t.visible=d<=reach
   if(t.userData.farTrees)t.userData.farTrees.visible=d<=this.treeDistance+15
   if(t.userData.belt)t.userData.belt.visible=d<=this.treeDistance+60
   if(d>reach+preload+65){
    this.scene.remove(t);releaseTile(t);this.tiles.delete(key);this.roads.plots.delete(key)
   }
  }
  this.horizon.update(x,z,initial)
  this.meadow.update(x,z,this.ultra?2:high?1:0,initial||changed)
  this.grove.update(x,z,this.ultra?2:high?1:0,initial||changed)
  this.verge.update(x,z,high,this.ultra,initial)
  this.harvest.update(x,z,this.ultra?2:high?1:0,initial||changed)
  this.peaks.position.set(x,this.roads.height(x,z)-18,z)
 }
 // Lower the cost of the mirror, paint, window and puddle views. They
 // keep the same trunks and plants, with a shorter reach for small details.
 proxy(enabled,x,z){
  this.horizon.root.visible=this.meadow.root.visible=!enabled
  this.grove.proxy(enabled)
  if(!enabled){
   for(const g of this.culled)g.visible=true
   this.culled.length=0
   return
  }
  const hide=this.culled??=[]
  const reach=this.ultra?272:176
  for(const tile of this.tiles.values()){
   const t=tile.userData
   if(tile.visible&&Math.hypot(t.cx-x,t.cz-z)>reach+90)hide.push(tile)
  }
  for(const [key,g] of this.verge.cells){
   const [i,j]=key.split(',').map(Number)
   if(g.visible&&Math.hypot(i*12+6-x,j*12+6-z)>(this.ultra?25:14))hide.push(g)
  }
  for(const g of this.harvest.batches){
   if(!g.boundingSphere)g.computeBoundingSphere()
   const p=g.boundingSphere.center
   if(g.visible&&Math.hypot(p.x-x,p.z-z)>(this.ultra?52:33))hide.push(g)
  }
  for(const g of hide)g.visible=false
 }
 tile(x,z){return this.tiles.get(Math.floor(x/sz)+','+Math.floor(z/sz))}
 solids(x,z){
  return this.tiles.get(Math.floor(x/sz)+','+Math.floor(z/sz))?.userData.solid||[]
 }
}
