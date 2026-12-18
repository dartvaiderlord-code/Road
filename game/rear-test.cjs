const {chromium}=require('playwright')
const {writeFileSync,readFileSync}=require('fs')
const assert=require('node:assert/strict')
const wd=process.env.QA_DIR||'/workspace/work/'
;(async()=>{
let browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--enable-unsafe-swiftshader']})
let report={},errors=[]
try{
let ctx=await browser.newContext({viewport:{width:1152,height:648},offline:true,acceptDownloads:true})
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
await p.waitForSelector('.turntable canvas',{timeout:150000})
assert.equal(await p.inputValue('#f-rims'),'grey')
for (const id of ['silver','graphite','grey']){
 await p.selectOption('#f-rims',id)
 assert.equal(await p.evaluate(()=>test.cfg.rims),id)
 await p.waitForTimeout(500)
 await p.evaluate(()=>document.querySelector('.turntable canvas').toDataURL()).then(data=>writeFileSync(wd+'menu-'+id+'.png',Buffer.from(data.split(',')[1],'base64')))
}
await screen('garage')
await p.selectOption('#f-high','ultra')
await p.uncheck('#f-hud')
await p.click('#apply')
await p.click('#start')
await p.waitForFunction(()=>window.test.game?.car&&document.getElementById('home').hidden,{},{timeout:330000})
console.log('started',await p.evaluate(()=>{let g=test.game;return [g.film.supported,g.film.scene?.samples,g.canvas.width,g.canvas.height,g.ren.info.programs.length]}))
const angle=async(name,a,tilt,zoom)=>{
 await p.evaluate(([a,t,z])=>{let g=test.game;g.orbit=a;g.tilt=t;g.zoom=z;g.clock+=1},[a,tilt,zoom])
 await shot(name)
}
const inspect=async id=>{
 const res=await p.evaluate(key=>{
  let g=test.game;g.cfg.rims=key;g.applyRims(key)
  return g.wheels.map(w=>{
   const vent=w.children.find(m=>m.material?.name==='Stamped vents')
   return [vent.geometry.index.count/3,vent.scale.x,vent.material.color.getHexString()]
  })
 },id)
 const [count,hex]=({grey:[6144,'92928c'],silver:[6720,'d1d4d7'],graphite:[6912,'56595b']})[id]
 console.log(id,res)
 assert.deepEqual(res,[0,1,2,3].map(i=>[count,id==='grey'||i%2?1:-1,hex]))
}
for (const id of ['silver','graphite','grey'])await inspect(id)
await angle('sun6',.72,-.16,.65)
await p.evaluate(async()=>{let g=test.game;g.cfg.day=true;await g.atmosphere()})
await angle('tail6',0,-.169,.94)
await angle('day6',.89,-.103,.8)
await angle('side6',-1.42,-.19,.67)
await p.evaluate(()=>{let g=test.game;g.orbit=0;g.tilt=0;g.zoom=0;g.view=1;g.clock+=1})
await shot('inside6')
await p.evaluate(()=>{let g=test.game;g.view=0;g.orbit=-1.52;g.car.reset({x:-2,z:-25,a:0});g.follow=0;g.zoom=-.15;g.tilt=-.09;g.clock+=1;g.world.update(g.car.x,g.car.z,true,true)})
await shot('yard6')
assert.deepEqual(errors,[])
console.log('passed')
}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)})
