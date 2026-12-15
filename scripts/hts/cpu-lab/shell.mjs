// Insert the selected view at build time. Never pass user input into the template.
import {readFileSync} from 'node:fs'
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8').replace(/^\uFEFF/,'').replaceAll('\r\n','\n')
export function shell(role){
 if(role!=='student'&&role!=='teacher')throw Error('unsupported role')
 return read('panel.html').replaceAll('ROLE',role).replace('/* '+role+'_VIEW */',()=>read(role+'.view.js').trim())
}
