export const el=id=>document.getElementById(id)
export const en=location.pathname.startsWith('/en/')
export const t=(es,english)=>en?english:es
export const base=t('/es','/en'),role=document.body.dataset.role,home=base+'/dashboard/'+role,courses=home+'/courses'
document.documentElement.lang=base.slice(1)
export function add(parent,tag,label,href){
 const item=document.createElement(tag)
 item.textContent=label
 if(href)item.href=href
 parent.append(item)
 return item
}
export function icon(parent,name){
 // SVG markup comes exclusively from the pinned package during the static build.
 const fragment=document.createElement('template')
 fragment.innerHTML=ICONS[name]||ICONS.book
 const svg=fragment.content.firstElementChild
 svg.setAttribute('aria-hidden','true')
 parent.prepend(svg)
 return svg
}
export function clear(){
 el('panel').hidden=true
 el('tools').hidden=true
 el('profile').hidden=el('notices').hidden=true
 el('guidePanel').close()
 for(const id of ['account','profile','notices','guidePanel','title','intro','links','courses','activity','checklist','bell'])el(id).replaceChildren()
 document.querySelector('.stats').replaceChildren()
 delete document.body.dataset.ready
}
