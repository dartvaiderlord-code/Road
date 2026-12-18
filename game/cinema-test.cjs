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
assert.equal(await slider('drawDistance',400),'400 м')
assert.equal(await slider('treeDistance',100),'100 м')
assert.equal(await slider('treeDetail',180),'180 м')
assert.match(await p.textContent('#foliageInfo'),/3D до 100 м/)
assert.equal(await slider('treeDetail',90),'90 м')
assert.equal(await slider('treeDistance',350),'350 м')
assert.equal(await slider('grassDistance',50),'50 м')
assert.equal(await slider('glassReflection',1.25),'125%')
await screen('settings')
await p.selectOption('#f-events','free')
await p.selectOption('#f-high','true')
await p.selectOption('#f-day','true')
await p.uncheck('#f-reflections')
await p.uncheck('#f-hud')
await p.click('#apply')
await p.click('#start')
await p.waitForFunction(()=>window.test.game?.car&&document.getElementById('home').hidden&&test.sound.ready,{},{timeout:380000})
console.log('started')
const pose=async (name,view,orbit,tilt,zoom,step=1)=>{
 await p.evaluate(([view,orbit,tilt,zoom,step])=>{let g=test.game;Object.assign(g,{view,orbit,tilt,zoom});g.clock+=step;test.sound.update(g,.68)},[view,orbit,tilt,zoom,step])
 await shot(name)
}
const inspect=()=>p.evaluate(()=>{
 let g=test.game,w=g.world
 return {trees:w.treeDistance,detail:w.grove.r,grass:w.verge.range.value,grassCells:w.verge.cells.size,volumes:w.grove.batches.reduce((a,b)=>a+b.count,0),plants:w.harvest.batches.map(m=>m.count),lots:[...g.roads.plots.values()].map(l=>l.kind),windows:g.glazing.meshes.length,slider:g.glazing.amount.value,light:g.glazing.state.entry.value.toArray(),landmarks:[...g.roads.plots.values()].map(l=>[l.kind,g.roads.sample(l.x,l.z).surface])}
})
await pose('day',1,0,0,0)
report.day=await inspect();console.log(report.day)
assert.equal(report.day.trees,350)
assert.equal(report.day.grass,50)
assert.equal(report.day.detail,90)
assert.equal(report.day.slider,1.25)
assert(report.day.lots.includes('fuel')&&report.day.lots.includes('mill')&&report.day.plants.length)
const glass=async()=>p.evaluate(()=>{
 const g=test.game
 return g.glazing.panes.map(({target:m,last})=>{
  const a=new Uint8Array(m.width*m.height*4)
  g.ren.readRenderTargetPixels(m,0,0,m.width,m.height,a)
  let count=0,max=0
  for(let j=0;j<a.length;j+=4){
   max=Math.max(max,a[j],a[j+1],a[j+2]);if(a[j+3]&&a[j]+a[j+1]+a[j+2]>3)count++
  }
  return {last,max,count}
 })
})
report.front=await glass()
console.log('pane',report.front)
assert(report.front[0].count>900)
await p.evaluate(()=>test.cfg.glassReflection=0)
await pose('off',1,0,0,0,0)
assert.notEqual(readFileSync(wd+'day.png').compare(readFileSync(wd+'off.png')),0)
await p.evaluate(async()=>{let g=test.game;test.cfg.glassReflection=1;test.cfg.day=false;await g.atmosphere()})
await pose('sun',1,0,0,0)
await pose('passenger',1,.915,-.116,.37)
report.side=await glass()
assert(report.side[2].count>200)
await pose('dash',1,.12,-.341,1.18)
await pose('outside',0,.23,-.063,.16)
async function move(k) {
 await p.evaluate(k=>{const g=test.game,p=g.roads.lines.get('0:0:0').pts[k]
 g.car.reset({x:p.x+p.rx*1.7,z:p.z+p.rz*1.7,a:Math.atan2(p.rz,p.rx)});g.follow=g.car.a;g.world.update(g.car.x,g.car.z,true,true)},k)
}
await move(38)
await pose('fuel',0,.88,-.093,.14)
await pose('mill',0,-1.03,-.12,.33)
await move(44)
await pose('forecourt',1,1.38,.086,.04)
await p.evaluate(()=>{let g=test.game;g.car.reset({x:6.23,z:-24,a:0});g.follow=0;g.world.update(6.23,-24,true,true)})
await pose('field',0,1.61,-.028,.45)
await p.evaluate(()=>{
 const g=test.game
 g.car.reset(g.roads.start());g.follow=0
 Object.assign(g.cfg,{treeDistance:100,treeDetail:20,grassDistance:15,high:false,ultra:false})
 g.resize();g.world.update(g.car.x,g.car.z,g.cfg.high,true)
})
await pose('low',1,0,0,0)
report.low=await inspect();console.log('low',report.low)
assert(report.low.volumes<report.day.volumes&&report.low.grassCells<report.day.grassCells)
assert.equal(report.low.trees,100)
await p.evaluate(()=>{
 const g=test.game
 Object.assign(g.cfg,{treeDistance:1000,treeDetail:120,grassDistance:60,high:true,ultra:true,reflections:true})
 g.resize();g.world.update(g.car.x,g.car.z,g.cfg.high,true)
})
await pose('ultra',0,.31,-.081,.37)
report.ultra=await inspect();console.log('ultra',report.ultra)
assert.equal(report.ultra.trees,400)
assert(report.ultra.volumes>report.day.volumes)
await pose('ultraInside',1,.2,-.064,.4)
report.errors=errors
writeFileSync(wd+'check.json',JSON.stringify(report,null,2))
assert.deepEqual(errors,[])
}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)})
