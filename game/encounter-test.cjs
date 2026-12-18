const {chromium}=require('playwright')
const {writeFileSync,readFileSync}=require('fs')
const assert=require('node:assert/strict')
const wd=process.env.QA_DIR||'./'
;(async()=>{
let browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--enable-unsafe-swiftshader']})
let report={},errors=[]
try{
let ctx=await browser.newContext({viewport:{width:1250,height:704},offline:true,acceptDownloads:true})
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
await p.evaluate(()=>Object.assign(test.cfg,{high:true,drawDistance:300,day:true,reflections:false,events:'traffic',hud:false}))
await p.click('#start')
await p.waitForFunction(()=>window.test.game?.car&&document.getElementById('home').hidden&&test.sound.ready,{},{timeout:380000})
console.log('started')
const pose=async (name,view,orbit,tilt,zoom)=>{
 await p.evaluate(([view,orbit,tilt,zoom])=>{let g=test.game;Object.assign(g,{view,orbit,tilt,zoom});g.clock+=1;test.sound.update(g,.68)},[view,orbit,tilt,zoom])
 await shot(name)
}
// Check that the first approaching vehicle starts in the opposing lane
// and travels to the player under its own traffic model.
const spawn=await p.evaluate(()=>{
 const g=test.game,a=g.events.traffic.find(a=>a.estate&&a.x<0&&a.z<-46)
 if(!a)throw Error('Missing oncoming wagon')
 const car=g.car
 car.reset({x:1.75,z:-28,a:0})
 g.world.update(car.x,car.z,g.cfg.high,true)
 const z=a.z
 for(let i=0;i<240;i++)g.events.tick(1/120,car,'traffic')
 g.clock+=2
 test.sound.update(g,.68)
 return {start:z,now:a.z,wheels:a.wheels.map(w=>w.rotation.x),crash:!!car.crash}
})
assert(spawn.start<-46&&spawn.now>spawn.start+15&&!spawn.crash)
assert(spawn.wheels.length===4&&spawn.wheels.every(a=>a!==0))
console.log('oncoming',spawn)
await pose('market',0,.965,.017,-.29)
await p.evaluate(()=>{
 const g=test.game
 for(let i=0;i<75;i++)g.events.tick(1/120,g.car,'traffic')
 g.clock+=75/120
})
await pose('encounter',0,-.254,-.051,.105)
await p.evaluate(()=>{
 const g=test.game
 g.car.reset(g.roads.start())
 g.events.reset()
 g.cfg.events='free'
 g.world.update(g.car.x,g.car.z,g.cfg.high,true)
})
await pose('climate',1,.523,-.424,1.34)
await pose('door',1,-1.13,-.41,.63)
assert.deepEqual(errors,[])
console.log('completed')
}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)})
