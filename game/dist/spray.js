import * as T from './lib/three.module.min.js'
import {random,clamp} from './roads.js'

// Small ballistic droplets and a slower, low-opacity mist. Particles stay in
// world space after emission, so the wake trails behind through turns.
const slots=520
export class Spray{
 constructor(scene){
  this.r=random(643,9,7);this.next=0;this.particles=[]
  this.width={value:1}
  const geo=new T.BufferGeometry()
  this.pos=new T.BufferAttribute(new Float32Array(slots*3),3).setUsage(T.DynamicDrawUsage)
  this.look=new T.BufferAttribute(new Float32Array(slots*4),4).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',this.pos);geo.setAttribute('particle',this.look)
  this.mesh=new T.Points(geo,new T.ShaderMaterial({
   transparent:true,depthWrite:false,uniforms:{resolutionY:this.width},
   vertexShader:`
    attribute vec4 particle;
    uniform float resolutionY;
    varying vec3 sprayColor;
    varying float alpha;
    void main(){
     vec4 mv=modelViewMatrix*vec4(position,1.);
     gl_Position=projectionMatrix*mv;
     gl_PointSize=clamp(resolutionY*particle.x/max(.4,-mv.z),1.,185.);
     sprayColor=mix(vec3(.48,.47,.44),vec3(.143,.086,.036),particle.z);
     sprayColor+=vec3(.34,.026,.008)*particle.w;
     alpha=particle.y*smoothstep(.22,1.3,-mv.z);
    }`,
   fragmentShader:`
    varying vec3 sprayColor;
    varying float alpha;
    void main(){
     float d=distance(gl_PointCoord,vec2(.5))*2.;
     gl_FragColor=vec4(sprayColor,alpha*pow(max(0.,1.-d*d),3.));
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`
  }))
  this.mesh.frustumCulled=false;this.mesh.renderOrder=4;scene.add(this.mesh)
 }
 clear(){
  this.next=0;this.particles=[];this.mesh.visible=false
 }
 update(game){
  const c=game.car,t=game.clock,r=this.r
  if(!game.cfg.high||this.last>t){this.clear();this.last=t;return}
  this.width.value=game.canvas.height
  const dt=Math.min(.18,t-(this.last??t));this.last=t
  const speed=clamp((c.speed-13)/79)
  if(dt>0&&speed>.005){
   const f=Math.sin(c.a),g=Math.cos(c.a)
   for(let i=2;i<4;i++){
    const wheel=c.wheels[i],dry=wheel.surface!=='wet'
    if(wheel.surface==='asphalt'||wheel.force<20)continue
    const n=Math.floor(dt*(game.cfg.ultra?425:214)*Math.sqrt(speed)+r())
    for(let k=0;k<n;k++){
     const side=i===2?-1:1,cloud=r()<(dry?.49:.27),offset=(r()-.5)*.165+wheel.x
     const lateral=side*(.4+r()*1.81)+c.v*.3
     const v=c.u*(r()*.23+.05)
     const lag=1.38+Math.abs(c.u)*dt*r()
     this.particles[this.next++%slots]={t,cloud,dry,
      x:c.x+offset*g-lag*f,z:c.z+offset*f+lag*g,y:c.y+wheel.dy+.09+offset*c.roll-1.26*c.pitch,
      dx:lateral*g+v*f+.23,dz:lateral*f-v*g,dy:(.58+r()*2.57)*(.4+speed),
      life:cloud?.45+.34*r():.18+.28*r(),size:cloud?.37+r()*.84:.008+r()*.039,
      alpha:(cloud?.04:.29)*(.24+.76*speed),lit:c.brake*.38}
    }
   }
  }
  let n=0
  for(const a of this.particles){
   const q=t-a.t,l=q/a.life
   if(l<0||l>=1)continue
   const h=q*a.dy-(a.cloud?.8:5.1)*q*q
   if(h<-.08)continue
   this.pos.setXYZ(n,a.x+a.dx*q,a.y+h,a.z+a.dz*q)
   this.look.setXYZW(n,a.size*(a.cloud?.58+1.6*l:1.),a.alpha*(1-l*l),+a.dry,a.lit)
   n++
  }
  this.pos.needsUpdate=this.look.needsUpdate=true
  this.mesh.geometry.setDrawRange(0,n);this.mesh.visible=!!n
 }
}
