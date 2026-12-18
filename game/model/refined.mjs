// Exports a self-contained, inspectable copy of the refined geometry used
// in the game. Keeps the original physical texture maps and pivot points.
import {readFileSync as read, writeFileSync as write} from 'node:fs'
import {BufferAttribute,BufferGeometry,Vector3} from '../dist/lib/three.module.min.js'
import {refine} from '../dist/refine.js'
import assert from 'node:assert/strict'
const out={asset:{version:'2.0',generator:'Terrikon / Lanos T100'},scene:0,scenes:[{nodes:[]}],nodes:[],materials:[],images:[],textures:[],samplers:[],meshes:[],accessors:[],bufferViews:[],buffers:[]}
const chunks=[]
let len=0,total=0
function view(bytes,target){
 const index=out.bufferViews.length
 out.bufferViews.push({buffer:0,byteOffset:len,byteLength:bytes.length,target})
 const pad=(4-bytes.length%4)%4
 chunks.push(bytes,Buffer.alloc(pad));len+=bytes.length+pad
 return index
}
function accessor(a,type,index=false){
 let attr=a.array
 if(type==='VEC4'&&a.itemSize===4&&!index&&a.normalized)assert(a.array instanceof Uint8Array)
 const bufferView=view(Buffer.from(attr.buffer,attr.byteOffset,attr.byteLength),index?34963:34962)
 const data={bufferView,componentType:attr instanceof Uint32Array?5125:attr instanceof Uint16Array?5123:attr instanceof Uint8Array?5121:5126,count:a.count,type}
 if(a.normalized)data.normalized=true
 if(type==='VEC3'){
  let min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
  for(let i=0;i<attr.length;i++){
   const j=i%3
   min[j]=Math.min(min[j],attr[i]);max[j]=Math.max(max[j],attr[i])
  }
  data.min=min;data.max=max
 }
 return out.accessors.push(data)-1
}
const keys={POSITION:'position',NORMAL:'normal',TANGENT:'tangent',TEXCOORD_0:'uv',COLOR_0:'color'}
for(const file of ['car','cockpit']){
 let before=0,after=0
 const buf=read(new URL('../dist/assets/'+file+'.glb',import.meta.url)),n=buf.readUInt32LE(12)
 const model=JSON.parse(buf.toString('utf8',20,20+n)),body=buf.subarray(28+n)
 const offsets=Object.fromEntries(Object.entries(out).filter(([,v])=>Array.isArray(v)).map(([k,v])=>[k,v.length]))
 const bytes=idx=>{const b=model.bufferViews[idx],start=b.byteOffset||0;return body.subarray(start,start+b.byteLength)}
 function attr(idx){
  const a=model.accessors[idx],data=bytes(a.bufferView)
  const ctor={5126:Float32Array,5121:Uint8Array,5123:Uint16Array,5125:Uint32Array}[a.componentType]
  const count={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type]
  const arr=new ctor(data.buffer,data.byteOffset+(a.byteOffset||0),a.count*count)
  return new BufferAttribute(arr,count,!!a.normalized)
 }
 for(const s of model.samplers||[])out.samplers.push(s)
 for(const i of model.images||[])out.images.push({...i,bufferView:view(bytes(i.bufferView))})
 for(const t of model.textures||[])out.textures.push({...t,source:t.source+offsets.images,sampler:t.sampler===undefined?undefined:t.sampler+offsets.samplers})
 function textures(o){
  for(const [k,v] of Object.entries(o)){
   if(k.endsWith('Texture')&&v?.index!=null)v.index+=offsets.textures
   else if(v&&typeof v==='object'&&!Array.isArray(v))textures(v)
  }
 }
 for(const m of model.materials){
  textures(m)
  if(m.name==='Paint')m.pbrMetallicRoughness.baseColorFactor=[.672443,.597202,.467784,1]
  out.materials.push(m)
 }
 for(const node of model.nodes)out.nodes.push({...node,mesh:node.mesh==null?undefined:node.mesh+offsets.meshes,children:node.children?.map(i=>i+offsets.nodes)})
 out.scenes[0].nodes.push(...model.scenes[0].nodes.map(i=>i+offsets.nodes))
 const A=new Vector3(),B=new Vector3(),C=new Vector3()
 for(const mesh of model.meshes){
  for(const p of mesh.primitives){
   const src=new BufferGeometry()
   for(const [k,i] of Object.entries(p.attributes))src.setAttribute(keys[k],attr(i))
   src.setIndex(attr(p.indices))
   const name=model.materials[p.material].name,g=refine(src,name),pos=g.attributes.position
   for(const [key,i] of Object.entries(p.attributes)){
    const a=g.attributes[keys[key]]
    assert(a.array.every(Number.isFinite),name)
    p.attributes[key]=accessor(a,model.accessors[i].type)
   }
   for(let j=0;j<g.index.count;j+=3){
    const tri=g.index.array
    A.fromBufferAttribute(pos,tri[j]);B.fromBufferAttribute(pos,tri[j+1]);C.fromBufferAttribute(pos,tri[j+2])
    if(g!==src)assert(B.sub(A).cross(C.sub(A)).lengthSq()>1e-27,'degenerate '+name+' '+j/3)
   }
   before+=src.index.count/3;after+=g.index.count/3
   if(name==='Paint')console.log('Paint',src.index.count/3,'->',g.index.count/3)
   p.indices=accessor(g.index,'SCALAR',true);p.material+=offsets.materials
  }
  out.meshes.push(mesh)
 }
 console.log(file,before,'->',after);total+=after
}
console.log('All triangles',total)
if(!out.samplers.length)delete out.samplers
out.buffers=[{byteLength:len}]
const data=Buffer.from(JSON.stringify(out)),json=Buffer.concat([data,Buffer.alloc((4-data.length%4)%4,32)])
const header=new Uint32Array([0x46546c67,2,len+json.length+28,json.length,0x4e4f534a])
write(process.argv[2]||'Lanos.glb',Buffer.concat([Buffer.from(header.buffer),json,Buffer.from(new Uint32Array([len,0x004e4942]).buffer),...chunks]))
