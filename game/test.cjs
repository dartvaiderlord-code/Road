const {chromium}=require('playwright')
const {writeFileSync}=require('fs')
const wd=process.env.QA_DIR||'/workspace/work/'
;(async()=>{
let browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--enable-unsafe-swiftshader']})
try{
let ctx=await browser.newContext({viewport:{width:1366,height:768},offline:true,acceptDownloads:true})
let p=await ctx.newPage()
p.on('pageerror',e=>console.log('error',e.stack.slice(0,1200)));p.on('console',m=>{if(m.type()!=='warning'||m.text().includes('shader'))console.log(m.type(),m.text().slice(-1800))})
await p.evaluate(()=>location.hash='test'); await require('./offline-loader.cjs')(p,require('fs').readFileSync(wd+'Террикон.html','utf-8'))
await p.waitForFunction(()=>window.test,{},{timeout:20000})
await p.evaluate(()=>document.fonts.ready)
await p.screenshot({path:wd+'home.jpg',quality:90})
await p.click('#start')
await p.waitForFunction(()=>window.test.game?.car&&!document.querySelector('#hud').hidden,{},{timeout:60000})
console.log('ready',await p.evaluate(()=>[test.game.ren.info.render,test.game.car.surface]))
await p.screenshot({path:wd+'play.jpg',quality:93,timeout:60000})
await p.keyboard.press('c')
await p.screenshot({path:wd+'cabin.jpg',quality:92,timeout:60000})
await p.keyboard.press('Escape')
console.log('finish')
}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)})
