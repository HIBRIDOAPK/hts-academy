import {el,add,clear,icon,role,t,en,home,base,courses} from './common.js'
import {render} from 'role-view'
import {dashboardNavigation} from '../navigation'
import {institutionFeatureFlags} from '../../features'
import {getStudentDashboardTour,getTeacherDashboardTour} from '../../../../components/tours/tour-definitions'
const locale=base.slice(1),messages=STRINGS[locale]
const courseId=COURSE_PAGE?location.pathname.match(/\/courses\/(\d+)/)?.[1]:null
const full=()=>location.pathname+'?vista=completa'
const endpoint='/api/hts/'+role+(COURSE_PAGE?'-courses'+(courseId?'/'+courseId:''):'-summary')
const wide=matchMedia('(min-width:768px)')
const service=()=>import(ACCOUNT_URL)
const channel=typeof BroadcastChannel==='undefined'?null:new BroadcastChannel('hts-account')
const error=()=>{el('status').textContent=t('No se pudo completar la operación. ','Could not complete this action. ');add(el('status'),'a',COURSE_PAGE?t('Abrir vista completa','Open full view'):t('Abrir panel completo','Open full dashboard'),full())}
function menu(open){
 document.body.classList.toggle('closed',!open)
 el('menu').setAttribute('aria-expanded',String(open))
}
function pref(name,fallback){
 try{return localStorage.getItem(name)||fallback}catch{return fallback}
}
function store(name,value){try{localStorage.setItem(name,value)}catch{}}
const restoreMenu=()=>menu(wide.matches&&pref('hts-panel-nav','open')!=='closed')
restoreMenu()
wide.onchange=restoreMenu
el('menu').onclick=()=>{menu(document.body.classList.contains('closed'));if(wide.matches)store('hts-panel-nav',document.body.classList.contains('closed')?'closed':'open')}
function theme(mode){
 document.body.classList.toggle('dark',mode==='dark'||(mode==='system'&&matchMedia('(prefers-color-scheme:dark)').matches))
 el('theme').title=t('Tema ','Theme ')+mode
}
theme(pref('theme','system'))
el('theme').onclick=()=>{const m=({light:'dark',dark:'system',system:'light'})[pref('theme','system')]||'light';store('theme',m);theme(m)}
for(const [id,key] of [['menu','layout-sidebar'],['theme','sun'],['locale','world'],['guide','help']])icon(el(id),key)
const languageLink=()=>{el('locale').href=(en?'/es':'/en')+location.pathname.slice(3)+location.search}
languageLink()
el('locale').title=en?'Español':'English'
document.addEventListener('click',e=>{
 if(!e.target.closest('#tools,aside'))el('profile').hidden=el('notices').hidden=true
 if(!wide.matches&&!e.target.closest('#menu,nav'))menu(false)
})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){el('profile').hidden=el('notices').hidden=true;if(!wide.matches)menu(false)}
})
let pending
function leave(){pending?.abort();clear();location.replace(base+'/auth/login')}
if(channel)channel.onmessage=e=>{if(e.data==='logout')leave()}
async function logout(){
 try{await (await service()).logout();channel?.postMessage('logout');leave()}catch{error()}
}
function navigation(data){
 const nav=el('links'),user=data.user
 const areas={welcome:document.querySelector('.row'),stats:document.querySelector('.stats'),courses:el('courses'),sidebar:el('activity')}
 for(const [area,node] of Object.entries(areas))node.dataset.tour=role+'-'+area
 if(role==='teacher')el('create').dataset.tour='sidebar-create-course'
 const brand=add(nav,'a','',base+'/dashboard');brand.className='brand'
 const logo=add(brand,'img','');logo.src=LOGO;logo.alt=''
 add(add(brand,'strong','HTS Academy'),'span',en?role.toUpperCase():({teacher:'DOCENTE',student:'ESTUDIANTE',admin:'ADMINISTRADOR'})[role])
 const close=add(nav,'button','×')
 close.id='closeMenu';close.ariaLabel=t('Cerrar menú','Close menu')
 close.onclick=()=>{menu(false);el('menu').focus()}
 const entries=dashboardNavigation(role,locale,key=>messages.sidebar[key],institutionFeatureFlags(true),true,false)
 for(const item of entries){
  const link=add(nav,'a',item.title,base+item.href)
  icon(link,item.icon.slice(4).replace(/[A-Z]/g,m=>'-'+m.toLowerCase()).slice(1))
  if(link.pathname===(COURSE_PAGE?courses:home)){link.className='active';link.setAttribute('aria-current','page')}
  if(item.tourId)link.dataset.tour=item.tourId
  if(item.items?.length){
   const sub=add(nav,'details','')
   add(sub,'summary',t('Opciones','Options'))
   for(const child of item.items)add(sub,'a',child.title,base+child.href+
    (role==='admin'&&child.href==='/dashboard/teacher/courses'?'?vista=completa':''))
  }
 }
 const foot=add(nav,'footer','')
 icon(add(foot,'a',t('Configuración','Settings'),role==='admin'?home+'/settings':base+'/dashboard/settings'),'settings')
 const exit=add(foot,'button',t('Cerrar sesión','Sign out'));icon(exit,'logout');exit.onclick=logout
 const profile=el('profile')
 el('account').textContent=(user.name||user.email).split(' ').slice(0,2).map(s=>s[0]).join('').toUpperCase()
 el('account').onclick=()=>{el('notices').hidden=true;profile.hidden=!profile.hidden}
 add(profile,'strong',user.name)
 add(profile,'p',user.email)
 add(profile,'a',t('Perfil','Profile'),base+'/dashboard/profile')
 add(profile,'a',t('Cuenta y preferencias','Account and preferences'),base+'/dashboard/settings')
 add(profile,'a',COURSE_PAGE?t('Vista completa','Full view'):t('Panel completo','Full dashboard'),full())
 add(profile,'button',t('Cerrar sesión','Sign out')).onclick=logout
 const bell=el('bell'),box=el('notices')
 icon(bell,'bell')
 if(user.unread)add(bell,'span',String(user.unread))
 const all=()=>add(box,'a',t('Ver notificaciones','All notifications'),base+'/dashboard/notifications')
 bell.onclick=async()=>{
  profile.hidden=true;box.hidden=!box.hidden
  if(box.hidden)return
  const signal=pending.signal
  box.textContent=t('Cargando…','Loading…')
  try{
   const api=await service(),rows=await api.notices(user)
   if(signal.aborted)return
   box.replaceChildren()
   if(!rows.length)add(box,'p',t('Sin notificaciones','No notifications'))
   for(const row of rows){add(box,'strong',row.notification.title);add(box,'p',row.notification.content)}
   if(user.unread)add(box,'button',t('Marcar todas como leídas','Mark all read')).onclick=async()=>{
    try{await api.markRead(user);if(!signal.aborted){bell.querySelector('span')?.remove();user.unread=0;box.hidden=true}}catch{error()}
   }
  }catch{if(signal.aborted)return;box.textContent=t('No se pudieron leer los avisos.','Could not read notifications.')}
  all()
 }
 el('tools').hidden=false
 if(data.checklist){
  const steps=[...el('checklist').querySelectorAll('a')]
  const done=steps.filter(step=>step.textContent.startsWith('✓'))
  const meter=document.createElement('progress')
  meter.max=steps.length;meter.value=done.length
  meter.setAttribute('aria-label',t('Progreso','Progress'))
  for(const step of done)step.classList.add('done')
  el('checklist').querySelector('h2').after(meter)
  if(done.length===steps.length)add(el('checklist'),'p',t('¡Todo listo! Puedes descartar esta lista.','All done! You can dismiss this list.'))
  const hide=add(el('checklist'),'button','×')
  hide.ariaLabel=t('Descartar lista','Dismiss checklist')
  hide.onclick=async()=>{try{await (await service()).persist(user,'checklist:'+role,'dismissed');el('checklist').hidden=true}catch{error()}}
 }
 if(!COURSE_PAGE&&data.tips){
  el('guide').hidden=false
  el('guide').onclick=()=>tour(user)
 }
}
function tour(user){
 const modal=el('guidePanel')
 const steps=(role==='student'?getStudentDashboardTour:getTeacherDashboardTour)(key=>key.split('.').reduce((o,k)=>o?.[k],messages))
 function step(n){
  const item=steps[n].popover
  const target=document.querySelector(steps[n].element)
  if(target)target.scrollIntoView({block:'center'})
  modal.replaceChildren()
  add(modal,'h2',item.title)
  add(modal,'p',item.description)
  add(modal,'button',t('Cerrar','Close')).onclick=()=>modal.close()
  if(n)add(modal,'button',t('Anterior','Back')).onclick=()=>step(n-1)
  if(n+1<steps.length)add(modal,'button',t('Siguiente','Next')).onclick=()=>step(n+1)
  else add(modal,'button',t('Finalizar','Finish')).onclick=async()=>{
   try{await (await service()).persist(user,'tour:'+role+'-dashboard','completed');modal.close()}catch{modal.close();error()}
  }
 }
 step(0);modal.showModal()
}
async function load(){
 pending?.abort()
 const controller=new AbortController();pending=controller
 clear()
 const get=()=>fetch(endpoint,{cache:'no-store',redirect:'error',signal:controller.signal})
 try{
  let res=await get()
  if(res.status===401&&await (await service()).renew())res=await get()
  if(controller.signal.aborted)return
  if(res.status===409){location.replace(full());return}
  if(res.status===401){leave();return}
  if(COURSE_PAGE&&(res.status===403||res.status===404)){
   el('status').textContent=t('Este contenido no está disponible para tu cuenta. ','This content is unavailable to your account. ')
   add(el('status'),'a',t('Volver','Go back'),res.status===404?courses:base+'/dashboard')
   return
  }
  if(!res.ok)throw Error()
  const data=await res.json()
  if(controller.signal.aborted)return
  render(data);languageLink();navigation(data)
 }catch{if(!controller.signal.aborted){clear();error()}}
}
window.addEventListener('pagehide',()=>{pending?.abort();clear()})
window.addEventListener('pageshow',e=>{if(e.persisted)load()})
let hiddenAt=0
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){hiddenAt=Date.now();document.body.classList.add('away')}
 else{document.body.classList.remove('away');if(hiddenAt)load()}
})
load()
