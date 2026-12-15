import {add,el,t,home,courses,en,clear,icon} from './common.js'
export function render(data){
 if(data.role!=='admin')throw Error()
 clear()
 el('title').textContent='HTS Academy'
 el('intro').textContent=t('Panel administrativo · Vista rápida','Administration · Quick view')
 el('create').textContent=t('Ver panel completo','Full dashboard')
 el('create').href=home+'?vista=completa'
 for(const [field,title,path] of [
  ['students',t('Estudiantes activos','Active students'),'/users'],
  ['teachers',t('Docentes activos','Active teachers'),'/users'],
  ['published',t('Cursos publicados','Published courses'),'/courses'],
  ['drafts',t('Cursos en borrador','Draft courses'),'/courses'],
  ['payments',t('Pagos por revisar','Payments to review'),'/payment-requests']]){
  if(!Number.isSafeInteger(data[field]))throw Error()
  const card=add(document.querySelector('.stats'),'article','')
  add(card,'a',title,home+path)
  add(card,'b',data[field])
 }
 el('activity').hidden=true
 const links=el('courses')
 add(links,'h2',t('Accesos rápidos','Quick links'))
 for(const [title,path] of [[t('Gestionar usuarios','Manage users'),'/users'],[t('Gestionar cursos','Manage courses'),'/courses'],
  [t('Crear curso','Create course'),'/courses/new'],[t('Ajustes','Settings'),'/settings'],
  [t('Indicadores operativos','Operational indicators'),'/indicadores'],[t('Pagos y transacciones','Payments and transactions'),'/transactions'],
  [t('Solicitudes de admisión','Admissions'),'/solicitudes']]){
  if(path==='/solicitudes'&&!data.admissions)continue
  add(links,'a',title,home+path).className='entry'
 }
 el('status').textContent=''
 el('panel').hidden=false
 document.body.dataset.ready='true'
}
