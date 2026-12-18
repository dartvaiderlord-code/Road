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
export function weights(rpm,out=new Array(layers.length)){
 out.fill(0)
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
// Skip repeated AudioParam automation while idling or using fixed settings.
// Only the last target is retained. OfflineAudioContext still gets every change.
const targets=new WeakMap()
function glide(p,value,time,tau){
 if(targets.get(p)===value)return
 targets.set(p,value);p.setTargetAtTime(value,time,tau)
}
function voice(ctx,buffer,bus,when,rate=1,offset=0){
 const g=ctx.createGain(),s=ctx.createBufferSource()
 s.buffer=buffer;s.loop=true;s.playbackRate.value=rate;g.gain.value=0
 s.connect(g).connect(bus);s.start(when,offset*buffer.duration)
 return (gain,rate,t,fade=.055,slew=.038)=>{
  glide(g.gain,gain,t,fade)
  glide(s.playbackRate,rate,t,slew)
 }
}
function panTo(ctx,output,x){
 const p=ctx.createStereoPanner()
 p.pan.value=x;p.connect(output)
 return p
}
// Two short, non-recursive reflections off the cabin walls. Delays remain
// fixed while the send fades with the camera and window position.
function interior(ctx,source,destination){
 const send=ctx.createGain(),dull=filter(ctx,'lowpass',3080,-3)
 send.gain.value=0;source.connect(send).connect(dull)
 for(const [ms,x] of [[4.7,-.69],[8.9,.78]]){
  const tap=ctx.createDelay(.02)
  tap.delayTime.value=ms*.001
  dull.connect(tap).connect(panTo(ctx,destination,x))
 }
 return send
}
// Pre-render mechanical transients once. The exhaust decay is a short
// train of irregular pressure pulses, the suspension a single rubber stop.
function impulse(ctx,exhaust){
 const sr=ctx.sampleRate,b=ctx.createBuffer(1,Math.floor(sr*(exhaust?.27:.16)),sr)
 const a=b.getChannelData(0),starts=exhaust?[0,.029,.075,.142]:[0,.038]
 let seed=8127
 for(let j=0;j<starts.length;j++){
  const first=Math.floor(starts[j]*sr)
  let n=0
  for(let i=first;i<a.length;i++){
   const x=(i-first)/sr,pi2=2*Math.PI
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   n+=(seed/2147483648-1-n)*(exhaust?.24:.12)
   const phase=pi2*((exhaust?89:57)*x+.52*(1-Math.exp(-x*105)))
   const snap=n*Math.exp(-x*110)
   const body=Math.sin(phase)+.28*Math.sin(phase*2.15)
   a[i]+=(body*Math.exp(-x*(exhaust?64:39))*.6+snap)*Math.min(1,x*930)*(.66**j)
  }
 }
 return b
}
// Surface split by axle side. Physics uses newtons and metres/sec, HUD speed
// is km/h. Unloaded wheels are silent, even while the engine is still pulling.
function tread(wheels,side,fallback){
 let paved=0,wet=0,loose=0,mud=0,travel=0,spin=0
 for(let i=side;i<4;i+=2){
  const wheel=wheels?.[i],surface=wheel?.surface??fallback
  const contact=clamp((wheel?.force??2650)/(i<2?3027:2270),0,1.8)*.5
  if(surface==='wet')wet+=contact
  else if(surface==='gravel')loose+=contact
  else if(surface==='dirt')mud+=contact
  else paved+=contact
  travel+=Math.abs(wheel?.dy??0)*contact
  spin+=Math.abs(wheel?.omega??0)*.29*contact
 }
 return {paved,wet,loose,mud,travel,spin,weight:paved+wet+loose+mud}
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
  const road=this.road=filter(ctx,'lowpass',14000,-3)
  const motorBus=this.motor=ctx.createGain()
  const induction=this.induction=filter(ctx,'peaking',435,1.08)
  const resonator=this.cabin=filter(ctx,'peaking',126,1.33)
  const muffle=this.muffle=filter(ctx,'lowpass',12800,-3)
  // The main engine, resonant tailpipe and airbox have separate positions.
  // All three share the engine volume, window filter and cabin reflections.
  const engine=this.engine=ctx.createGain()
  const tail=this.tail=filter(ctx,'bandpass',118,.83)
  const exhaust=this.exhaust=ctx.createGain()
  const intake=this.intake=filter(ctx,'highpass',245,-3)
  this.blockPan=panTo(ctx,motorBus,0)
  this.tailPan=panTo(ctx,motorBus,0)
  this.intakePan=panTo(ctx,motorBus,0)
  engine.connect(induction).connect(this.blockPan)
  engine.connect(tail).connect(exhaust).connect(this.tailPan)
  intake.connect(this.intakePan)
  motorBus.connect(resonator).connect(muffle).connect(master)
  this.reflections=interior(ctx,muffle,master)
  road.connect(master)
  this.ambience=ctx.createGain();this.ambience.connect(road)
  for(const name of outdoors)loops[name]=voice(ctx,buffers[name],this.ambience,start)
  this.lightning=panTo(ctx,this.ambience,0)
  for(const [name,base] of layers)loops[name]=voice(ctx,buffers[name],engine,start,850/base)
  loops.inlet=voice(ctx,buffers.inlet,intake,start,850/2400)
  this.lift=impulse(ctx,true);this.stop=impulse(ctx,false)
  this.windPan=panTo(ctx,road,0)
  const gust=this.gust=filter(ctx,'lowpass',3000,-3)
  gust.connect(this.windPan)
  loops.wind=voice(ctx,buffers.wind,gust,start)
  const spray=filter(ctx,'highpass',1280,-3)
  spray.connect(road)
  loops.spray=voice(ctx,buffers.rain,spray,start,1,.43)
  this.axles=[0,1].map(side=>{
   const pan=panTo(ctx,road,side?.45:-.45)
   const texture=filter(ctx,'lowpass',7500,-2.5)
   texture.connect(pan)
   return {pan,texture,
    tires:voice(ctx,buffers.tires,texture,start,1,side*.37),
    gravel:voice(ctx,buffers.gravel,texture,start,1,side*.59)}
  })
  this.skidPan=panTo(ctx,road,0)
  loops.skid=voice(ctx,buffers.skid,this.skidPan,start)
  const p=this.pos=ctx.createPanner();p.panningModel='HRTF';p.refDistance=4;p.rolloffFactor=1.28;p.connect(road)
  loops.rotor=voice(ctx,buffers.rotor,p,start)
  this.passes=[0,1,2].map((_,i)=>{
   const pan=ctx.createStereoPanner()
   pan.connect(road)
   return {pan,hum:voice(ctx,buffers.pull,pan,start+.071*i),roll:voice(ctx,buffers.tires,pan,start+.11*i)}
  })
  this.balance=new Array(layers.length);this.near=[null,null,null]
  this.ready=true;this.last=-1;this.shiftAt=-1;this.previous=0
 }
 mute(){if(this.ctx)glide(this.out.gain,0,this.ctx.currentTime,.046)}
 effect(buffer,destination,gain,rate,t){
  const ctx=this.ctx,s=ctx.createBufferSource(),g=ctx.createGain()
  s.buffer=buffer;g.gain.value=gain;s.playbackRate.value=rate;s.connect(g).connect(destination)
  s.start(t)
 }
 update(game,vol,time){
  if(!this.ready)return
  const ctx=this.ctx,t=time??ctx.currentTime,c=game.car,d=game.events.drone,spd=c.speed
  const k=clamp(spd/70),inside=game.view===1
  const dt=clamp(t-this.previous,.001,.12)
  this.previous=t
  const view=game.camera,inv=view.quaternion.clone().invert()
  const worldToEar=v=>v.clone().sub(view.position).applyQuaternion(inv)
  const set=(p,v,tau=.076)=>glide(p,v,t,tau)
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
  if(this.car!==c){this.load=0;this.shiftAt=-1;this.car=c;this.lastLift=-1;this.lastStop=-1;this.lastBump=0}
  this.gear=c.gear
  const shift=clamp((t-this.shiftAt)/.155)
  const pedal=c.throttle*shift*(c.rpm>6550?.14:1)
  const oldLoad=this.load
  this.load+=(pedal-oldLoad)*(1-Math.exp(-dt*(pedal>oldLoad?21:10)))
  const load=this.load,high=clamp((c.rpm-850)/4850),coast=(1-load)*clamp((c.rpm-1400)/1000)
  const wobble=(Math.sin(t*7.61)*8+Math.sin(t*3.13)*6)*(1-clamp((c.rpm-850)/340))
  const rpm=clamp(c.rpm+wobble,740,6830)
  const balance=weights(rpm,this.balance)
  const angle=(game.orbit??0)+(inside?0:(game.follow??c.a??0)-(c.a??0))
  const front=inside?.6:(1-Math.cos(angle))*.5
  const side=Math.sin(angle),far=game.view===2
  const level=(.29+.15*high+.22*load-.068*coast)*(.71+.29*shift)
  set(this.motor.gain,(game.cfg.engineVolume??1)*(inside?.77:far?.79:1))
  set(this.blockPan.pan,inside?.08:.19*side)
  set(this.intakePan.pan,inside?.21:.35*side)
  set(this.tailPan.pan,inside?-.09:-.27*side)
  set(this.cabin.gain,inside?2.45+1.5*seal:0)
  set(this.reflections.gain,inside?.052+.044*seal:0)
  set(this.muffle.frequency,(inside?1750+1750*(1-seal):far?4300:5550)+(inside?1300:4020)*load+high*720)
  set(this.induction.frequency,232+high*473)
  set(this.induction.gain,-1.7+load*4.9+high*.9)
  set(this.tail.frequency,95+high*57)
  set(this.exhaust.gain,(.14+.24*load+.15*coast)*(1-.68*front))
  for(let i=0;i<layers.length;i++){
   const [name,base]=layers[i]
   this.loops[name](balance[i]*level,rpm/base,t,.032,.029)
  }
  this.loops.inlet((load*.15+coast*.036)*(.85+.6*front)*clamp((rpm-970)/1020),rpm/2400,t,.042,.029)
  // A single, quiet exhaust burble on a fast lift. Normal shifts and
  // repeated touches of the pedal never spawn a run of overlapping pops.
  if(!pedal&&oldLoad>.56&&shift===1&&rpm>2710&&t-this.lastLift>.55){
   this.lastLift=t
   this.effect(this.lift,this.tailPan,.096*high*oldLoad*(1-.59*front),.82+.42*high,t)
  }

  const left=tread(c.wheels,0,c.surface),right=tread(c.wheels,1,c.surface)
  const wet=(left.wet+right.wet)*.5
  const gravel=(left.loose+right.loose+left.mud+right.mud)*.5
  const contact=(left.weight+right.weight)*.5
  const speed=spd/3.6,roll=clamp(speed/4.5)*Math.sqrt(clamp(speed/34))
  const airspeed=clamp(speed/48),open=inside?1-seal:0
  const gust=1+.09*Math.sin(3.13*t)+.06*Math.sin(7.7*t)
  set(this.gust.frequency,1600+4100*airspeed+2100*open,.15)
  set(this.windPan.pan,-.61*open)
  this.loops.wind((.012+.19*airspeed**1.55)*gust*(1-.58*seal+.41*open),.81+.47*airspeed,t,.11)
  const wetness=clamp(w?.pavement??w?.water??0)
  this.loops.spray(roll*wet*(.043+.122*wetness)*(1-.32*seal),.86+.44*airspeed,t,.085)
  const spread=(inside?.59:far?.23:.39)*Math.cos(angle)
  for(let i=0;i<2;i++){
   const a=this.axles[i],s=i?right:left
   const tireSpeed=s.weight>.01?s.spin/s.weight:0
   const rolling=clamp((speed*.74+tireSpeed*.26)/39)
   const ripples=clamp(s.travel*5+(c.bump??0)*.24)
   set(a.pan.pan,i?spread:-spread)
   set(a.texture.frequency,clamp(2800+4500*rolling+s.wet*1590-s.mud*1850,810,11000))
   a.tires(.71*roll*(s.paved*.14+s.wet*.201)*(1+.18*ripples),.64+.68*rolling,t,.049)
   a.gravel(.71*roll*(s.loose*.31+s.mud*.232)*(1+.23*ripples),.76+.49*rolling-.16*s.mud,t,.041)
  }
  const drift=clamp((c.slip-.145)/.855)
  const skid=clamp(Math.max(spd,3.6*(left.spin+right.spin)*.5)/15)*drift
  set(this.skidPan.pan,clamp((right.weight-left.weight)*.38,-.55,.55)*Math.cos(angle))
  this.loops.skid(skid*contact*clamp(.19-.131*gravel-.047*wet,.04,.2),1.12-.25*drift+.08*airspeed,t,.028)
  const bump=c.bump??0
  if(bump>.54&&bump>this.lastBump+.2&&t-this.lastStop>.17&&spd>4){
   this.lastStop=t
   const hit=left.travel>right.travel?0:1
   this.effect(this.stop,this.axles[hit].pan,clamp((bump-.3)*.116,.028,.208),.85+.22*contact,t)
  }
  this.lastBump=bump
  if(d.visible){
   const pos=worldToEar(d.position),dist=pos.length()
   const closing=clamp(((this.droneDist??dist)-dist)/dt,-35,35)
   this.droneDist=dist
   this.loops.rotor(.68,(.91*game.events.spin+game.events.dvel.length()*.008)*343/(343-closing),t)
   this.pos.setPosition(pos.x,pos.y,pos.z)
  }else{this.droneDist=null;this.loops.rotor(0,1,t)}
  // Three nearest vehicles in one pass, no per-frame sort or map objects.
  const cars=this.near
  let d0=68**2,d1=d0,d2=d0
  cars.fill(null)
  for(const a of game.events.traffic){
   const d=(a.x-c.x)**2+(a.z-c.z)**2+(a.y-c.y)**2
   if(d<d0){d2=d1;d1=d0;d0=d;cars[2]=cars[1];cars[1]=cars[0];cars[0]=a}
   else if(d<d1){d2=d1;d1=d;cars[2]=cars[1];cars[1]=a}
   else if(d<d2){d2=d;cars[2]=a}
  }
  for(const voice of this.passes){
   if(!cars.includes(voice.vehicle)){voice.vehicle=null;voice.lastDist=null}
  }
  for(const a of cars)if(a&&!this.passes.some(v=>v.vehicle===a))this.passes.find(v=>!v.vehicle).vehicle=a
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
