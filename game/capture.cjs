const {chromium}=require('playwright')
const fs=require('node:fs'),assert=require('node:assert/strict')
const out=process.env.QA_DIR||'./'
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true,args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
 const errors=[]
 try{
  const c=await b.newContext({offline:true,viewport:{width:960,height:540}})
  const p=await c.newPage()
  p.setDefaultTimeout(250000)
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack.slice(0,800))})
  p.on('console',m=>{if(m.type()==='error'||/Shader Error|VALIDATE_STATUS|GL_INVALID/.test(m.text())){errors.push(m.text().slice(-1100));console.error(m.text().slice(-1500))}})
  await p.evaluate(()=>location.hash='test')
  await require('./offline-loader.cjs')(p,fs.readFileSync(out+'Террикон.html','utf-8'))
  await p.waitForFunction(()=>window.test)
  await p.evaluate(()=>{test.manual=true;Object.assign(test.cfg,{seed:71,high:true,drawDistance:450,treeDetail:90,grassDistance:70,treeDistance:450,day:false,reflections:true,events:'free',hud:false,weather:'clear'})})
  await p.click('#start')
  await p.waitForFunction(()=>window.test.game?.car&&document.getElementById('home').hidden&&test.sound.ready)
  console.log('Offline launch OK')
  for(const opt of [
   {name:'sunset',view:0,day:false,weather:'clear',orbit:0},
   {name:'overcast',view:0,day:true,weather:'drizzle',orbit:-.55},
   {name:'interior',view:1,day:true,weather:'storm',orbit:0},
   {name:'economy',view:0,day:true,weather:'clear',orbit:0,low:true},
   {name:'ultra',view:0,day:false,weather:'drizzle',orbit:.6,ultra:true}
  ]){
   if(opt.low)await p.setViewportSize({width:720,height:405})
   const data=await p.evaluate(async o=>{
    const g=test.game,gl=g.ren.getContext()
    Object.assign(g.cfg,{high:!o.low,ultra:!!o.ultra,day:o.day,weather:o.weather,reflections:!o.low})
    g.view=o.view;g.orbit=o.orbit;g.clock=g.acc=0
    await g.atmosphere();g.weather.reset(g);g.resize()
    g.world.update(g.car.x,g.car.z,g.cfg.high,true)
    const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
    if(o.ultra)g.car.u=23
    g.frame(.04,{gas:1});sync()
    const before=performance.now()
    g.frame(.04,{gas:1});sync()
    const ms=performance.now()-before
    if(o.ultra&&g.film.supported&&!(g.film.end.material.uniforms.shutter.value>0))throw Error('Missing camera reprojection')
    return {image:g.canvas.toDataURL('image/jpeg',.92).split(',')[1],ms,car:[g.car.x,g.car.z],programs:g.ren.info.programs.length,err:gl.getError(),calls:g.ren.info.render.calls}
   },opt)
   const {image,...stats}=data
   console.log(opt.name,JSON.stringify(stats))
   assert.equal(stats.err,0);assert(stats.car.every(Number.isFinite));assert(image.length>6500)
   fs.writeFileSync(out+opt.name+'.jpg',Buffer.from(image,'base64'))
   assert.deepEqual(errors,[])
  }
  await p.evaluate(()=>{
   const {game:g}=test,film=g.film
   if(!film.supported)throw Error('Missing HDR path')
   const saved=g.cfg.adaptive
   g.cfg.adaptive=true
   for(let i=0;i<60;i++)film.trackBudget(g,.05)
   if(!(film.scale<1&&film.scene.width<g.canvas.width))throw Error('Resolution controller failed to reduce cost')
   for(let i=0;i<420;i++)film.trackBudget(g,1/60)
   if(Math.abs(film.scale-1)>.0001||film.scene.width!==g.canvas.width)throw Error('Resolution did not recover')
   g.cfg.adaptive=saved
   const grove=g.world.grove
   const old=[...grove.batches]
   grove.update(g.car.x,g.car.z,2,true)
   if(old.length&&old.every(b=>!grove.batches.includes(b)))throw Error('Lost all reusable tree buffers')
  })
  console.log('Dynamic resolution and tree buffer reuse OK')
  assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exit(1)})
