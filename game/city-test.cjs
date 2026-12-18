const {chromium}=require('playwright')
const {writeFileSync,readFileSync}=require('fs')
const assert=require('node:assert/strict')
const wd=process.env.QA_DIR||'/workspace/work/'
;(async()=>{
let browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--enable-unsafe-swiftshader']})
let report={},errors=[]
try{
let ctx=await browser.newContext({viewport:{width:1024,height:576},offline:true,acceptDownloads:true})
let p=await ctx.newPage()
p.setDefaultTimeout(140000)
p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack.slice(0,600))})
p.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(-800));console.log(m.text().slice(-1400))}})
await p.evaluate(()=>location.hash='test')
await require('./offline-loader.cjs')(p,readFileSync(wd+'Террикон.html','utf-8'))
await p.waitForFunction(()=>window.test);await p.evaluate(()=>test.manual=true)
const screen=name=>p.screenshot({path:wd+name+'.png',timeout:70000})
const shot=async(name)=>{
 let raw=await p.evaluate(()=>{let g=test.game;g.draw(1/60);return g.canvas.toDataURL('image/png').split(',')[1]})
 writeFileSync(wd+name+'.png',Buffer.from(raw,'base64'));console.log(name)
}
await p.click('#options');await p.click('#close');assert(!await p.isVisible('#veil'))
await p.click('#district')
await p.waitForSelector('#generate:enabled',{timeout:30000})
await screen('mapDesktop')
await p.fill('#widthKm','2.1');await p.fill('#heightKm','1.4')
await p.waitForSelector('#generate:enabled')
await p.click('[data-mode=draw]')
let box=await p.locator('#atlas').boundingBox()
for(const [x,y] of [[.28,.22],[.72,.47],[.71,.72],[.48,.67],[.29,.5]])await p.mouse.click(box.x+x*box.width,box.y+y*box.height)
await p.waitForSelector('#generate:enabled');await screen('custom')
await p.click('#generate');await p.waitForSelector('#run:enabled')
report.custom=await p.innerText('#routeInfo');console.log(report.custom)
await p.click('#pick');await p.waitForSelector('#atlasload',{state:'hidden'})
await p.click('[data-mode=highway]');await p.waitForSelector('#generate:enabled')
await screen('route')
await p.click('#generate');await p.waitForSelector('#run:enabled')
report.highway=await p.innerText('#routeInfo');console.log(report.highway)
await p.click('#run')
await p.waitForFunction(()=>window.test.game?.car&&!document.querySelector('#hud').hidden,{},{timeout:360000})
await p.waitForTimeout(1400)
report.start=await p.evaluate(()=>{let g=test.game;return [g.roads.route.name,g.roads.route.area.trunk,g.roads.bridgeLines,g.world.tiles.size,g.events.traffic.length]})
console.log(report.start);assert.ok(report.start[1]>43000)
report.bus=await p.evaluate(()=>[...test.game.world.stops.values()].flat().length)
console.log('shelter candidates',report.bus)
assert(report.bus>0)
await shot('horlivka')
const place=async (index,back=43)=>p.evaluate(([index,back])=>{
 const g=test.game,c=g.car,l=g.roads.lines.get(0),route=g.roads.route
 let [x,y]=route.roads[0][index],[x0,y0]=route.roads[0][0]
 let n=g.roads.near((x-x0)*111320*Math.cos(y0*Math.PI/180),(y0-y)*111320)
 let b=l.pts.reduce((a,p)=>Math.abs(p.t-n.p.t+back)<Math.abs(a.t-n.p.t+back)?p:a)
 let a=Math.atan2(b.rz,b.rx)
 c.reset({y:g.roads.height(b.x,b.z)+(b.lift||0),x:b.x+1.6*b.rx,z:b.z+1.6*b.rz,a});g.follow=a
 g.events.reset();g.world.update(c.x,c.z,true,true);g.acc=0;g.clock+=1
 return [n.line.key,b.t,b.lift]
},[index,back])
await place(0,-69)
await shot('sign')
console.log('under',await place(192,-6))
await shot('under')
console.log('cross',await place(207))
await p.evaluate(()=>{let g=test.game;g.view=2;g.orbit=.5;g.tilt=.68})
await shot('bridge')
console.log('city',await place(366))
await p.evaluate(async()=>{let g=test.game;g.cfg.day=true;await g.atmosphere();g.view=0;g.orbit=.41;g.tilt=-.18;g.zoom=.3})
await shot('donetsk')
await p.evaluate(()=>{let g=test.game;g.view=1;g.orbit=g.tilt=0})
await shot('cityInside')
await p.evaluate(()=>{
 const g=test.game,ev=g.events,c=g.car
 ev.reset();ev.encounters=1
 for(let k=0;k<8*120;k++){
  ev.fly(1/120,c,true)
  const pos=ev.drone.position
  if(Math.hypot(pos.x-c.x,pos.z-c.z)<5.4)break
 }
 test.refresh()
})
await shot('droneInside')
await p.evaluate(()=>test.game.events.reset())
await p.evaluate(()=>test.panel('options'))
await p.selectOption('#f-high','ultra')
await p.click('#apply');await p.click('#resume')
report.ultra=await p.evaluate(()=>{let g=test.game;g.view=0;g.orbit=2.71;g.zoom=.41;g.tilt=-.144;g.world.update(g.car.x,g.car.z,true,true);return [g.light.shadow.mapSize.x,g.mirrorTarget.width,g.puddleTarget.width,g.world.tiles.size]})
console.log('ultra',report.ultra)
assert.equal(report.ultra[0],3072)
await shot('ultra')
await p.evaluate(()=>{
 const g=test.game,c=g.car
 g.cfg.ultra=false;g.cfg.high=false;g.resize()
 g.events.reset();g.events.tick(1/120,c,'traffic')
 let e=g.events.traffic.find(o=>!o.heavy)
 c.reset({x:e.x,z:e.z,a:e.a,y:e.y});g.follow=c.a;g.view=g.orbit=g.zoom=g.tilt=0;c.u=11
 test.manual=false
})
await p.waitForSelector('#retry',{timeout:155000})
await p.evaluate(()=>test.manual=true)
await screen('impact');assert(!await p.isVisible('#close'))
report.collision=await p.evaluate(()=>test.game.car.crash)
console.log('impact',report.collision)
assert.equal(report.collision.reason,'vehicle')
await p.keyboard.press('Escape')
assert(await p.isVisible('#retry'))
await p.click('#retry',{timeout:90000})
await p.waitForSelector('#hud',{timeout:155000})
report.retry=await p.evaluate(()=>{const g=test.game;test.refresh();return [g.car.distance,g.car.crash,g.roads.route.name]})
console.log('retry',report.retry)
assert(report.retry[0]<1&&!report.retry[1]&&report.retry[2]===report.start[0])
assert.deepEqual(errors,[])
console.log('passed')
}finally{writeFileSync(wd+'city.json',JSON.stringify(report,null,2));await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)})
