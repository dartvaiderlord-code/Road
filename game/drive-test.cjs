const {chromium}=require('playwright')
const {writeFileSync,readFileSync}=require('fs')
const wd=process.env.QA_DIR||'/workspace/work/'
;(async()=>{
let browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--enable-unsafe-swiftshader']})
let report={},errors=[]
try{
let ctx=await browser.newContext({viewport:{width:1280,height:720},offline:true,acceptDownloads:true})
let p=await ctx.newPage()
p.on('pageerror',e=>{errors.push(e.message);console.log('error',e.stack.slice(0,1200))});p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300));if(m.type()!=='warning'||m.text().includes('shader'))console.log(m.type(),m.text().slice(-1800))})
async function load(path){
 await p.evaluate(()=>location.hash='test'); await require('./offline-loader.cjs')(p,readFileSync(path,'utf-8'))
 await p.waitForFunction(()=>window.test,{},{timeout:20000})
 await p.evaluate(()=>{test.manual=true})
}
await load(wd+'Террикон.html')
await p.click('#start')
await p.waitForFunction(()=>window.test.game?.car&&!document.querySelector('#hud').hidden,{},{timeout:95000})
console.log('start')
await p.waitForTimeout(1500)
async function shot(name){
 const data=await p.evaluate(()=>{
  let g=test.game;g.draw(1/60);return g.canvas.toDataURL('image/png').split(',')[1]
 })
 writeFileSync(wd+name+'.png',Buffer.from(data,'base64'))
 console.log(name)
}
report.start=await p.evaluate(()=>{
 let g=test.game,gl=g.ren.getContext(),e=gl.getExtension('WEBGL_debug_renderer_info')
 let car=g.car
 return {renderer:gl.getParameter(e.UNMASKED_RENDERER_WEBGL),surface:car.surface,traffic:g.events.traffic.length,drone:g.events.drone.visible}
})
console.log(report.start)
await p.evaluate(()=>{let g=test.game;g.orbit=.51;g.tilt=-.235})
await shot('wet');await p.evaluate(()=>{let g=test.game;g.orbit=2.49;g.tilt=-.19;g.zoom=.62});await shot('front')
await p.evaluate(()=>{let g=test.game;g.view=1;g.zoom=0;g.orbit=0;g.tilt=0;for(let i=0;i<17;i++){for(let j=0;j<24;j++){g.car.tick({gas:1});g.events.tick(1/120,g.car,g.cfg.events)}g.clock+=.2}})
console.log('speed',await p.evaluate(()=>test.game.car.speed))
await shot('inside')
await p.evaluate(async()=>{let g=test.game;g.view=0;g.cfg.day=true;await g.atmosphere()})
await shot('cloudy')
report.dynamics=await p.evaluate(()=>{
 const g=test.game,c=g.car, r=g.roads,Car=c.constructor
 let result={before:[c.x,c.z,c.speed]}
 const junction=()=>JSON.stringify([r.lines.get('0:0:1').pts,r.lines.get('0:1:0').pts,r.lines.get('0:0:0').pts])
 let a=junction()
 for(let i=0;i<250;i++)c.tick({brake:1})
 result.afterBrake=c.speed
 for(let i=0;i<1600&&c.z<=.1;i++)c.tick(c.a<3.05?{gas:.55,steer:1}:{gas:1})
 result.return=[c.x,c.z,c.a*180/Math.PI,c.speed]
 r.stream(4500,-2840);result.eviction=!r.lines.has('0:0:1')
 r.stream(0,0);result.regenerated=a===junction()
 result.stop50={}
 for(const surface of ['wet','asphalt','gravel','dirt']){
  let car=new Car({sample:()=>({surface,y:0}),start:()=>({x:0,z:0,a:0})},g.cfg)
  car.u=50/3.6;car.wheels.forEach(w=>w.omega=car.u/.29)
  for(let i=0;i<1300&&car.speed>.5;i++)car.tick({brake:1})
  result.stop50[surface]=car.distance
 }
 c.reset(r.start())
 for(let i=0;i<2880;i++){
  const heading=c.z<-77?Math.PI/2:0
  c.tick({gas:c.speed<16?1:0,steer:Math.max(-1,Math.min(1,(heading-c.a)*2)),brake:c.speed>17?.25:0})
 }
 result.turnOff=[c.x,c.z,c.surface,r.near(c.x,c.z).line.key,r.near(c.x,c.z).d]
 const pts=r.lines.get('0:0:1').pts
 let p=pts[33];c.reset({x:p.x,z:p.z,a:Math.atan2(p.rz,p.rx)});g.follow=c.a
 result.dirtTurn=c.surface
 return result
})
console.log(report.dynamics)
report.flight=await p.evaluate(()=>{
 const g=test.game,ev=g.events,car=g.car
 const states=new Set()
 let max=0
 for(let k=0;k<120*43;k++){
  ev.fly(1/120,car,true)
  if(ev.drone.visible){
   states.add(ev.state);max=Math.max(max,ev.dvel.length())
   if(!Number.isFinite(ev.drone.position.x+ev.drone.position.y+ev.drone.position.z))throw Error('invalid position')
  }
 }
 if(car.crash)car.reset(g.roads.start())
 ev.tick(1/120,car,'free')
 return {states:[...states],max,free:!ev.drone.visible&&!ev.traffic.length}
})
console.log('flight',report.flight)
await shot('field')
await p.evaluate(()=>test.home())
await p.click('#real');await p.waitForSelector('#packages option',{state:'attached'})
await p.click('#run')
await p.waitForFunction(()=>window.test.game?.roads?.route&&!document.querySelector('#hud').hidden,{},{timeout:90000})
await p.waitForTimeout(1500)
await shot('real')
report.real=await p.evaluate(()=>{let g=test.game;return [g.roads.route.name,g.roads.lines.size,g.car.x,g.car.z,g.car.y]})
console.log(report.real)
await p.setViewportSize({width:960,height:540})
for(let high of [false,true]){
 let bench=await p.evaluate(async high=>{
  let g=test.game,c=g.car;g.cfg.high=high;g.resize();g.cfg.events='free';g.events.reset()
  g.world.update(c.x,c.z,high,true)
  const gl=g.ren.getContext(),a=new Uint8Array(4),result=[]
  function sync(){gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,a)}
  g.draw(1/60);sync()
  g.clock=0;g.acc=0;c.reset(g.roads.start());g.follow=c.a
  for(let i=0;i<12;i++){
   let t=performance.now();g.frame(.12,{gas:1});test.refresh();sync()
   if(i>=2)result.push(performance.now()-t)
  }
  const sorted=result.slice().sort((a,b)=>a-b)
  return {high,ms:result,median:(sorted[4]+sorted[5])/2,tri:g.ren.info.render.triangles,width:g.canvas.width,height:g.canvas.height}
 },high)
 console.log('benchmark',bench)
 report[high?'high':'low']=bench
}
await p.evaluate(()=>test.home());await p.click('#real')
const dl=p.waitForEvent('download',{timeout:60000})
await p.click('#offline')
await (await dl).saveAs(wd+'drive-save.html')
await p.close();p=await ctx.newPage();await load(wd+'drive-save.html')
await p.click('#real');await p.click('#run')
await p.waitForFunction(()=>window.test.game?.roads?.route&&!document.querySelector('#hud').hidden,{},{timeout:90000})
report.offline=await p.evaluate(()=>{let g=test.game;return [g.roads.route.name,g.roads.lines.size,g.car.x,g.car.z,g.car.y]})
console.log('offline',report.offline)
 const assert=require('node:assert/strict')
 assert.deepEqual(report.real,report.offline)
 assert.equal(report.dynamics.regenerated,true)
 assert.equal(report.dynamics.eviction,true)
 assert.equal(report.dynamics.turnOff[2],'dirt')
 assert.equal(report.dynamics.turnOff[3],'0:0:1')
 assert.ok(Math.abs(report.dynamics.return[2]-180)<6)
 assert.equal(report.dynamics.afterBrake,0)
 assert.ok(report.dynamics.stop50.wet<report.dynamics.stop50.dirt)
 assert.ok(report.start.traffic>0&&report.start.drone)
 assert.equal(report.flight.free,true);assert.ok(report.flight.max<20);assert.deepEqual(errors,[])
 console.log('passed')
}finally{writeFileSync(wd+'metrics.json',JSON.stringify(report,null,2));await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)})
