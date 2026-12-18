const {chromium}=require('playwright')
const {writeFileSync,readFileSync}=require('fs')
const assert=require('node:assert/strict')
const wd=process.env.QA_DIR||'/workspace/work/'
;(async()=>{
let browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--enable-unsafe-swiftshader']})
let report={},errors=[]
try{
let ctx=await browser.newContext({viewport:{width:1216,height:828},offline:true,acceptDownloads:true})
let p=await ctx.newPage()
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
await p.click('#options')
await p.waitForSelector('.turntable canvas',{timeout:80000})
await p.waitForTimeout(1000)
await screen('settings')
const draw=async name=>{
 await p.waitForTimeout(180)
 const url=await p.evaluate(()=>document.querySelector('.turntable canvas').toDataURL().split(',')[1])
 writeFileSync(wd+name+'.png',Buffer.from(url,'base64'))
}
await draw('panna')
let n=0
for(const colour of ['pearl','graphite','garnet','green','black','blue','silver']){
 await p.click('[data-paint='+colour+']')
 await p.locator('.turntable').press('ArrowLeft')
 await p.locator('.turntable').press('ArrowLeft')
 assert.equal(await p.evaluate(()=>test.cfg.paint),colour)
 await draw(colour)
}
assert.equal(await p.locator('button[data-paint]').count(),8)
await p.click('#f-reflections')
assert(await p.locator('#f-reflectivity').isDisabled())
await p.click('#f-reflections')
assert(!await p.locator('#f-reflectivity').isDisabled())
console.log('8 finishes and switch passed')
assert.deepEqual(errors,[])
console.log('passed')
}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)})
