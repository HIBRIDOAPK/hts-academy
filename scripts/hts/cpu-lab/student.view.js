function render(data){
 if(data.role!=='student'||!Array.isArray(data.courses))throw Error()
 clear()
 const list=data.courses
 const active=list.filter(c=>c.progress<100)
 const link=c=>courses+'/'+encodeURIComponent(c.slug)
 el('role').textContent=t('ESTUDIANTE','STUDENT')
 add(el('links'),'strong','HTS Academy')
 add(el('links'),'a',t('Panel completo y cuenta','Full dashboard and account'),home)
 add(el('links'),'a',t('Mis cursos','My courses'),courses)
 add(el('links'),'a',t('Explorar cursos','Browse courses'),home+'/browse')
 if(data.tour)add(el('links'),'a',t('Recorrido guiado','Guided tour'),home)
 el('title').textContent=t('¡Hola, ','Hello, ')+(data.name.split(' ')[0]||t('estudiante','student'))+'!'
 el('intro').textContent=active[0]?.title||data.plan||'HTS Academy'
 el('create').href=active.length?link(active[0]):home+'/browse'
 el('create').textContent=active.length?t('Continuar','Continue'):t('Explorar cursos','Browse courses')
 if(list.length)for(const [label,n] of [[t('En progreso','In progress'),active.length],
 [t('Completados','Completed'),list.length-active.length],[t('Lecciones completadas','Completed lessons'),data.completed]]){
  const card=add(document.querySelector('.stats'),'article','')
  add(card,'small',label);add(card,'b',n)
 }
 const steps=el('checklist')
 steps.hidden=!data.checklist
 if(data.checklist){
  add(steps,'h2',t('Primeros pasos','Getting started'))
  add(steps,'a',t('Explorar cursos','Browse courses'),home+'/browse')
  if(list.length)add(steps,'a',t(' · Ir al curso',' · Open course'),link(list[0]))
 }
 const left=el('courses'),right=el('activity')
 add(left,'h2',t('Mis cursos','My courses'))
 add(left,'a',t('Ver todos','View all'),courses)
 if(data.due)add(left,'a',t(' · Repasar tarjetas',' · Review cards')+' ('+data.due+')',home+'/reviews')
 for(const c of list){
  const card=add(left,'div','');card.className='entry'
  add(card,'a',c.title,link(c))
  add(card,'p',c.progress+'% · '+c.done+'/'+c.lessons+t(' lecciones',' lessons'))
 }
 if(!list.length)add(left,'p',t('Todavía no hay cursos','No courses yet'))
 const date=x=>new Date(x).toLocaleString(t('es-PE','en-US'),{timeZone:'America/Lima'})
 add(right,'h2',t('Próximos exámenes','Upcoming exams'))
 for(const e of data.upcoming)add(right,'p',e.title+' · '+date(e.at))
 if(!data.upcoming.length)add(right,'p',t('Sin próximos exámenes','No upcoming exams'))
 add(right,'h2',t('Actividad reciente','Recent activity'))
 for(const e of data.recent)add(right,'p',date(e.submission_date)+' · '+(e.score??t('Pendiente','Pending')))
 if(!data.recent.length)add(right,'p',t('Sin actividad reciente','No recent activity'))
 add(right,'h2',t('Recursos externos','External resources'))
 add(right,'a','Hikvision eLearning','https://elearning.hikvision.com/americas/'+t('?language=es',''))
 el('status').textContent=''
 el('panel').hidden=false
 document.body.dataset.ready='true'
}
