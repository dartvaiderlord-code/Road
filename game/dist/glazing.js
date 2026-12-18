import {windowLip,droplets} from './rain-glass.js'
import * as T from './lib/three.module.min.js'
const V=T.Vector3, param=value=>({value})
const eye=new V(-.36,1.172,.237)
const windows=[
 ['Windshield',[0,1.123,-.825],[0,.822,-.57],82,1.75],
 ['Glass',[-.715,1.08,-.034],[-1,.32,0],123,2.1],
 ['Glass',[.715,1.08,-.034],[1,.32,0],80,2.1],
 ['Backlight',[0,1.151,1.21],[0,.804,.591],74,1.9]
]
// Light from the sky filtered by the windshield and side windows. Retain
// baked joint occlusion and let the existing shadow map handle direct sun.
function finishCabin(game,state){
 const seen=new Set(),fixed=new Set(['Upholstery','Rubber','Trim','DarkAlloy'])
 const finishes={
  GrainedABS:[0x777777,.929,.29],Shroud:[0x3f4043,.85,.23],
  Fascia:[0x47474a,.73,.265],VentABS:[0x48494a,.62,.152],
  ControlGrip:[0x303033,.755,.24],SteeringFoam:[0x555452,.804,.37],
  MouldedRim:[0x535356,.837,.32],HornRubber:[0x424244,.884,.413],
  Switchgear:[0x343539,.651,.154]
 }
 game.cockpit.traverse(o=>{if(o.isMesh)o.layers.enable(4)})
 game.body.traverse(o=>{
  if(!o.isMesh)return
  const m=o.material,name=m.name,f=finishes[name]
  if(fixed.has(name))o.layers.enable(4)
  if(seen.has(m)||(!f&&!['Bellows','Upholstery','Trim','Rubber','DarkPlating','SoftenedEdges'].includes(name)))return
  seen.add(m)
  if(f){m.color.set(f[0]);m.roughness=f[1];m.normalScale?.setScalar(f[2])}
  const previous=m.onBeforeCompile,priorKey=m.customProgramCacheKey()
  const grain=!!f&&!!m.normalMap&&!!m.roughnessMap
  const trim=name==='Trim'||name==='Rubber',top=name==='GrainedABS',fabric=name==='Upholstery'
  m.customProgramCacheKey=()=>priorKey+'-soft-window-'+[grain,trim,top,fabric].join('-')
  m.onBeforeCompile=(s,r)=>{
   previous.call(m,s,r)
   Object.assign(s.uniforms,state)
   s.vertexShader='uniform mat4 cabinInverse;varying vec3 cabinPoint;\n'+s.vertexShader.replace('#include <project_vertex>',`
    cabinPoint=(cabinInverse*modelMatrix*vec4(transformed,1.)).xyz;
    #include <project_vertex>`)
   s.fragmentShader=`uniform mat4 cabinInverse;
    varying vec3 cabinPoint;uniform vec3 sunLocal,entry;
    uniform float cold;
    vec3 paneLight(vec3 p,vec3 n,vec3 v,vec3 centre,vec3 axis,float occ,float gloss,vec3 base){
     vec3 L=centre-p;
     float inv=inversesqrt(dot(L,L)+.042);
     vec3 l=L*inv;
     float area=clamp(inv*.765,.08,1.)*max(.14,dot(l,axis));
     float wrap=max(0.,dot(n,l)*.73+.27);
     float sun=max(dot(sunLocal,axis),0.);
     vec3 skylight=mix(vec3(.64,.663,.744),vec3(.785,.885,1.06),cold);
     vec3 warm=mix(vec3(1.46,.708,.256),vec3(.28,.29,.327),cold)*sun*sun;
     vec3 radiance=(skylight+warm)*occ*area;
     float lobe=pow(max(0.,dot(reflect(-v,n),l)),mix(12.,2.7,gloss));
     return radiance*(base*(.47*wrap)+vec3(.029*lobe*(1.-.58*gloss)));
    }
   `+s.fragmentShader
   if(grain){
    s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`
     #include <roughnessmap_fragment>
     vec2 toolUV=vNormalMapUv;
     float patina=texture2D(roughnessMap,toolUV*.177+vec2(.4,.1)).g;
     float polish=1.-smoothstep(.655,.93,patina);
     roughnessFactor=clamp(roughnessFactor+.065-polish*.086,.35,.953);
     diffuseColor.rgb*=.953+.08*patina;
    `).replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     #ifdef USE_TANGENT
      vec2 pore=texture2D(normalMap,toolUV*2.7).xy-.5;
      normal=normalize(normal+.128*(vTangent*pore.x+vBitangent*pore.y));
     #endif
    `)
   }
   s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 pCab=cabinPoint;
    vec3 nCab=normalize(mat3(cabinInverse)*inverseTransformDirection(normal,viewMatrix));
    vec3 eCab=normalize(mat3(cabinInverse)*inverseTransformDirection(normalize(vViewPosition),viewMatrix));
    vec3 opening=paneLight(pCab,nCab,eCab,vec3(-.06,1.245,-.813),normalize(vec3(0.,.78,-.63)),entry.x,roughnessFactor,diffuseColor.rgb);
    opening+=paneLight(pCab,nCab,eCab,vec3(-.739,1.148,-.08),vec3(-.954,.30,0.),entry.y,roughnessFactor,diffuseColor.rgb);
    opening+=paneLight(pCab,nCab,eCab,vec3(.739,1.148,-.08),vec3(.954,.30,0.),entry.z,roughnessFactor,diffuseColor.rgb);
    float ambient=smoothstep(.362,1.106,pCab.y);
    float grazing=pow(1.-clamp(dot(nCab,eCab),0.,1.),4.);
    vec3 refit=outgoingLight*mix(.72,1.04,ambient);
    refit+=opening*mix(.38,1.14,ambient);
    refit+=diffuseColor.rgb*vec3(.173,.127,.089)*(.64+.36*entry.x)*(1.-ambient*.77);
    refit+=vec3(.41,.49,.58)*grazing*(.017+.051*ambient)*entry.x;
    ${top?`
     float faceUp=smoothstep(.18,.79,nCab.y);
     refit+=vec3(.017,.018,.019)*faceUp*entry.x;
     refit*=1.-.145*smoothstep(.924,1.1,-pCab.z);
    `:''}
    ${fabric?'refit*=.78;':''}
    ${trim?'refit=mix(outgoingLight,refit,1.-smoothstep(.73,.825,abs(pCab.x)));':''}
    outgoingLight=refit;
    #include <opaque_fragment>`)
  }
 })
}
// A virtual eye behind each pane renders only the cabin. The projection is
// independent of head rotation. Correct the ray locally for curved glass.
export function makePane(id){
 const [name,point,normal,fov,aspect]=windows[id]
 const p=new V(...point),n=new V(...normal).normalize()
 const cam=new T.PerspectiveCamera(fov,aspect,.04,4.4)
 cam.layers.set(4)
 cam.position.copy(eye).addScaledVector(n,-2*eye.clone().sub(p).dot(n))
 cam.lookAt(p);cam.updateMatrixWorld()
 const local=cam.matrixWorld.clone(),vp=new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
 cam.matrixAutoUpdate=false;cam.matrixWorldAutoUpdate=false
 const target=new T.WebGLRenderTarget(1,1,{minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true})
 return {id,name,n,p,target,cam,local,vp,last:-100}
}
function film(a,b,amount,sun,cold){
 const side=a.name==='Glass'
 const m=new T.ShaderMaterial({
  uniforms:{captureA:param(a.target.texture),captureB:param(b.target.texture),aVP:param(a.vp),bVP:param(b.vp),aNormal:param(a.n),bNormal:param(b.n),amount,sunLocal:sun,cold},
  side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
  vertexShader:`varying vec3 localP,localN;void main(){
   localP=position;localN=normal;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,
  fragmentShader:`uniform sampler2D captureA,captureB;uniform mat4 aVP,bVP;
  uniform vec3 aNormal,bNormal,sunLocal;
  uniform float amount,cold;
  varying vec3 localP,localN;
  float speck(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
  ${droplets}
  void main(){
   ${side?windowLip:''}
   bool B=${side?'localP.x>0.':'false'};
   vec3 base=B?bNormal:aNormal;
   vec3 view=normalize(localP-vec3(-.36,1.172,.237));
   vec3 n=normalize(localN);
   if(dot(n,base)<0.)n=-n;
   float mu=clamp(abs(dot(n,view)),0.,1.);
   float f=.047+.638*pow(1.-mu,4.65);
   vec3 ray=reflect(view,n),planar=reflect(view,base);
   vec3 sampleP=localP+.37*(ray-planar);
   vec4 clipP=(B?bVP:aVP)*vec4(sampleP,1.);
   vec2 st=clipP.xy/max(.001,clipP.w)*.5+.5;
   vec2 border=min(st,1.-st);
   float mask=smoothstep(.0,.046,min(border.x,border.y));
   vec3 radiance=B?texture2D(captureB,st,1.06).rgb:texture2D(captureA,st,1.06).rgb;
   vec2 glassUV=${side?'localP.zy':'vec2(localP.x,localP.y*1.52)'};
   float angle=acos(clamp(dot(view,sunLocal),-1.,1.));
   float sun=exp(-angle*5.6)*(1.-cold*.935);
   float fleck=smoothstep(.987,1.,speck(floor(glassUV*663.)));
   float dirt=smoothstep(.94,1.,speck(floor(glassUV*218.)));
   float flecks=(fleck*.44+dirt*.033)*(1.-smoothstep(.0012,.0038,length(fwidth(glassUV))));
   float edge=1.-smoothstep(.863,1.02,localP.y);
   float wipe=${a.id===0?'1.-smoothstep(.004,.012,abs(length(glassUV-vec2(-.34,1.144))-.778))':'0.'};
   vec3 scatter=vec3(1.,.736,.47)*sun*(.011+.017*wipe+.047*edge)+vec3(.43,.58,.67)*(.0006+edge*.006);
   scatter+=vec3(.68,.68,.59)*flecks*(.036+.71*sun);
   float extinction=${side?'.058':'.018'}+.006*edge+.022*(1.-mu);
   gl_FragColor=vec4((radiance*min(.365,f*${side?'2.33':'2.08'})*mask+scatter)*amount,extinction);
   if(rain>.015){
    vec3 drop=waterFilm(glassUV,${a.id===0?'true':'false'});
    gl_FragColor.rgb+=vec3(.48,.57,.63)*drop.x*(.47+.24*cold);
    gl_FragColor.a=min(.84,gl_FragColor.a+drop.y*.39);
   }
   ${side?'if(localP.x<0.&&localP.z<.12+.242*(localP.y-.883)&&lip-localP.y<.0026)gl_FragColor+=vec4(.15,.16,.17,.24);':''}
   #ifdef TONE_MAPPING
    gl_FragColor.rgb*=.33;
   #endif
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`
 })
 m.forceSinglePass=true
 return m
}
export class Glazing{
 constructor(game){
  this.state={sunLocal:param(new V()),entry:param(new V(1,1,1)),cold:game.uniforms.day,cabinInverse:param(new T.Matrix4())}
  finishCabin(game,this.state)
  game.light.layers.enable(4);game.fill.layers.enable(4)
  this.amount=param(1)
  this.panes=windows.map((w,i)=>makePane(i))
  const [a,b,c,d]=this.panes
  this.materials={}
  for(const [first,other] of [[a,a],[b,c],[d,d]])this.materials[first.name]=film(first,other,this.amount,this.state.sunLocal,this.state.cold)
  for(const m of Object.values(this.materials))Object.assign(m.uniforms,game.weather.glass)
  this.meshes=[]
  game.body.traverse(o=>{if(o.isMesh&&this.materials[o.material.name])this.meshes.push([o,o.material,this.materials[o.material.name]])})
 }
 resize(cfg){
  const res=cfg.ultra?1024:cfg.high?704:352
  for(const part of this.panes){
   const w=part.id===0?res:Math.round(res*.73)
   part.target.setSize(w,Math.round(w/part.cam.aspect));part.last=-100
  }
 }
 prepare(game,dt){
  const {body,light,world,clock,car,cfg}=game
  body.updateMatrixWorld()
  const inv=this.state.cabinInverse.value.copy(body.matrixWorld).invert()
  this.state.sunLocal.value.subVectors(light.position,body.position).transformDirection(inv)
  this.amount.value=cfg.glassReflection??1
  if(!this.sample||Math.hypot(car.x-this.x,car.z-this.z)>.65||Math.abs(this.a-car.a)>.05||clock<this.checked||this.world!==world){
   this.world=world;this.checked=clock;this.x=car.x;this.z=car.z;this.a=car.a
   const occlusion=[0,0,0],c=Math.cos(car.a),s=Math.sin(car.a)
   const blocked=(x,z,r,h)=>{
    const dx=x-car.x,dz=z-car.z,dist=Math.hypot(dx,dz)
    if(dist>29||dist<.25)return
    const front=(s*dx-c*dz)/dist,right=(c*dx+s*dz)/dist
    const magnitude=Math.min(1.45,r/dist)*Math.min(1.25,2.6*h/dist)
    for(const [i,d] of [front,-right,right].entries())occlusion[i]+=Math.max(0,d)**2*magnitude
   }
   for(const tile of world.tiles.values()){
    const data=tile.userData
    if(!tile.visible||Math.abs(data.cx-car.x)>94||Math.abs(data.cz-car.z)>94)continue
    for(const o of data.grove)if(o.h>3)blocked(o.x,o.z,o.h*.136,o.h)
    for(const l of data.lots)blocked(l.x,l.z,l.w||3,4)
    for(const wall of data.edges||[])blocked((wall[0]+wall[2])*.5,(wall[1]+wall[3])*.5,Math.min(5,.45*Math.hypot(wall[0]-wall[2],wall[1]-wall[3])),5)
   }
   const cloud=.94+.09*Math.sin(this.x*.024+this.z*.022+clock*.096)
   this.sample=new V(...occlusion.map(a=>cloud*(.38+.62*Math.exp(-a*.57))))
  }
  if(!this.hasEntry){this.state.entry.value.copy(this.sample);this.hasEntry=true}
  else this.state.entry.value.lerp(this.sample,1-Math.exp(-dt*5.25))
 }
 render(game,draw){
  if(game.view!==1){draw();return}
  const {ren,scene,body,clock,camera,cfg,car}=game
  const target=ren.getRenderTarget(),auto=ren.shadowMap.autoUpdate,alpha=ren.getClearAlpha(),clear=ren.getClearColor(new T.Color())
  const forward=camera.getWorldDirection(new V()).transformDirection(this.state.cabinInverse.value)
  const halfField=Math.atan(Math.tan(camera.fov*Math.PI/360)*camera.aspect)
  const azimuth=Math.atan2(forward.x,-forward.z)
  try{
   ren.shadowMap.autoUpdate=false;ren.setClearColor(0,0)
   for(const p of this.panes){
    const {id,cam,local}=p
    const left=azimuth-halfField,right=azimuth+halfField
    const needed=id===0?left<1.17&&right>-.86:id===3?right>2.18||left< -2.63:id===1?left<-.25||right>3.32:right>.75||left< -3.48
    if(!needed||this.amount.value===0){p.last=-100;continue}
    const interval=cfg.ultra?.04:cfg.high?.103:.23
    if(clock>=p.last&&clock-p.last<interval&&Math.abs(car.steer-p.angle)<.1)continue
    cam.matrixWorld.multiplyMatrices(body.matrixWorld,local)
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
    ren.setRenderTarget(p.target);ren.render(scene,cam)
    p.last=clock;p.angle=car.steer
   }
  }finally{
   ren.setRenderTarget(target);ren.shadowMap.autoUpdate=auto;ren.setClearColor(clear,alpha)
  }
  try{
   for(const [o,old,m] of this.meshes){o.material=m;o.renderOrder=5}
   draw()
  }finally{
   for(const [o,old] of this.meshes){o.material=old;o.renderOrder=old.name==='Backlight'?2:0}
  }
 }
}
