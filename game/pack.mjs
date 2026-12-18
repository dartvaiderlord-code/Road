import {pack} from './dist/pack.js'
import {readFileSync as read,writeFileSync as write,readdirSync} from 'node:fs'
const out=process.argv[2]||process.cwd()+'/Террикон.html'
process.chdir('dist')
let paths=readdirSync('.',{recursive:true}).filter(x=>x.includes('.')&&x!=='list.json')
write('list.json',JSON.stringify(paths))
const html=await pack(p=>read(p),paths,JSON.parse(read('assets/example.json')),null)
write(out,html)
