import {weatherOptions,wipeOptions,lampOptions} from './weather.js'
import {palette,picker,rims} from './garage.js'
import {featureAtlas} from './features.js'
import {coarse,initTouch,clearTouch,touch} from './touch.js'
import {districtPicker} from './district.js'
import {Game} from './game.js'
import {Sound} from './audio.js'
import {importRoute,clamp} from './roads.js'
import {pack} from './pack.js'
const $=id=>document.getElementById(id)
const defaults={weather:'cycle',wipers:'auto',lights:'auto',openWindow:false,headMotion:.55,natureVolume:1,fabric:'greige',grassDistance:coarse?20:180,treeDetail:coarse?40:170,treeDistance:coarse?300:1400,glassReflection:1,drawDistance:coarse?350:1400,engineVolume:1,rims:'grey',paint:'panna',reflections:!coarse,reflectivity:1,hud:true,sensitivity:1,assist:true,tc:true,abs:true,grip:1,power:1,spring:1,touch:coarse,ultra:false,high:!coarse,volume:.68,mute:false,lens:true,shutter:.6,adaptive:true,events:'all',day:false,seed:71}
function savedData(k){try{return localStorage.getItem(k)}catch{return null}}
let cfg={...defaults,...JSON.parse(savedData('terrikon-settings')||'{}'),...window.offline?.config}
if(coarse&&window.offline?.config)cfg.touch=true
cfg.drawDistance=clamp(Math.round(Number(cfg.drawDistance)/50)*50||defaults.drawDistance,250,4000)
for(const [name,min,max,step] of [['grassDistance',10,600,5],['treeDetail',20,1000,10],['treeDistance',100,4000,50],['glassReflection',0,2,.05]]){
 const v=Number(cfg[name])
 cfg[name]=Number.isFinite(v)?clamp(Math.round(v/step)*step,min,max):defaults[name]
}
let game,active=false,sound=new Sound(),page='',selection=0,route=null,example=null,keys={},last=0,timer,drag=null,mode='endless'
initTouch(action)
let selectedDistrict=null,removeMap=null
const buttons=[...$('choices').children]
const store=()=>{try{localStorage.setItem('terrikon-settings',JSON.stringify(cfg))}catch{}}
function showToast(msg,duration=3800){
 clearTimeout(timer);$('toast').hidden=false;$('toast').textContent=msg;timer=setTimeout(()=>$('toast').hidden=true,duration)
}
function select(i){
 selection=(i+buttons.length)%buttons.length
 buttons.forEach((b,j)=>b.classList.toggle('chosen',j===selection))
}
function icons(){
 document.body.classList.toggle('touchscreen',!!cfg.touch)
 $('mute').querySelector('use').setAttribute('href',cfg.mute?'#quiet':'#sound')
 $('weather').querySelector('use').setAttribute('href',cfg.day?'#cloud':'#sunset')
 $('weather').querySelector('span').textContent=cfg.day?'Пасмурный день':'Мокрый закат'
}
buttons.forEach((b,i)=>{b.onmouseenter=b.onfocus=()=>select(i)})
$('start').onclick=()=>start(null)
$('district').onclick=()=>panel('district')
$('real').onclick=()=>panel('real')
$('help').onclick=()=>panel('help')
$('options').onclick=()=>panel('options')
$('mute').onclick=()=>{cfg.mute=!cfg.mute;icons();store()}
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{showToast(coarse?'Браузер не поддерживает полный экран. Поверните устройство горизонтально.':'Нажмите F11 для полноэкранного режима')}}
$('weather').onclick=()=>{cfg.day=!cfg.day;icons();store()}
$('close').onclick=close
$('veil').onclick=e=>{if(e.target===$('veil'))close()}
icons()
function updateHud(){
 $('touch').hidden=!cfg.touch||!active
 $('touch').classList.toggle('clean',!cfg.hud)
 $('hud').hidden=!cfg.hud||!active
 $('glass').hidden=!cfg.lens||!active
 $('routeTitle').textContent=mode==='real'?game.roads.route.name:'Бесконечная поездка'
}
function resume(){
 $('veil').hidden=true;page=''
 active=true;keys={};last=performance.now();game.resize();updateHud()
 if(game.cfg.day!==game.currentLight){game.currentLight=cfg.day;game.atmosphere()}
}
function close(){
 if(page==='crash')return
 removeMap?.();removeMap=null
 if(!$('home').hidden){page='';$('veil').hidden=true}
 else if(page==='pause')resume()
 else panel('pause')
}
function home(){
 $('touch').hidden=true;clearTouch();drag=null
 page='';active=false;sound.mute();$('home').hidden=false;$('veil').hidden=true;$('hud').hidden=true;$('glass').hidden=true
}
async function start(pkg){
 if(!$('busy').hidden)return
 $('busy').hidden=false;$('busy').querySelector('span').textContent='Загрузка дороги'
 sound.start().catch(()=>showToast('Не удалось загрузить звук'))
 try{
  await new Promise(resolve=>setTimeout(resolve,80))
  let geo=null
  if(pkg?.area||pkg?.source&&pkg.source===example?.source){
   const [index,furniture]=await Promise.all([featureAtlas(),fetch(url('furniture.json')).then(r=>r.json())])
   geo={index,furniture}
  }
  if(!game){game=new Game();await game.init($('screen'),cfg,pkg,geo)}
  else{await game.atmosphere();game.load(pkg,geo)}
  await game.world.ready
  mode=pkg?'real':'endless'
  game.currentLight=cfg.day;game.frame(1/60,{})
  $('home').hidden=true;resume()
 }catch(e){console.error(e);game=null;home();showToast('Не удалось начать поездку. Проверьте WebGL 2. '+e.message,9000)}
 finally{$('busy').hidden=true}
}
const row=(text,right)=>'<div class="row"><span>'+text+'</span><span>'+right+'</span></div>'
const button=(id,label,primary=false)=>'<button id="'+id+'" class="'+(primary?'action':'')+'">'+label+'</button>'
const display=(name,v)=>['drawDistance','treeDistance','treeDetail','grassDistance'].includes(name)?v+' м':Math.round(v*100)+'%'
function field(name,text,a,b,step){
 let v=name==='high'&&cfg.ultra?'ultra':cfg[name],type=Array.isArray(a)?'select':typeof v==='boolean'?'checkbox':a===undefined?'number':'range'
 let control=type==='select'?'<select id="f-'+name+'">'+a.map(([k,t])=>'<option value="'+k+'" '+(String(v)===String(k)?'selected':'')+'>'+t+'</option>').join('')+'</select>':
 (type==='range'?'<output>'+display(name,v)+'</output>':'')+'<input id="f-'+name+'" type="'+type+'" '+(type==='checkbox'?(v?'checked':''):'min="'+(a||0)+'" max="'+(b||999999)+'" step="'+(step||1)+'" value="'+v+'"')+'>'
 return '<label class="row">'+text+control+'</label>'
}
function panel(id){
 if(!$('busy').hidden)return
 if(removeMap){removeMap();removeMap=null}
 $('veil').classList.toggle('ended',id==='crash')
 $('close').hidden=id==='crash'
 $('veil').classList.toggle('on-map',id==='district')
 $('touch').hidden=true;clearTouch();drag=null
 page=id;active=false;sound.mute();keys={}
 $('veil').hidden=false
 const box=$('page')
 $('heading').textContent=({crash:'Поездка завершена',options:'Настройки',help:'Управление',pause:'Пауза',district:'Выбрать район',real:'Реальный маршрут',source:'Источники'})[id]
 if(id==='crash'){
  $('hud').hidden=true
  const c=game.car.crash
  box.innerHTML='<h3>'+({vehicle:'Столкновение с машиной',heavy:'Столкновение с тяжёлой техникой',drone:'Столкновение с дроном'})[c.reason]+'</h3>'+row('Пройдено',(c.distance/1000).toFixed(2).replace('.',',')+' км')+row('Скорость при ударе',c.speed+' км/ч')+button('retry','Начать заново',true)+button('exit','Главное меню')
  $('retry').onclick=()=>{game.restart();resume()}
  $('exit').onclick=home
 }else if(id==='district'){
  removeMap=districtPicker(box,pkg=>{
   selectedDistrict=pkg
   try{localStorage.setItem('terrikon-track',JSON.stringify(pkg))}catch{}
   panel('real')
  },showToast)
 }else if(id==='pause'){
  box.innerHTML=button('resume','Продолжить',true)+button('hudSwitch', cfg.hud?'Скрыть интерфейс':'Показать интерфейс')+button('reset','Вернуть машину на дорогу')+button('opts','Настройки')+button('controls','Управление')+button('exit','Главное меню')
  $('hudSwitch').onclick=()=>{cfg.hud=!cfg.hud;store();resume()};$('resume').onclick=resume;$('reset').onclick=()=>{game.rescue();resume()};$('opts').onclick=()=>panel('options');$('controls').onclick=()=>panel('help');$('exit').onclick=home
 }else if(id==='help'){
  box.innerHTML='<h3>Телефон</h3><p>Проведите по рулю влево или вправо. Для резкого поворота нажмите на край руля. Удерживайте педаль и потяните палец вниз, чтобы ослабить нажатие. Зажмите R для заднего хода. Проводите по дороге, чтобы осмотреться. Дважды коснитесь дороги в центре экрана, чтобы скрыть или вернуть интерфейс. Зоны руля и педалей работают и без значков.</p><h3>Клавиатура и мышь</h3>'+[
   ['Газ и тормоз','W / S или ↑ / ↓'],['Руление','A / D или ← / →'],['Задний ход','Удерживайте R'],['Ручник','Пробел'],['Сменить камеру','C'],['Осмотреться','Зажмите кнопку мыши'],['Расстояние до машины','Колесо мыши'],['Вернуть на дорогу','F'],['Скрыть или вернуть интерфейс','H'],['Снимок без интерфейса','P'],['Погода','G'],['Дворники','V'],['Ближний свет','L'],['Окно водителя','N'],['Звук','M'],['Пауза','Esc']
  ].map(p=>row(...p)).join('')+'<h3>Геймпад</h3><p>Левый стик управляет рулём. RT и LT отвечают за газ и тормоз. Удерживайте B для заднего хода, A для ручника. Y меняет камеру, X возвращает на дорогу, Start открывает паузу, Back переключает интерфейс.</p>'+button('src','Источники и лицензии')
  $('src').onclick=()=>panel('source')
 }else if(id==='source'){
  box.innerHTML='<p>Модель Daewoo Lanos, физика и окружение созданы для игры. Заставка и текстуры растений и фасадов созданы с помощью генерации изображений.</p><p><a target="_blank" href="'+url('credits.txt')+'">Графика, код и шрифты</a></p><p><a target="_blank" href="'+url('audio.txt')+'">Звуки Freesound и OpenGameArt · CC BY 3.0 и CC0</a></p><p><a target="_blank" href="'+url('source.txt')+'">OpenStreetMap и SRTM</a></p>'
  if(window.offline)box.querySelectorAll('a').forEach((a,i)=>a.download=['credits','audio','source'][i]+'.txt')
 }else if(id==='options'){
  box.innerHTML=palette()+field('rims','Штампованные диски',rims)+field('fabric','Ткань салона',[['greige','Серо-бежевая'],['grey','Серая']])+field('reflections','Отражения на краске')+field('reflectivity','Сила отражений',.15,1.8,.05)+'<h3>Поездка</h3>'+field('events','Участники',[['all','Трафик и дроны'],['traffic','Только трафик'],['free','Свободная езда']])+'<p>Столкновение с транспортом завершает поездку. В свободной езде дорога пуста.</p>'+field('seed','Зерно следующей поездки')+
  '<h3>Daewoo Lanos</h3>'+field('touch','Сенсорное управление')+field('sensitivity','Чувствительность руля',.3,1.8,.05)+field('grip','Сцепление шин',.6,1.4,.05)+field('power','Мощность двигателя',.65,1.65,.05)+field('spring','Жёсткость подвески',.55,1.7,.05)+field('assist','Стабилизация и помощь рулём')+field('abs','Антиблокировочная система')+field('tc','Контроль пробуксовки')+
  '<h3>Атмосфера</h3>'+field('weather','Погода',weatherOptions)+field('wipers','Дворники',wipeOptions)+field('lights','Ближний свет',lampOptions)+field('openWindow','Опустить стекло водителя')+field('headMotion','Движение головы',0,1,.05)+field('natureVolume','Звуки природы',0,1.5,.05)+'<p>В режиме переменной погоды дождь приходит и уходит за несколько минут. В салоне откройте окно, чтобы лучше слышать дорогу и ветер.</p>'+
  '<h3>Изображение и звук</h3>'+field('hud','Показывать интерфейс')+'<p>Нажмите H или дважды коснитесь дороги на телефоне. Руль и педали работают и без значков.</p>'+field('high','Графика',[['ultra','Ультра'],[true,'Высокая'],[false,'Экономичная']])+field('drawDistance','Дальность прорисовки',250,4000,50)+field('treeDistance','Деревья и посадки',100,4000,50)+field('treeDetail','Объёмные кроны и кусты',20,1000,10)+field('grassDistance','Трава и цветы',10,600,5)+'<p id="foliageInfo"></p>'+field('glassReflection','Отражения на стёклах в салоне',0,2,.05)+field('day','Освещение',[[false,'Мокрый закат'],[true,'Пасмурный день']])+field('lens','Виньетка, блики и вспышки грозы')+field('shutter','Размытие в движении',0,1,.05)+field('adaptive','Динамическое разрешение')+'<p>На высокой и ультраграфике разрешение 3D-сцены может временно снижаться при падении частоты кадров. Интерфейс остаётся чётким.</p>'+field('volume','Громкость',.01,1,.01)+field('engineVolume','Двигатель',0,1.5,.05)+field('mute','Без звука')+button('apply','Готово',true)+button('defaults','По умолчанию')
  $('foliageInfo').insertAdjacentHTML('afterend','<div class="rangeSet"><button id="balancedView">Обычная</button><button id="wideView">Панорама</button><button id="maxView">Максимум</button></div>')
  for(const [id,values] of [['balancedView',coarse?[350,300,40,20]:[600,600,90,50]],['wideView',[2000,2000,300,250]],['maxView',[4000,4000,1000,600]]]){
   $(id).dataset.radii=values.join(',')
   $(id).onclick=()=>['drawDistance','treeDistance','treeDetail','grassDistance'].forEach((name,i)=>{
    const slider=$('f-'+name);slider.value=values[i];slider.oninput()
   })
  }
  const updateStudio=picker(box,cfg,game,store)
  function refreshPaint(){
   $('f-reflectivity').disabled=!cfg.reflections
   $('f-reflectivity').closest('label').style.opacity=cfg.reflections?1:.42
   updateStudio()
  }
  function ranges(){
   for(const id of ['balancedView','wideView','maxView'])$(id).classList.toggle('picked',[cfg.drawDistance,cfg.treeDistance,cfg.treeDetail,cfg.grassDistance].join(',')===$(id).dataset.radii)
   const trees=Math.min(cfg.treeDistance,cfg.drawDistance),near=Math.min(cfg.treeDetail,trees)
   $('foliageInfo').textContent='Кроны в 3D до '+near+' м, дальние деревья до '+trees+' м, трава до '+Math.min(cfg.grassDistance,cfg.drawDistance)+' м. Вдали геометрия проще. Общая дальность ограничивает все три радиуса.'
  }
  refreshPaint();ranges()
  box.querySelectorAll('select,input').forEach(e=>{
   const name=e.id.slice(2)
   e.oninput=()=>{
    if(e.type==='checkbox')cfg[name]=e.checked
    else if(name==='high'){cfg.high=e.value!=='false';cfg.ultra=e.value==='ultra'}
    else if(name==='events'||name==='rims'||name==='fabric'||['weather','wipers','lights'].includes(name))cfg[name]=e.value
    else if(e.type==='select-one')cfg[name]=e.value==='true'
    else {cfg[name]=clamp(+e.value,+e.min,+e.max);if(e.type==='range')e.previousElementSibling.textContent=display(name,+e.value)}
    if(name==='reflections'||name==='reflectivity'||name==='rims'||name==='fabric')refreshPaint()
    ranges();icons();store()
   }
  })
  $('defaults').onclick=()=>{Object.assign(cfg,defaults);store();icons();panel('options')};$('apply').onclick=close
 }else if(id==='real'){
  box.innerHTML='<h3>Пакет дорог</h3><select class="wide" id="packages" aria-label="Маршрут"></select><p id="routeInfo"></p>'+button('run','Начать поездку',true)+button('pick','Выбрать район на карте')+button('import','Открыть GPX или JSON')+'<input hidden type="file" id="file" accept=".gpx,.json">'+button('save','Скачать пакет маршрута')+button('offline','Скачать игру для офлайн-езды')+'<p>Офлайн-версия включает игру и выбранный маршрут в одном HTML-файле. Откройте его на ПК и выберите «Реальный маршрут».</p>'
  $('pick').onclick=()=>panel('district')
  let items=[]
  const list=$('packages')
  function refresh(){
   route=items[list.selectedIndex]||items[0]
   const builtin=route===example||route.source===example?.source
   if(route.area){
    const c=route.area.counts
    const summary=c?' В архиве отмечены здания ('+Number(c.buildings)+'), дворовые проезды, ограды и парковки ('+Number(c.yards)+'), зелёные зоны ('+Number(c.woods)+') и водные объекты ('+Number(c.lakes)+').':''
    $('routeInfo').innerHTML=(route.area.trunk?'Основной путь 43,5 км. Дорога на мини-карте выделена оранжевым. ':'')+'Всего '+(route.area.length/1000).toFixed(1).replace('.',',')+' км дорог.'+summary+(route.area.capped?' В пакет поместилась только часть дорог.':'')+' Архив неполный. Рельеф сглажен, фасады, высоты мостов и часть знаков реконструированы. Для игры, без навигации.<br><br><a href="https://www.openstreetmap.org/copyright" target="_blank">© OpenStreetMap contributors · 2014 · ODbL</a>'
    return
   }
   $('routeInfo').innerHTML=builtin?'Основной путь 4,48 км, с ответвлениями 19,42 км. Высоты SRTM от 62 до 125 м на главной дороге. Использованы архивные контуры зданий и растительности. Покрытия, фасады и недостающие высоты реконструированы. Для игры, без навигации.<br><br><a href="https://www.openstreetmap.org/copyright" target="_blank">© OpenStreetMap contributors · 2014 · ODbL</a>':'Геометрия из файла. Использованы заданные высоты, где они есть. Остальной рельеф, окружение и покрытия реконструированы.'
  }
  function insert(pkg){
   items.push(pkg);list.add(new Option(pkg.name,String(items.length-1)));list.selectedIndex=items.length-1;refresh()
  }
  list.onchange=refresh
  $('run').disabled=true
  ;(async()=>{
   example??=await (await fetch(url('example.json'))).json()
   if(page!=='real')return
   insert(example)
   let saved=window.offline?.route?.area?window.offline.route:JSON.parse(savedData('terrikon-track')||'null')||window.offline?.route
   if(saved&&saved.name!==example.name)insert(saved)
   if(window.offline?.route&&window.offline.route.name!==example.name&&window.offline.route.name!==saved?.name)insert(window.offline.route)
   if(selectedDistrict){if(!items.find(o=>o.name===selectedDistrict.name))insert(selectedDistrict);else{list.selectedIndex=items.findIndex(o=>o.name===selectedDistrict.name);items[list.selectedIndex]=selectedDistrict;refresh()}selectedDistrict=null}
   $('run').disabled=false
  })()
  $('import').onclick=()=>$('file').click()
  $('file').onchange=async e=>{
   let f=e.target.files[0];if(!f)return
   try{
    if(f.size>16e6)throw Error('Размер файла превышает 16 МБ')
    let track=importRoute(await f.text(),f.name)
    insert(track)
    try{localStorage.setItem('terrikon-track',JSON.stringify(track))}catch{showToast('Для повторного запуска скачайте пакет')}
   }catch(err){showToast(err.message)}
  }
  $('run').onclick=()=>start(route)
  $('save').onclick=()=>download(new Blob([JSON.stringify(route)],{type:'application/json'}),'Террикон — '+route.name+'.json')
  $('offline').onclick=offline
 }
 document.querySelector('.panel').scrollTop=0
}
async function offline(){
 $('busy').querySelector('span').textContent='Сохранение игры';$('busy').hidden=false
 try{
  let paths=window.offline?[]:await (await fetch('list.json')).json()
  let html
  if(window.offline){
   const code=document.documentElement.outerHTML
   const payload={...window.offline,route,config:cfg}
   const root=new DOMParser().parseFromString(code,'text/html')
   root.getElementById('busy').hidden=true;root.getElementById('veil').hidden=true
   root.getElementById('page').innerHTML=''
   let e=Array.from(root.scripts).at(-1)
   e.textContent='window.offline='+JSON.stringify(payload).replaceAll('<','\\u003c')+e.textContent.slice(e.textContent.lastIndexOf(';(function boot'))
   html='<!doctype html>'+root.documentElement.outerHTML
  }else html=await pack(async path=>{
   const res=await fetch(path)
   if(!res.ok)throw Error(path)
   return new Uint8Array(await res.arrayBuffer())
  },paths,route,cfg)
  download(new Blob([html],{type:'text/html'}),'Террикон — '+route.name+'.html')
 }catch(e){console.error(e);showToast('Не удалось сохранить файл. '+e.message)}
 finally{$('busy').hidden=true}
}
function download(blob,name){
 const link=document.createElement('a');link.download=name;link.href=URL.createObjectURL(blob);link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
function action(code){
 if(!$('busy').hidden)return
 if(page==='crash'&&code==='Enter'){$('retry').click();return}
 if(code==='Escape'){if(active)panel('pause');else if(page)close();return}
 if(page)return
 if(!active){
  if(['ArrowDown','KeyS'].includes(code))select(selection+1)
  if(['ArrowUp','KeyW'].includes(code))select(selection-1)
  if(code==='Enter')buttons[selection].click()
  return
 }
 if(code==='KeyC'){game.view=(game.view+1)%3;game.orbit=0;game.tilt=0;game.zoom=0}
 if(code==='KeyH'){cfg.hud=!cfg.hud;store();updateHud()}
 const cycle={KeyG:['weather','Погода',weatherOptions],KeyV:['wipers','Дворники',wipeOptions],KeyL:['lights','Ближний свет',lampOptions]}[code]
 if(cycle){
  const [key,title,options]=cycle
  const [value,name]=options[(options.findIndex(o=>o[0]===cfg[key])+1)%options.length]
  cfg[key]=value;store()
  if(cfg.hud)showToast(title+' · '+name.toLowerCase())
 }
 if(code==='KeyN'){cfg.openWindow=!cfg.openWindow;store();if(cfg.hud)showToast(cfg.openWindow?'Окно открывается':'Окно закрывается')}
 if(code==='KeyM')$('mute').click()
 if(code==='KeyF')game.rescue()
 if(code==='KeyP')$('screen').toBlob(b=>download(b,'Террикон-'+Date.now()+'.png'))
}
window.addEventListener('keydown',e=>{
 if(e.target.matches('input,select')&&e.code!=='Escape')return
 if(e.code==='Enter'&&(!page||page==='crash')||active&&['Space','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault()
 if(!e.repeat)action(e.code)
 keys[e.code]=true
})
window.addEventListener('keyup',e=>keys[e.code]=false)
window.addEventListener('blur',()=>{keys={};if(active)panel('pause')})
window.addEventListener('resize',()=>{if(game?.camera)game.resize()})
$('screen').onpointerdown=e=>{if(active){$('screen').setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,game.orbit,game.tilt,e.pointerId]}}
window.addEventListener('pointermove',e=>{if(drag&&e.pointerId===drag[4]&&active){game.orbit=drag[2]+(drag[0]-e.clientX)*.006;game.tilt=clamp(drag[3]+(e.clientY-drag[1])*.003,-.44,.75)}})
let lastTap=null
$('screen').addEventListener('pointerup',e=>{
 if(e.pointerType!=='touch'||!active||!drag||Math.hypot(e.clientX-drag[0],e.clientY-drag[1])>12){lastTap=null;return}
 const {clientX:x,clientY:y,timeStamp:t}=e
 if(lastTap&&t-lastTap.t<365&&Math.hypot(x-lastTap.x,y-lastTap.y)<42){
  action('KeyH');lastTap=null
 }else lastTap={x,y,t}
})
for(const type of ['pointerup','pointercancel'])window.addEventListener(type,e=>{if(e.pointerId===drag?.[4])drag=null})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)panel('pause')})
$('screen').ondblclick=e=>{if(e.sourceCapabilities?.firesTouchEvents)return;game.tilt=game.orbit=game.zoom=0}
$('screen').onwheel=e=>{
 if(!active)return
 e.preventDefault();game.zoom=clamp(game.zoom-e.deltaY*(e.deltaMode?.046:.00115),-.84,1)
}
let previous={}
function input(){
 const pad=navigator.getGamepads?.()?.find(p=>p?.connected)
 const b=i=>pad?.buttons[i]?.value||0
 let clicks={KeyH:b(8),Escape:b(9),KeyC:b(3),KeyF:b(2),ArrowUp:b(12),ArrowDown:b(13),Enter:b(0)}
 if(!active&&page==='pause'&&b(0)&&!previous.Enter)resume()
 else for(let key in clicks)if(clicks[key]&&!previous[key])action(key)
 previous=clicks
 let axis=pad?.axes[0]||0
 return {steer:touch.steer+ +!!(keys.KeyD||keys.ArrowRight)-!!(keys.KeyA||keys.ArrowLeft)+(Math.abs(axis)>.09?axis:0),gas:keys.KeyW||keys.ArrowUp?1:Math.max(touch.gas,b(7)),brake:keys.KeyS||keys.ArrowDown?1:Math.max(touch.brake,b(6)),reverse:keys.KeyR?1:Math.max(touch.reverse,b(1)),hand:touch.hand||keys.Space||b(0)}
}
function refresh(){
 let car=game.car
 $('speed').textContent=String(Math.round(car.speed)).padStart(3,'0')
 $('gearNo').textContent=car.gear<0?'R':car.gear
 $('surface').textContent=({wet:'Мокрый асфальт',asphalt:'Асфальт',gravel:'Щебень',dirt:'Грязь'})[car.surface]
 $('trip').textContent=(car.distance*.001).toFixed(2).replace('.',',')+' км'
 $('rpmBand').firstChild.style.width=(car.rpm/68)+'%'
 let m=$('radar').getContext('2d')
 m.clearRect(0,0,380,380);m.save();m.translate(190,190)
 m.beginPath();m.arc(0,0,185,0,Math.PI*2);m.fillStyle='#0c1015a6';m.fill();m.strokeStyle='#ffffff77';m.lineWidth=3;m.stroke();m.clip()
 m.save();m.rotate(-car.a)
 // Clip the route to the radar before constructing paths, including very long main roads.
 const ix=Math.floor(car.x/32),iz=Math.floor(car.z/32),seen=new Set(),paths=[new Path2D(),new Path2D(),new Path2D()]
 for(let i=ix-6;i<=ix+6;i++)for(let j=iz-6;j<=iz+6;j++)for(const seg of game.roads.bins.get(i+','+j)||[]){
  if(seen.has(seg))continue
  seen.add(seg)
  const {p,b,line:l}=seg,path=paths[l.key===0?2:l.kind==='asphalt'?1:0]
  path.moveTo((p.x-car.x)*1.12,(p.z-car.z)*1.12);path.lineTo((b.x-car.x)*1.12,(b.z-car.z)*1.12)
 }
 m.lineCap='round'
 paths.forEach((p,i)=>{m.lineWidth=i?10:6;m.strokeStyle=['#ba9b77','#f7f4ed','#ff8b38'][i];m.stroke(p)})
 m.fillStyle='#e7e7e1'
 for(let o of game.events.traffic){m.beginPath();m.arc((o.x-car.x)*1.12,(o.z-car.z)*1.12,6,0,Math.PI*2);m.fill()}
 m.restore();m.beginPath();m.moveTo(0,-23);m.lineTo(15,18);m.lineTo(0,11);m.lineTo(-15,18);m.closePath();m.fillStyle='#ff641e';m.fill();m.strokeStyle='#fff';m.lineWidth=3;m.stroke();m.restore()
}
function loop(t){
 let drive=input()
 if(active&&!window.test?.manual){
  let dt=Math.min(.2,Math.max(0,(t-last)/1e3))
  if(!document.hidden)game.film.trackBudget(game,dt)
  game.frame(dt,drive)
  if(cfg.hud)refresh()
  sound.update(game,cfg.mute?0:cfg.volume)
  if(game.car.crash)panel('crash')
 }
 last=t;requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
if(location.hash==='#test')window.test={get game(){return game},cfg,start,panel,resume,home,refresh,input,touch,sound}
