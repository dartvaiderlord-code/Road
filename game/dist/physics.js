import {clamp} from './roads.js'
export const step=1/120
const {abs,sign,cos,sin,hypot}=Math
const tires={asphalt:[1.05,.014],wet:[.754,.019],gravel:[.559,.041],dirt:[.413,.083]}
const M=1080,g=9.81,R=.29
export class Car{
 constructor(roads,settings){
  this.roads=roads;this.cfg=settings
  this.wheels=[-1,1,-1,1].map((s,i)=>({x:.705*s,l:i<2?1.26:-1.26}))
  this.reset(roads.start());this.distance=0
 }
 reset({x,z,a,y}){
  Object.assign(this,{x,z,a,u:0,v:0,w:0,y:this.roads.sample(x,z,y).y,pitch:0,roll:0,vy:0,dp:0,dr:0,steer:0,ax:0,ay:0,rpm:850,gear:1,slip:0,brake:0,throttle:0,collision:0,crash:null,surface:'wet'})
  for(let t of this.wheels)Object.assign(t,{omega:0,angle:0,dy:0,prev:null,force:0})
  for(let i=0;i<130;i++)this.tick({},true)
 }
 tick(input={},settle=false){
  if(this.crash)return
  const cfg=this.cfg,dt=step,c=cos(this.a),s=sin(this.a),speed=abs(this.u)
  let gas=input.gas||0,brake=input.brake||0
  if(input.reverse){if(this.u>.45){brake=1;gas=0}else gas=input.reverse}
  if(gas&&!input.reverse&&this.u<-.45){brake=1;gas=0}
  if(brake)gas=0
  const rear=input.reverse&&this.u<=.45||!gas&&this.u<-.4
  let gear=rear?-1:Math.max(1,this.gear),ratios=[0,14.4,8.35,5.63,4.24,3.37]
  if(gear>0){
   if(speed*ratios[gear]*(9.5493/R)>5670&&gear<5)gear++
   if(speed*ratios[gear]*(9.5493/R)<2630&&gear>1)gear--
  }
  let ratio=rear?11.8:ratios[gear]
  this.gear=gear;this.brake=brake;this.throttle=gas
  let rpm=abs(this.wheels[0].omega+this.wheels[1].omega)*.5*ratio*9.5493
  this.rpm+=.09*(clamp(rpm,840+gas*740,6800)-this.rpm)
  let steer=clamp((input.steer||0)*cfg.sensitivity,-1,1)*.59/(1+(cfg.assist?.0053:.00135)*speed**2)
  if(cfg.assist&&speed>7&&!input.hand)steer+=clamp(this.v/speed,-.25,.25)*.46-this.w*.038
  this.steer+=clamp(steer-this.steer,-dt*1.62,dt*1.62)
  let fx=0,fy=0,fz=0,turn=0,mp=0,mr=0,skid=0,bump=0
  const torque=gas*(this.rpm>6550?0:131-34*((this.rpm-3900)/3400)**2)*ratio*.9*cfg.power*(rear?-1:1)
  const stiffness=cfg.spring*28700,damping=Math.sqrt(cfg.spring)*3120
  for(const t of this.wheels){
   const front=t.l>0,arm=t.l-.18
   let point=this.roads.sample(this.x+s*t.l+c*t.x,this.z-c*t.l+s*t.x,this.y)
   t.surface=point.surface
   let gap=point.y-(this.y+this.pitch*t.l+this.roll*t.x),def=clamp(gap,-.17,.155)
   let diff=clamp((def-(t.prev??def))/dt,-2.4,2.4)
   t.prev=def;t.dy=def
   const load=gap<-.17?0:clamp(M*g*(front?2/7:3/14)+def*stiffness+diff*damping,0,M*g*.85)
   t.force=load;fz+=load;mp+=load*arm;mr+=load*t.x;bump=Math.max(bump,abs(diff))
   const delta=front?this.steer:0,cd=cos(delta),sd=sin(delta)
   let u=this.u-this.w*t.x,v=this.v+this.w*arm,lon=cd*u+sd*v,lat=cd*v-sd*u
   let [grip,drag]=tires[t.surface]
   const limit=load*grip*cfg.grip*clamp(1.11-load/26500,.77,1.1)
   let drive=front?torque*.5:0
   let slip=(t.omega*R-lon)/Math.max(abs(lon),2)
   if(cfg.tc&&slip*Math.sign(drive)>.105)drive*=.14
   let stop=(front?1480:860)*brake+(!front||gas?0:32)
   if(cfg.abs&&speed>2&&slip*sign(lon)<-.13)stop*=.06
   if(!front&&input.hand)stop+=3200
   let inertia=front?1.73:1.14
   let free=t.omega+drive*dt/inertia
   let locked=abs(free)<stop*dt/inertia
   let next=sign(free)*Math.max(0,abs(free)-stop*dt/inertia)
   let curve=load*13/Math.max(2.4,abs(lon))
   let long=(next*R-lon)*curve/(1+(locked?0:curve*dt*R*R/inertia))
   let side=-lat*load*(front?9.8:10.8)/Math.max(2.7,abs(lon))
   let mag=hypot(long,side)
   const slide=clamp((mag/(limit+1)-1)*.18)
   let k=Math.min(1,limit*(1-slide*.17)/(mag+.001))
   long*=k;side*=k
   t.omega=locked?0:next-long*R*dt/inertia
   t.angle-=t.omega*dt
   if(!front&&input.hand){side*=.3;t.omega=0}
   const x=long*cd-side*sd-load*drag*clamp(u*2,-1,1),y=long*sd+side*cd
   fx+=x;fy+=y;turn+=y*arm-x*t.x
   skid=Math.max(skid,Math.min(1,hypot(slip*2.2,lat*.19)))
  }
  this.surface=this.wheels[0].surface
  this.slip=skid;this.bump=bump
  this.vy+=dt*(fz/M-g);this.y+=dt*this.vy
  this.dp+=dt*(mp+fx*.49-this.dp*610)/1780;this.pitch=clamp(this.pitch+dt*this.dp,-.4,.4)
  this.dr+=dt*(mr+fy*.49-this.dr*420)/645;this.roll=clamp(this.roll+dt*this.dr,-.4,.4)
  if(settle)return
  const ax=fx/M-.00041*this.u*speed-g*this.pitch,ay=fy/M-g*this.roll
  let du=ax+this.w*this.v,dv=ay-this.w*this.u
  this.u+=dt*du;this.v+=dt*dv
  this.w+=dt*(turn/1610-this.w*(cfg.assist&&!input.hand?1.26:.26))
  if(!gas&&speed<.13&&abs(this.v)<.15&&(brake||input.hand||abs(this.pitch)<.06)){
   this.u=this.v=this.w=0;for(let t of this.wheels)t.omega=0
  }
  this.a+=dt*this.w
  this.x+=dt*(s*this.u+c*this.v);this.z+=dt*(-c*this.u+s*this.v)
  this.distance+=dt*hypot(this.u,this.v)
  this.collision=Math.max(0,this.collision-dt)
 }
 get speed(){return Math.hypot(this.u,this.v)*3.6}
}
