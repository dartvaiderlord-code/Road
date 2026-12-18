const {chromium}=require('playwright')
const {writeFileSync,readFileSync}=require('fs')
const assert=require('node:assert/strict')
const wd=process.env.QA_DIR||'./'
;(async()=>{
let browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--enable-unsafe-swiftshader']})
let report={},errors=[]
try{
let ctx=await browser.newContext({viewport:{width:640,height:360},offline:true,acceptDownloads:true})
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
await p.evaluate(()=>{Object.assign(test.cfg,{high:false,drawDistance:350,treeDetail:40,grassDistance:40,treeDistance:300,day:true,reflections:false,events:'free',hud:false,weather:'drizzle'})})
await p.click('#start')
await p.waitForFunction(()=>window.test.game?.car&&document.getElementById('home').hidden&&test.sound.ready,{},{timeout:380000})
console.log('started')
for(const high of [false,true]){
 const data=await p.evaluate(high=>{
  const g=test.game,gl=g.ren.getContext(),pixel=new Uint8Array(4)
  g.cfg.high=high;g.resize();g.car.reset(g.roads.start());g.weather.reset(g)
  g.view=1;g.clock=g.acc=0
  g.world.update(g.car.x,g.car.z,high,true)
  const sample=[]
  for(let n=0;n<5;n++){
   const start=performance.now()
   g.frame(.08,{gas:1})
   gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
   if(n>=2)sample.push(+(performance.now()-start).toFixed(1))
  }
  return {high,sample,median:sample.slice().sort((x,y)=>x-y)[1],x:g.car.x,z:g.car.z,width:g.canvas.width,height:g.canvas.height}
 },high)
 console.log(data);report[high?'high':'low']=data
}
assert.equal(report.low.z,report.high.z)
assert.deepEqual(errors,[])
writeFileSync(wd+'results.json',JSON.stringify(report,null,2))
await p.setViewportSize({width:1280,height:720})
await p.evaluate(()=>{let g=test.game;g.cfg.weather='storm';g.weather.reset(g);g.resize();g.clock=0
 for(let i=0;i<3;i++){g.clock+=.1;g.weather.update(g,.1)}})
await shot('rain')
assert.deepEqual(errors,[])
}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)})
