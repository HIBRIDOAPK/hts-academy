import {add,el,t,home,courses,en,clear,icon} from './common.js'
export function render(data){
 if(data.role!=='student'||!Array.isArray(data.courses))throw Error()
 clear()
 const list=data.courses
 const active=list.filter(c=>c.progress<100)
 const link=c=>courses+'/'+encodeURIComponent(c.slug)
 el('title').textContent=t('Bienvenido, ','Welcome, ')+(data.name||t('estudiante','student'))
 el('intro').textContent=list.length?active.length+t(' en progreso · ',' in progress · ')+data.completed+t(' lecciones completadas',' lessons completed'):data.plan||'HTS Academy'
 el('create').href=active.length?link(active[0]):home+'/browse'
 el('create').textContent=active.length?t('Continuar','Continue'):t('Explorar cursos','Browse courses')
 if(list.length)for(const [label,n] of [[t('En progreso','In progress'),active.length],
 [t('Completados','Completed'),list.length-active.length],[t('Lecciones completadas','Completed lessons'),data.completed]]){
  const card=add(document.querySelector('.stats'),'article','')
  add(card,'small',label);add(card,'b',n)
 }
 const steps=el('checklist')
 el('panel').append(steps)
 steps.hidden=!data.checklist
 if(data.checklist){
  add(steps,'h2',t('Primeros pasos','Getting started'))
  const course=list[0]?link(list[0]):home+'/browse'
  for(const [ok,label,url] of [[list.length,t('Explorar cursos','Browse courses'),home+'/browse'],
   [data.completed,t('Completar una lección','Complete a lesson'),course],
   [list.length>active.length,t('Finalizar un curso','Finish a course'),course]])add(steps,'a',(ok?'✓ ':'○ ')+label,url)
 }
 const left=el('courses'),right=el('activity')
 add(left,'h2',active.length?t('Cursos en Progreso','In progress'):t('Mis cursos','My courses'))
 add(left,'a',t('Ver todos','View all'),courses)
 if(data.due)add(left,'a',t(' · Repasar tarjetas',' · Review cards')+' ('+data.due+')',home+'/reviews')
 for(const c of [...active,...list.filter(c=>c.progress===100)]){
  if(c.progress===100&&!left.querySelector('.finished'))add(left,'h2',t('Completados','Completed')).className='finished'
  const card=add(left,'div','');card.className='entry'
  icon(add(card,'div',''),'book').parentElement.className='cover'
  add(card,'a',c.title,link(c))
  if(c.description)add(card,'p',c.description.slice(0,96)).className='description'
  add(card,'p',c.progress+'% · '+c.done+'/'+c.lessons+t(' lecciones',' lessons'))
  const progress=add(card,'progress','');progress.max=100;progress.value=c.progress
 }
 if(!list.length)add(left,'p',t('Todavía no hay cursos','No courses yet'))
 const date=x=>new Date(x).toLocaleString(t('es-PE','en-US'),{timeZone:'America/Lima'})
 add(right,'h2',t('Próximos exámenes','Upcoming exams'))
 for(const e of data.upcoming)add(right,'p',e.title+' · '+date(e.at))
 if(!data.upcoming.length)add(right,'p',t('No hay exámenes con fecha próxima','No upcoming exams')).className='empty'
 add(right,'h2',t('Actividad reciente','Recent activity'))
 for(const e of data.recent)add(right,'p',date(e.submission_date)+' · '+(e.score??t('Pendiente','Pending')))
 if(!data.recent.length)add(right,'p',t('Sin actividad reciente','No recent activity'))
 add(right,'h2',t('Recursos externos','External resources'))
 add(right,'a','Hikvision eLearning','https://elearning.hikvision.com/americas/'+t('?language=es',''))
 el('status').textContent=''
 el('panel').hidden=false
 document.body.dataset.ready='true'
}
