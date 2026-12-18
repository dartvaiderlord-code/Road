import {Roads} from './dist/roads.js'
import {Car,step} from './dist/physics.js'
export const cfg={tc:true,abs:true,assist:true,power:1,spring:1,grip:1,sensitivity:1}
const road=new Roads()
let car=new Car(road,cfg)
for(let i=0;i<1200;i++){car.tick(i<720?{gas:1}:{brake:1});if(i%120===119)console.log(i,...[car.x,car.z,car.speed,car.rpm,car.pitch,car.roll].map(t=>t.toFixed(2)),car.surface)}
for(let surface of ['wet','asphalt','gravel','dirt']){
 let c=new Car({sample:()=>({surface,y:0}),start:()=>({x:0,z:0,a:0})},cfg)
 c.u=50/3.6;for(let w of c.wheels)w.omega=c.u/.29
 for(let i=0;i<1300&&c.speed>.5;i++)c.tick({brake:1})
 console.log(surface,c.distance,c.speed)
}
