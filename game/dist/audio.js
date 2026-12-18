const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(v,b))
const outdoors=['tree-wind','birds','rain','rain-glass']
function bladeSound(ctx){
 // Two short, filtered strokes with a soft reversal at the top of the arc.
 const b=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.97),ctx.sampleRate)
 const a=b.getChannelData(0)
 let n=819,low=0,rumble=0
 for(let i=0;i<a.length;i++){
  const t=i/ctx.sampleRate,f=Math.sin(Math.PI*2*t)
  n=(Math.imul(n,1664525)+1013904223)>>>0
  low+=(n/2147483648-1-low)*.24
  rumble+=(low-rumble)*.028
  const pad=Math.min(1,t*19,(.97-t)*42)
  a[i]=pad*((low-rumble)*.17*f*f+rumble*(.68+1.6*Math.exp(-((t-.496)**2)*1511)))
 }
 return b
}
const layers=[['slow',900],['pull',1800],['motor',2400],['upper',3600],['full',5100]]
// All five stems share a reference phase and start on the same audio sample.
// A four-stroke inline four has two combustion pulses per revolution.
export function weights(rpm){
 const out=layers.map(()=>0)
 if(rpm<=900)out[0]=1
 else if(rpm>=5100)out[4]=1
 else for(let j=1;j<layers.length;j++){
  const a=layers[j-1][1],b=layers[j][1]
  if(rpm>b)continue
  const t=(rpm-a)/(b-a),f=t*t*(3-2*t)
  out[j-1]=(1-f)**.7;out[j]=f**.7;break
 }
 return out
}
function filter(ctx,kind,hz,q=.55){
 const f=ctx.createBiquadFilter();f.type=kind;f.frequency.value=hz;f.Q.value=q;return f
}
function voice(ctx,buffer,bus,when,rate=1){
 const g=ctx.createGain(),s=ctx.createBufferSource()
 s.buffer=buffer;s.loop=true;s.playbackRate.value=rate;g.gain.value=0;s.connect(g).connect(bus);s.start(when)
 return (gain,rate,t,fade=.055,slew=.038)=>{
  g.gain.setTargetAtTime(gain,t,fade)
  s.playbackRate.setTargetAtTime(rate,t,slew)
 }
}
export class Sound{
 async start(context){
  if(this.ctx){await this.ctx.resume();return}
  const ctx=this.ctx=context||new AudioContext()
  const master=this.out=ctx.createGain()
  const limit=ctx.createDynamicsCompressor()
  Object.assign(limit.threshold,{value:-8});limit.knee.value=6;limit.ratio.value=8
  limit.attack.value=.005;limit.release.value=.165
  master.gain.value=0;master.connect(limit).connect(ctx.destination)
  const buffers={}
  const motor=[...layers.map(l=>l[0]),'inlet','gear']
  await Promise.all(['wind','tires','gravel','skid','rotor','bump','thunder',...outdoors,...motor].map(async name=>{
   const res=await fetch(url(name+(motor.includes(name)?'.wav':'.mp3')))
   if(!res.ok)throw Error('Missing sound '+name)
   buffers[name]=await ctx.decodeAudioData(await res.arrayBuffer())
  }))
  this.thunder=buffers.thunder;this.rubber=bladeSound(ctx)
  this.hit=buffers.bump;this.shift=buffers.gear
  const start=this.startTime=ctx.currentTime+.012
  const loops=this.loops={}
  const road=this.road=filter(ctx,'lowpass',14000)
  const motorBus=this.motor=ctx.createGain()
  const induction=this.induction=filter(ctx,'peaking',435,1.08)
  const resonator=this.cabin=filter(ctx,'peaking',126,1.33)
  const muffle=this.muffle=filter(ctx,'lowpass',12800)
  motorBus.connect(induction).connect(resonator).connect(muffle).connect(master)
  road.connect(master)
  this.ambience=ctx.createGain();this.ambience.connect(road)
  for(const name of outdoors)loops[name]=voice(ctx,buffers[name],this.ambience,start)
  this.lightning=ctx.createStereoPanner();this.lightning.connect(this.ambience)
  for(const [name,base] of layers)loops[name]=voice(ctx,buffers[name],motorBus,start,850/base)
  loops.inlet=voice(ctx,buffers.inlet,motorBus,start,850/2400)
  for(const name of ['wind','tires','gravel','skid'])loops[name]=voice(ctx,buffers[name],road,start)
  const p=this.pos=ctx.createPanner();p.panningModel='HRTF';p.refDistance=4;p.rolloffFactor=1.28;p.connect(road)
  loops.rotor=voice(ctx,buffers.rotor,p,start)
  this.passes=[0,1,2].map((_,i)=>{
   const pan=ctx.createStereoPanner()
   pan.connect(road)
   return {pan,hum:voice(ctx,buffers.pull,pan,start+.071*i),roll:voice(ctx,buffers.tires,pan,start+.11*i)}
  })
  this.ready=true;this.last=-1;this.shiftAt=-1;this.previous=0
 }
 mute(){if(this.ctx)this.out.gain.setTargetAtTime(0,this.ctx.currentTime,.046)}
 effect(buffer,destination,gain,rate,t){
  const ctx=this.ctx,s=ctx.createBufferSource(),g=ctx.createGain()
  s.buffer=buffer;g.gain.value=gain;s.playbackRate.value=rate;s.connect(g).connect(destination)
  s.start(t)
 }
 update(game,vol,time){
  if(!this.ready)return
  const ctx=this.ctx,t=time??ctx.currentTime,c=game.car,d=game.events.drone,spd=c.speed
  const k=clamp(spd/70),inside=game.view===1,rough=c.surface==='gravel'||c.surface==='dirt'
  const dt=clamp(t-this.previous,.001,.12)
  this.previous=t
  const view=game.camera,inv=view.quaternion.clone().invert()
  const worldToEar=v=>v.clone().sub(view.position).applyQuaternion(inv)
  const set=(p,v,tau=.076)=>p.setTargetAtTime(v,t,tau)
  set(this.out.gain,vol)
  const w=game.weather,seal=inside?1-(w?.drop??0)*.94:0
  set(this.road.frequency,13200-11260*seal)
  set(this.ambience.gain,game.cfg.natureVolume??1)
  if(w){
   const rain=w.water,air=1-.78*seal,tree=game.glazing.state.entry.value
   const shelter=clamp(1.76*(1-(tree.x+tree.y+tree.z)/3))
   const birds=.72+.21*Math.sin(game.clock*.313)+.16*Math.cos(game.clock*.164)
   this.loops['tree-wind']((.09+.137*shelter)*air*w.wind,.89+.064*w.wind,t,.32)
   this.loops.birds(air*birds*(.21+.18*shelter)*(1-rain)**2*(1-k*.84),1+.021*tree.y,t,.37)
   this.loops.rain(air*rain*.47,.88+.17*rain,t,.17)
   this.loops['rain-glass']((inside?.39:.018)*rain*(1+k*.32),.95+.13*k,t,.14)
   if(this.car!==c){this.heard=0;this.passage=0}
   if(w.thunder>this.heard){
    set(this.lightning.pan,Math.sin(w.bolt)*.72)
    this.effect(this.thunder,this.lightning,.7-.25*seal,.897+.085*Math.cos(w.bolt),t)
   }
   if(w.passes>this.passage){
    const freq=game.cfg.wipers==='fast'?1.34:.81+.4*rain
    this.effect(this.rubber,this.ambience,inside?.35:.074,freq,t)
   }
   this.heard=w.thunder;this.passage=w.passes
  }
  const change=this.car===c&&this.gear!==c.gear
  if(change&&t-this.shiftAt>.24){
   this.shiftAt=t
   this.effect(this.shift,this.motor,inside?.44:.095,c.gear<0?.84:1+.025*c.gear,t)
  }
  if(this.car!==c){this.load=0;this.shiftAt=-1;this.car=c}
  this.gear=c.gear
  const shift=clamp((t-this.shiftAt)/.155)
  const pedal=c.throttle*shift*(c.rpm>6550?.14:1)
  this.load+=(pedal-this.load)*(1-Math.exp(-dt*(pedal>this.load?21:10)))
  const load=this.load,high=clamp((c.rpm-850)/4850),coast=(1-load)*clamp((c.rpm-1400)/1000)
  const wobble=(Math.sin(t*7.61)*8+Math.sin(t*3.13)*6)*(1-clamp((c.rpm-850)/340))
  const rpm=clamp(c.rpm+wobble,740,6830)
  const balance=weights(rpm)
  const level=(.32+.155*high+.24*load-.07*coast)*(.75+.25*shift)
  set(this.motor.gain,(game.cfg.engineVolume??1)*(inside?.79:1))
  set(this.cabin.gain,inside?4.6:0)
  set(this.muffle.frequency,(inside?1670:5450)+(inside?1380:4800)*load+high*677)
  set(this.induction.frequency,253+high*436)
  set(this.induction.gain,-1.7+load*5+high*1.1)
  for(const [i,[name,base]] of layers.entries())this.loops[name](balance[i]*level,rpm/base,t,.032,.029)
  this.loops.inlet((load*.131+coast*.036)*clamp((rpm-970)/1020),rpm/2400,t,.042,.029)
  this.loops.wind((.022+k*.107)*(1-.53*seal),.82+spd*.0025,t)
  this.loops.tires(rough?0:k*(c.surface==='wet'?.179:.12),.63+k*.62,t)
  this.loops.gravel(rough?k*(c.surface==='gravel'?.29:.21):0,.74+k*.53,t)
  this.loops.skid(Math.max(0,c.slip-.23)*(rough?.046:.186)*clamp(spd/14),1.1-.27*c.slip,t)
  this.loops.rotor(d.visible?.68:0,.91*game.events.spin+game.events.dvel.length()*.008,t)
  const pos=worldToEar(d.position)
  this.pos.setPosition(pos.x,pos.y,pos.z)
  // Reuse a small fixed number of voices, with radial speed in metres/sec.
  const cars=game.events.traffic.map(a=>({a,dist:Math.hypot(a.x-c.x,a.z-c.z,a.y-c.y)}))
   .filter(o=>o.dist<68).sort((a,b)=>a.dist-b.dist).slice(0,3)
  for(const voice of this.passes){
   if(!cars.some(o=>o.a===voice.vehicle)){voice.vehicle=null;voice.lastDist=null}
  }
  for(const {a} of cars)if(!this.passes.some(v=>v.vehicle===a))this.passes.find(v=>!v.vehicle).vehicle=a
  for(const v of this.passes){
   const a=v.vehicle
   if(!a){v.hum(0,1,t);v.roll(0,1,t);continue}
   const rel=worldToEar(a.obj.position),dist=Math.max(rel.length(),1)
   const closing=clamp(((v.lastDist??dist)-dist)/dt,-55,55)
   v.lastDist=dist
   const doppler=343/(343-closing)
   const gain=clamp(1-dist/68)*Math.min(1,5.6/dist)*(1-.44*seal)
   set(v.pan.pan,clamp(rel.x/dist*1.21,-1,1),.048)
   v.hum(gain*(a.heavy?.28:.168),(.71+a.speed*.034)*(a.heavy?.74:1)*doppler,t)
   v.roll(gain*clamp(a.speed/13)*.215,(.71+.022*a.speed)*doppler,t)
  }
  if(c.crash&&this.crashed!==c){
   this.crashed=c;this.effect(this.hit,ctx.destination,.8*vol,.64,t)
  }else if(!c.crash&&(c.collision>.3||c.bump>1.17)&&t-this.last>.7){
   this.last=t;this.effect(this.hit,this.road,c.collision?.55:.24,1,t)
  }
 }
}
