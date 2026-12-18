const {chromium}=require('playwright')
const {writeFileSync,readFileSync}=require('fs')
const assert=require('node:assert/strict')
const wd=process.env.QA_DIR||'./'
;(async()=>{
let browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--enable-unsafe-swiftshader']})
let report={},errors=[]
try{
let ctx=await browser.newContext({viewport:{width:960,height:540},offline:true,acceptDownloads:true})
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
await p.click('#maxView')
const sliders=()=>p.evaluate(()=>[test.cfg.drawDistance,test.cfg.treeDistance,test.cfg.treeDetail,test.cfg.grassDistance])
assert.deepEqual(await sliders(),[4000,4000,1000,600])
await screen('ranges')
await p.click('#wideView')
assert.deepEqual(await sliders(),[2000,2000,300,250])
await p.click('#maxView')
await p.click('#apply')
await p.evaluate(()=>Object.assign(test.cfg,{high:false,day:true,reflections:false,events:'free',hud:false,weather:'clear'}))
await p.click('#start')
await p.waitForFunction(()=>window.test.game?.car&&document.getElementById('home').hidden,{},{timeout:320000})
console.log('started')
async function inspect(){
 let data=await p.evaluate(()=>{
  const g=test.game,w=g.world
  let outer=0,standing=0,grass=0,flower=0
  for(const a of w.horizon.tiles.values()){
   const p=a.children[1]?.geometry.attributes.position
   if(!p)continue
   for(let j=0;j<p.count;j+=8){let d=Math.hypot(p.getX(j),p.getZ(j));if(d>1100&&d<=w.treeDistance)outer=Math.max(d,outer)}
  }
  for(const b of w.grove.batches)for(let k=0;k<b.count;k++){
   let t=b.instanceMatrix.array
   standing=Math.max(standing,Math.hypot(t[k*16+12],t[k*16+14]))
  }
  for(const a of w.meadow.cells.values())for(const b of a.children)for(let k=0;k<b.count;k++){
   let t=b.instanceMatrix.array,d=Math.hypot(t[k*16+12],t[k*16+14])
   if(d<=w.grassDistance){grass=Math.max(grass,d);flower++}
  }
  return {outer,standing,grass,flower,horizon:w.horizon.tiles.size,core:w.tiles.size,geo:g.ren.info.memory.geometries,draws:g.ren.info.render.calls,tris:g.ren.info.render.triangles}
 })
 console.log(data);return data
}
report.far=await inspect()
assert(report.far.outer>3800&&report.far.standing>940&&report.far.grass>577)
await p.evaluate(()=>{let g=test.game;g.view=2;g.tilt=.115;g.zoom=-.55;g.orbit=.21})
await shot('max')
await p.evaluate(()=>{let g=test.game; Object.assign(g.cfg,{drawDistance:350,treeDistance:300,treeDetail:40,grassDistance:25});g.resize();g.world.update(g.car.x,g.car.z,false,true)})
await shot('min')
report.near=await inspect()
const birds=await p.evaluate(()=>{
 const g=test.game,w=g.rooks
 g.car.reset({x:-2.1,z:-28,a:-.84})
 g.follow=g.car.a;g.view=0;g.orbit=.06;g.tilt=-.083;g.zoom=.16
 g.world.update(g.car.x,g.car.z,false,true)
 w.update(g)
 const before=w.mesh.instanceMatrix.array[13],n=w.mesh.count
 g.clock+=.68;w.update(g)
 return {n,lift:w.mesh.instanceMatrix.array[13]-before}
})
console.log('birds',birds)
assert(birds.n>=3&&birds.lift>1)
await shot('flock')
assert(report.near.outer===0&&report.near.standing<=42&&report.near.grass<=25)
assert.deepEqual(errors,[])
writeFileSync(wd+'results.json',JSON.stringify(report,null,2))
}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)})
