export async function pack(read,paths,route,config){
 const data={}
 for(let path of paths){
  let bytes=await read(path),type=path.split('.').pop()
  let mime={webp:'image/webp',mp3:'audio/mpeg',wav:'audio/wav',png:'image/png',jpg:'image/jpeg',woff2:'font/woff2',txt:'text/plain;charset=utf-8',json:'application/json'}[type]||'application/octet-stream'
  if(/js$|css$|html$/.test(path)&&!path.endsWith('.json'))data[path]=new TextDecoder().decode(bytes)
  else{
   let b=''
   for(let i=0;i<bytes.length;i+=32768)b+=String.fromCharCode(...bytes.subarray(i,i+32768))
   data[path]='data:'+mime+';base64,'+btoa(b)
  }
 }
 const html=data['index.html'];delete data['index.html']
 let css=data['style.css'].replace(/url\((assets\/[^)]+)\)/g,(_,p)=>'url('+data[p]+')')
 delete data['style.css']
 let scripts=JSON.stringify({data,route,config}).replaceAll('<','\\u003c')
 return html.replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css+'</style>').replace('<script type="module" src="main.js"></script>',()=>'<script>window.offline='+scripts+';('+boot.toString()+')()</script>')
}
function boot(){
 let {data}=window.offline
 window.files=data
 const blobs={}
 function module(name){
  if(blobs[name])return blobs[name]
  const source=data[name].replace(/(from\s*['"])\.\/([^'"]+\.js)(['"])/g,(_,a,p,z)=>a+module((name.includes('/')?'lib/':'')+p)+z)
  return blobs[name]=URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
 }
 import(module('main.js')).catch(e=>{document.getElementById('toast').hidden=false;document.getElementById('toast').textContent=e.message})
}
