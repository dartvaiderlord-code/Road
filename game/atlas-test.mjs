import {unpack,choose} from './dist/district.js'
import {importRoute,Roads} from './dist/roads.js'
import {readFileSync as read} from 'node:fs'
import assert from 'node:assert/strict'
const data=unpack(...['roads.bin','dem.bin'].map(m=>new Uint8Array(read('dist/assets/'+m)).buffer),JSON.parse(read('dist/assets/towns.json')))
let checked=0,maxKm=0,capped=0,empty=0
for(let [lon,lat] of data.towns.slice(0,100))for(let side of [1000,2500,5000]){
 const selected=choose(data,{lon,lat,side})
 if(!selected){empty++;continue}
 const pkg=importRoute(JSON.stringify(selected))
 assert.ok(pkg.roads.length&&pkg.roads.length===pkg.surfaces.length)
 for(let road of pkg.roads)for(let [x,y] of road){
  assert.ok(Math.abs((x-lon)*111320*Math.cos(lat*Math.PI/180))<=side*.5+.01)
  assert.ok(Math.abs(y-lat)*111320<=side*.5+.01)
 }
 if(checked<6){
  const roads=new Roads(71,pkg),{x,z}=roads.start()
  assert.ok(roads.near(x,z).d<2)
  assert.ok(Number.isFinite(roads.height(x,z)))
 }
 if(pkg.area.capped)capped++
 maxKm=Math.max(maxKm,pkg.area.length/1000);checked++
}
console.log({towns:data.towns.length,checked,empty,capped,maxKm})
