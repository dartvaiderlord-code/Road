import {clamp} from './roads.js'
export const coarse=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0
const root=document.getElementById('touch')
const steering=document.getElementById('steering')
let held=new Map()
export const touch={steer:0,gas:0,brake:0,reverse:0,hand:0}
function render(){
 Object.keys(touch).forEach(k=>touch[k]=0)
 for(let {key,value} of held.values())touch[key]=value
 for(let b of root.querySelectorAll('[data-hold]'))b.classList.toggle('pressed',!!touch[b.dataset.hold])
 steering.style.setProperty('--tilt',touch.steer*106+'deg')
 for(let key of ['brake','gas'])root.querySelector('[data-hold="'+key+'"]').style.setProperty('--pressure',100*load(key)+'%')
 function load(k){return touch[k]||0}
}
export function clearTouch(){
 held.clear();render()
}
export function initTouch(action){
 root.oncontextmenu=e=>e.preventDefault()
 for(let b of root.querySelectorAll('[data-action]'))b.onclick=()=>action(b.dataset.action)
 for(let b of root.querySelectorAll('[data-hold]')){
  function move(e){
   if(!held.has(e.pointerId))return
   let state=held.get(e.pointerId),box=b.getBoundingClientRect()
   if(state.key==='steer'){
    const a=clamp((e.clientX-box.x-box.width*.5)/(box.width*.405),-1,1)
    state.value=Math.sign(a)*Math.pow(clamp((Math.abs(a)-.055)/.945),1.31)
   }else if(['brake','gas'].includes(state.key))state.value=clamp(1+(state.y-e.clientY)/(box.height*.85),0,1)
   render()
  }
  function release(e){held.delete(e.pointerId);render()}
  b.onpointerdown=e=>{
   e.preventDefault();b.setPointerCapture(e.pointerId)
   held.set(e.pointerId,{key:b.dataset.hold,y:e.clientY,value:1});move(e)
  }
  b.onpointermove=move
  b.onlostpointercapture=b.onpointercancel=b.onpointerup=release
 }
 window.addEventListener('blur',clearTouch)
 window.addEventListener('orientationchange',clearTouch)
}
