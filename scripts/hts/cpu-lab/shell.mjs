// Insert the selected view at build time. Never pass user input into the template.
import {readFileSync} from 'node:fs'
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8').replace(/^\uFEFF/,'').replaceAll('\r\n','\n')
export function shell(role){
 if(!['teacher','student','admin'].includes(role))throw Error('unsupported role')
 return read('panel.html').replace('/* ROLE_VIEW */',()=>read(role+'.view.js').trim()).replaceAll('ROLE',role)
}
