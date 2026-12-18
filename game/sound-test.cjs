const {chromium}=require('playwright')
const {readFileSync,writeFileSync,readdirSync}=require('fs')
const assert=require('node:assert/strict')
;(async()=>{
 const {Car}=await import('./dist/physics.js')
 const cfg={assist:true,sensitivity:1,power:1,grip:1,spring:1,tc:true,abs:true,engineVolume:1}
 const c=new Car({start:()=>({x:0,z:0,a:0}),sample:()=>({y:0,surface:'wet'})},cfg)
 const frames=[]
 for(let i=0;i<60*15;i++){
  const t=i/60,gas=t>1.3&&t<9.5?1:0,brake=t>=10.2&&t<14.4?1:0
  for(let j=0;j<2;j++)c.tick({gas,brake})
  if(i%60===0)console.log(t,c.gear,Math.round(c.speed),Math.round(c.rpm))
  frames.push({...c,roads:null,wheels:[],speed:c.speed})
 }
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true})
 try{
  const p=await browser.newPage({offline:true})
  const assets={}
  for(let path of readdirSync('dist/assets').filter(s=>/\.(mp3|wav)$/.test(s)))assets[path]='data:audio/'+(path.endsWith('.wav')?'wav':'mpeg')+';base64,'+readFileSync('dist/assets/'+path).toString('base64')
  await p.addScriptTag({content:'const url=name=>('+JSON.stringify(assets)+')[name];'+readFileSync('dist/audio.js','utf8').replace('export function','function').replace('export class Sound','window.Sound=class')})
  const sample=await p.evaluate(async frames=>{
   const vector={x:1,y:0,z:0,clone(){return this},invert(){return this},sub(){return this},applyQuaternion(){return this}}
   const camera={position:vector,quaternion:vector},events={traffic:[],drone:{visible:false,position:vector},spin:1,dvel:{length:()=>0}}
   const ctx=new OfflineAudioContext(2,frames.length*800,48000),s=new Sound()
   await s.start(ctx)
   const car={}
   frames.forEach((f,i)=>s.update({car:Object.assign(car,f),view:i>60*6.4?1:0,camera,events,cfg:f.cfg},.93,i/60))
   const buffer=(await ctx.startRendering()).getChannelData(0)
   if(!buffer.every(Number.isFinite))throw Error('Non-finite audio')
   const shorts=Int16Array.from(buffer,v=>Math.round(Math.max(-1,Math.min(1,v))*32767))
   let raw='';const u=new Uint8Array(shorts.buffer)
   for(let i=0;i<u.length;i+=2048)raw+=String.fromCharCode(...u.subarray(i,i+2048))
   return btoa(raw)
  },frames)
  const pcm=Buffer.from(sample,'base64')
  assert(pcm.length===15*48000*2)
  let peak=0
  for(let j=0;j<15;j++){
   let rms=0
   for(let i=j*48000;i<(j+1)*48000;i++){let x=pcm.readInt16LE(i*2)/32768;rms+=x*x;peak=Math.max(peak,Math.abs(x))}
   assert(rms>0);console.log(j,Math.round(10*Math.log10(rms/48000)),'dBFS')
  }
  assert(peak<1);console.log('peak',peak)
  writeFileSync((process.env.QA_DIR||'')+'sample.pcm',pcm)
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)})
