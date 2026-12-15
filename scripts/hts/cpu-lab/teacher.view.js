function render(data){
 if(data.role!=='teacher'||!Array.isArray(data.courses)||!Array.isArray(data.activity))throw Error()
 clear()
 const list=data.courses
 el('role').textContent=t('DOCENTE','TEACHER')
 add(el('links'),'strong','HTS Academy')
 add(el('links'),'a',t('Panel docente','Dashboard'),home)
 add(el('links'),'a',t('Mis cursos','My courses'),courses)
 add(el('links'),'a',t('Crear nuevo curso','Create course'),courses+'/new')
 add(el('links'),'a',t('Panel completo y cuenta','Full dashboard and account'),home)
 el('title').textContent=t('¡Bienvenido de nuevo, ','Welcome back, ')+(data.name.split(' ')[0]||t('docente','teacher'))+'!'
 el('intro').textContent=t('Esto es lo que está pasando con tus cursos y estudiantes hoy.','Here is what is happening with your courses and students today.')
 el('create').href=courses+'/new';el('create').textContent=t('+ Crear Nuevo Curso','+ Create course')
 const total=key=>list.reduce((s,c)=>s+c[key],0)
 for(const [k,v,label] of [
 [t('Total de cursos','Total courses'),list.length,total('lessons')+t(' lecciones en total',' lessons')],
 [t('Estudiantes activos','Active students'),total('enrolled'),t('En todos los cursos publicados','Across published courses')],
 [t('Entregas','Submissions'),data.submissions,t('Total de exámenes entregados','Total exams submitted')],
 [t('Acciones rápidas','Quick actions'),null,t('Actividad de la plataforma','Platform activity')]]){
 const a=add(document.querySelector('.stats'),'article','')
 add(a,'small',k)
 if(v!==null)add(a,'b',v)
 add(a,'p',label)
 }
 const checklist=el('checklist')
 checklist.hidden=!data.checklist
 if(data.checklist){
 const first=courses+'/'+(list[0]?.id||'new')
 add(checklist,'h2',t('Primeros pasos','Getting started'))
 for(const [done,title,link] of [[list.length,t('Crear curso','Create course'),courses+'/new'],[total('lessons'),t('Añadir lección','Add lesson'),first],[list.some(c=>c.status==='published'),t('Publicar curso','Publish course'),list.length?first+'/settings':first]]){
 add(checklist,'a',(done?'✓ ':'○ ')+title,link);checklist.append(' · ')
 }
 }
 if(data.tour)add(el('links'),'a',t('Recorrido guiado','Guided tour'),home)
 add(el('courses'),'h2',t('Mis cursos','My courses'))
 add(el('courses'),'a',t('Ver todos','View all'),courses)
 for(const c of list){
 if(!Number.isSafeInteger(c.id))throw Error()
 const card=add(el('courses'),'div','');card.className='entry'
 const link=courses+'/'+c.id
 add(card,'strong',c.title)
 const state=en?c.status:({published:'Publicado',draft:'Borrador',archived:'Archivado'})[c.status]||c.status
 add(card,'p',state+' · '+c.lessons+t(' lecciones',' lessons')+' · '+c.enrolled+t(' matrículas',' enrollments'))
 add(card,'a',t('Editar','Edit'),link);add(card,'a',t('Vista previa','Preview'),link+'/preview')
 add(card,'a',t('Evaluaciones','Exams'),link+'?tab=exams')
 }
 if(!list.length)add(el('courses'),'p',t('Todavía no hay cursos','No courses yet'))
 add(el('activity'),'h2',t('Actividad reciente','Recent activity'))
 for(const row of data.activity){
 const date=new Date(row.at).toLocaleString(t('es-PE','en-US'),{timeZone:'America/Lima'})
 add(el('activity'),'div',(row.student||t('Estudiante','Student'))+t(' se matriculó en ',' enrolled in ')+(list.find(c=>c.id===row.course)?.title||'')+' · '+date).className='entry'
 }
 if(!data.activity.length)add(el('activity'),'p',t('Sin actividad reciente','No recent activity'))
 el('status').textContent=''
 el('panel').hidden=false
 document.body.dataset.ready='true'
}
