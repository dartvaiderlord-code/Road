const {chromium}=require('playwright')
const {writeFileSync,readFileSync}=require('fs')
const assert=require('node:assert/strict')
const wd=process.env.QA_DIR||'./'
;(async()=>{
let browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--enable-unsafe-swiftshader']})
let report={},errors=[]
try{
let ctx=await browser.newContext({viewport:{width:1366,height:768},offline:true,acceptDownloads:true})
let p=await ctx.newPage()
p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack.slice(0,600))})
p.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(-800));console.log(m.text().slice(-1400))}})
await p.evaluate(()=>location.hash='test')
await require('./offline-loader.cjs')(p,readFileSync(wd+'Террикон.html','utf-8'))
await p.waitForFunction(()=>window.test);await p.evaluate(()=>test.manual=true)
const screen=name=>p.screenshot({path:wd+name+'.png',timeout:180000})
const shot=async(name)=>{
 let raw=await p.evaluate(()=>{let g=test.game;g.draw(1/60);return g.canvas.toDataURL('image/png').split(',')[1]})
 writeFileSync(wd+name+'.png',Buffer.from(raw,'base64'));console.log(name)
}
p.setDefaultTimeout(155000)
await p.click('#options')
await p.waitForSelector('.turntable canvas')
const slider=async(key,v)=>p.locator('#f-'+key).evaluate((el,v)=>{
 if(el.type!=='range')throw Error('Missing range '+el.id)
 el.value=String(v)
 el.dispatchEvent(new Event('input',{bubbles:true}))
 el.scrollIntoView({block:'center'})
 return el.previousElementSibling.textContent
},v)
assert.equal(await slider('drawDistance',1000),'1000 м')
assert.equal(await slider('engineVolume',.85),'85%')
await screen('settings')
assert.equal(await slider('drawDistance',250),'250 м')
await p.selectOption('#f-events','traffic')
await p.selectOption('#f-high','true')
await p.selectOption('#f-day','true')
await p.uncheck('#f-reflections')
await p.uncheck('#f-hud')
await p.click('#apply')
await p.click('#start')
await p.waitForFunction(()=>window.test.game?.car&&document.getElementById('home').hidden&&test.sound.ready,{},{timeout:380000})
console.log('started')
const pose=async (name,view,orbit,tilt,zoom)=>{
 await p.evaluate(([view,orbit,tilt,zoom])=>{let g=test.game;Object.assign(g,{view,orbit,tilt,zoom});g.clock+=1;test.sound.update(g,.68)},[view,orbit,tilt,zoom])
 await shot(name)
}
const inspect=()=>p.evaluate(()=>{
 let g=test.game,w=g.world
 return {radius:w.distance,tiles:w.tiles.size,visible:[...w.tiles.values()].filter(t=>t.visible).length,fog:g.scene.fog.density,trees:w.grove.r,grass:w.verge.range.value,lines:g.roads.lines.size}
})
report.near=await inspect()
console.log('near',report.near)
report.cars=await p.evaluate(()=>{
 let g=test.game
 return g.events.traffic.map(a=>[a.estate?'wagon':a.heavy?'truck':'sedan',a.wheels.length,a.brakes.length,Math.round(a.x),Math.round(a.z)])
})
console.log('traffic',report.cars)
assert(report.cars.some(([k,w,b])=>k==='wagon'&&w===4&&b))
assert(report.cars.some(([k,w,b])=>k==='truck'&&w===6&&b))
report.market=await p.evaluate(()=>test.game.world.tile(10,-33).userData.lots.filter(t=>t.kind==='market'))
console.log('stall',report.market)
assert.equal(report.market.length,1)
await pose('dash',1,.065,-.331,1.66)
await p.evaluate(()=>{const g=test.game;g.car.distance=635.3;g.car.steer=.21})
await pose('corner',1,.27,-.34,1.07)
await p.evaluate(()=>{const g=test.game;g.car.steer=0;g.car.distance=0})
await pose('front',0,2.77,-.155,1.04)
await p.evaluate(()=>{const g=test.game;g.car.reset({x:1.75,z:-28,a:0});g.world.update(g.car.x,g.car.z,true,true)})
await pose('shop',0,.965,.017,-.29)
await p.evaluate(()=>{const g=test.game;g.car.reset(g.roads.start());g.events.reset();g.events.inited=false;g.cfg.events='traffic'
 for(let i=0;i<190;i++)g.events.tick(1/120,g.car,'traffic')
 console.log(g.events.traffic.map(a=>[a.x,a.z]))
})
await pose('traffic',0,-.116,-.052,.08)
await p.evaluate(()=>{const g=test.game;g.events.reset();g.cfg.events='free';g.car.reset(g.roads.start());g.world.update(g.car.x,g.car.z,true,true);g.car.distance=0})
await p.evaluate(()=>{
 const g=test.game
 g.view=1
 g.mirrors.quality({ultra:true})
 g.probeCars=[]
 for(const [i,x,z] of [[1,-2,15],[2,1.66,18],[4,5.63,15]]){
  const a=g.events.models[i]
  g.probeCars.push(a);g.scene.add(a);a.position.set(x,g.roads.height(x,z)+.07,z)
 }
})
for (let [name,orbit,tilt,zoom] of [['cabin',0,0,0],['left',-.63,-.04,1],['right',1,.022,1]]){
 await p.evaluate(([a,t,z])=>{let g=test.game;g.orbit=a;g.tilt=t;g.zoom=z;g.clock+=1},[orbit,tilt,zoom]);await shot(name)
 const data=await p.evaluate(()=>{
  let g=test.game
  return g.mirrors.items.map(({side,target:m,last})=>{
   const a=new Uint8Array(m.width*m.height*4),can=document.createElement('canvas'),ctx=can.getContext('2d')
   can.width=m.width;can.height=m.height;g.ren.readRenderTargetPixels(m,0,0,m.width,m.height,a)
   let temp=new Uint8ClampedArray(a)
   for(let j=0;j<a.length;j+=4){
    for(let k=0;k<3;k++)temp[a.length-j-4+k]=Math.round(255*Math.pow(a[j+k]/255,1/2.2))
    temp[a.length-j-1]=255
   }
   ctx.putImageData(new ImageData(temp,m.width,m.height),0,0)
   return [last,can.toDataURL().split(',')[1]]
  })
 })
 data.forEach(([last,raw],i)=>{if(last>=0)writeFileSync(wd+'mirror'+i+'.png',Buffer.from(raw,'base64'))})
 console.log(name,data.map(a=>a[0]))
}

assert.notEqual(readFileSync(wd+'mirror1.png').compare(readFileSync(wd+'mirror2.png')),0)
await p.evaluate(()=>{
 const g=test.game
 for(let a of g.probeCars)g.scene.remove(a)
 Object.assign(g.cfg,{drawDistance:1000})
 g.resize();g.world.update(g.car.x,g.car.z,g.cfg.high,true)
})
report.far=await inspect()
console.log('far',report.far)
assert(report.far.visible>report.near.visible*4)
assert(report.far.lines>report.near.lines&&report.far.trees===report.near.trees&&report.far.grass===report.near.grass)
assert(report.far.fog<report.near.fog)
await pose('far',2,-.12,.1,-.28)
await p.evaluate(()=>{const g=test.game;g.cfg.drawDistance=250;g.resize();g.world.update(g.car.x,g.car.z,g.cfg.high,true)})
report.returned=await inspect()
for(const k of ['radius','visible','lines','trees','grass','fog'])assert.equal(report.near[k],report.returned[k])
await pose('near',2,-.12,.1,-.28)
report.errors=errors
writeFileSync(wd+'check.json',JSON.stringify(report,null,2))
console.log('completed')
assert.deepEqual(errors,[])
}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)})
