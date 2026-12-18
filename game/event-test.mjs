import {Roads} from './dist/roads.js'
import {Events} from './dist/actors.js'
import {step} from './dist/physics.js'
import {strict as assert} from 'node:assert'
import * as T from './dist/lib/three.module.min.js'
const roads=new Roads(71)
const events=new Events(new T.Scene(),{roads,solids:()=>[],tile:()=>null},new T.Group())
for(const speed of [0,32,55,80]){
 for(const dodge of [false,true]){
  let hit=0
  for(let run=0;run<10;run++){
   const car={x:1.75,z:0,a:0,speed,u:speed/3.6,distance:0}
   events.reset();events.encounters=1
   for(let i=0;i<600;i++){
    car.z-=step*car.u
    if(dodge&&i<118)car.x+=.035
    car.y=roads.height(car.x,car.z)+.055
    events.fly(step,car,true)
    if(car.crash){hit++;break}
    if(events.state===3)break
   }
  }
  console.log({speed,dodge,hit})
  assert.equal(hit,dodge?0:10)
 }
}
events.reset()
const car={x:1.75,z:0,a:0,speed:0,u:0,distance:0,y:roads.height(1.75,0)}
let states=new Set()
for(let n=0;n<24000;n++){
 events.fly(step,car,true)
 states.add(events.state)
 if(car.crash)car.crash=null
}
assert.equal(states.size,6)
console.log('all six game states exercised')
