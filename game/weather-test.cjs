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
await p.evaluate(()=>{Object.assign(test.cfg,{high:false,drawDistance:300,treeDetail:55,grassDistance:40,treeDistance:300,day:true,reflections:false,events:'free',hud:false,weather:'storm'})})
await p.click('#start')
await p.waitForFunction(()=>window.test.game?.car&&document.getElementById('home').hidden&&test.sound.ready,{},{timeout:380000})
console.log('started')
const pose=async (name,view,orbit,tilt,zoom,steps=0)=>{
 await p.evaluate(([view,orbit,tilt,zoom,steps])=>{
  let g=test.game;Object.assign(g,{view,orbit,tilt,zoom})
  for(let i=0;i<steps;i++){g.clock+=.1;g.weather.update(g,.1)}
  g.clock+=1/60;test.sound.update(g,.68)
 },[view,orbit,tilt,zoom,steps])
 await shot(name)
}
const state=()=>p.evaluate(()=>{const g=test.game,w=g.weather
 return [test.cfg.weather,test.cfg.wipers,w.on,w.passes,w.thunder,+w.water.toFixed(2),+w.drop.toFixed(2),w.parked?.visible,g.scene.fog.density]})
await p.evaluate(()=>{const g=test.game;g.cfg.high=true;g.resize();g.world.update(g.car.x,g.car.z,true,true)})
await pose('shower',1,0,.027,.1,2)
console.log(await state())
assert.equal((await state())[7],false)
await p.keyboard.press('v');await p.keyboard.press('v');await p.keyboard.press('v')
await pose('raindrops',1,-.38,.074,.38,93)
assert.equal((await state())[7],true)
assert.equal((await state())[4],1)
await p.keyboard.press('n')
await pose('window',1,-1.03,-.12,.06,18)
console.log(await state())
assert.equal((await state())[6],1)
await p.keyboard.press('g')
await pose('mist',0,-.17,-.12,.36,40)
assert.equal((await state())[0],'mist')
await p.keyboard.press('g');await p.keyboard.press('g')
await p.keyboard.press('l');await p.keyboard.press('l')
const park=async i=>p.evaluate(i=>{const g=test.game,p=g.roads.lines.get('0:0:0').pts[i]
 g.car.reset({x:p.x+p.rx*1.7,z:p.z+p.rz*1.7,a:Math.atan2(p.rz,p.rx)});g.follow=g.car.a;g.world.update(g.car.x,g.car.z,true,true)},i)
await park(7)
await pose('cafe',0,-1.25,-.11,-.16,40)
console.log(await state())
assert.equal((await state())[2],false)
assert.equal((await state())[5],0)
await park(11)
await pose('tractor',0,1.04,-.061,.144,2)
await p.evaluate(async()=>{let g=test.game;test.cfg.day=false;g.resize();await g.atmosphere()})
await pose('dusk',0,-1.61,-.11,.14,10)
assert.deepEqual(errors,[])
console.log('Verified rain, thunder, mist, moving blades, window and lights offline')
}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)})
