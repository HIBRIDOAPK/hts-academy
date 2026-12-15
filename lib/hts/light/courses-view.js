import {add,el,t,home,role,courses,base,clear,icon} from './browser/common.js'

const teacher=role==='teacher',locale=base.slice(1)
const state={
 published:t('Publicado','Published'),draft:t('Borrador','Draft'),archived:t('Archivado','Archived'),
 pending:t('Pendientes','Pending'),completed:t('Completados','Completed'),
 active:t('En progreso','In progress'),new:t('Sin empezar','Not started')
}
const url=row=>courses+'/'+encodeURIComponent(row.slug)
const link=(p,label,href)=>add(p,'a',label,href)
const lessonLabel=t('lecciones','lessons')
const examLabel=t('evaluaciones','exams')

function cover(parent,row){
 const box=add(parent,'div','')
 box.className='cover'
 const fallback=()=>{box.replaceChildren();icon(box,'book')}
 // The panel CSP only accepts same-origin images. Never load an arbitrary third-party URL.
 if(row.thumbnail_url){
  try{
   const src=new URL(row.thumbnail_url,location.origin)
   if(src.origin===location.origin&&['http:','https:'].includes(src.protocol)&&!src.username&&!src.password){
    const image=add(box,'img','')
    image.alt='';image.loading='lazy';image.onerror=fallback;image.src=src.href
    return
   }
  }catch{}
 }
 fallback()
}

// Same weighting as the enrolled course card, using the server's counts only.
function percent(c){
 const lessons=c.lessons?Math.round(100*c.done/c.lessons):0
 const exams=c.exams?Math.round(100*c.passed/c.exams):0
 return c.lessons&&c.exams?Math.round((lessons+exams)/2):lessons+exams
}
function progress(parent,c){
 const pct=percent(c)
 const summary=c.done+'/'+c.lessons+' '+lessonLabel+(c.exams?' · '+c.passed+'/'+c.exams+' '+examLabel:'')
 const label=add(parent,'p',summary+' · ')
 add(label,'strong',pct+'%').dataset.testid='course-progress-'+c.id
 const meter=add(parent,'progress','')
 meter.max=100;meter.value=pct
 meter.setAttribute('aria-label',t('Avance del curso','Course progress'))
}
function field(parent,label,tag){
 const wrapper=add(parent,'label',label)
 const control=add(wrapper,tag,'')
 return control
}
function choose(parent,label,options){
 const select=field(parent,label,'select')
 for(const [value,name] of Object.entries(options))add(select,'option',name).value=value
 return select
}

function explorer(rows,detail,card){
 const parent=el('courses')
 if(!rows.length){
  add(parent,'p',detail?t('Todavía no hay lecciones.','No lessons yet.'):t('No tienes cursos disponibles.','No available courses.'))
  return
 }
 const bar=add(parent,'div','');bar.className='course-filters'
 const search=field(bar,t('Buscar','Search'),'input');search.type='search'
 const filters=teacher?['draft','published','archived']:detail?['pending','completed']:['new','active','completed']
 const status=choose(bar,t('Estado','Status'),{all:t('Todos','All'),...Object.fromEntries(filters.map(key=>[key,state[key]]))})
 if(!detail&&!teacher&&location.search==='?status=completed')status.value='completed'
 const sort=choose(bar,t('Ordenar por','Sort by'),{
  default:detail?t('Secuencia','Sequence'):t('Más recientes','Most recent'),
  title:t('Título','Title'),
  ...(!teacher&&!detail?{progress:t('Avance','Progress')}:{}),
  ...(teacher&&detail?{newest:t('Más recientes','Most recent')}:{})
 })
 const layout=teacher&&!detail?choose(bar,t('Vista','View'),{grid:t('Cuadrícula','Grid'),list:t('Lista','List')}):null
 const reset=add(bar,'button',t('Limpiar','Reset'))
 const count=add(parent,'p','');count.setAttribute('aria-live','polite')
 const list=add(parent,'div','')
 const byState=row=>teacher?row.status:detail?(row.completed?'completed':'pending'):
  percent(row)===100?'completed':percent(row)?'active':'new'
 function filter(){
  if(!teacher&&!detail&&location.search==='?status=completed'&&status.value!=='completed'){
   history.replaceState(null,'',courses)
   el('locale').search=''
  }
  const q=search.value.trim().toLocaleLowerCase(locale)
  const show=rows.filter(row=>(status.value==='all'||status.value===byState(row))&&
   (!q||[row.title,row.description].some(value=>value?.toLocaleLowerCase(locale).includes(q))))
  if(sort.value==='title')show.sort((a,b)=>(a.title||'').localeCompare(b.title||'',locale))
  if(sort.value==='progress')show.sort((a,b)=>percent(b)-percent(a))
  if(sort.value==='newest')show.sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))
  list.className=layout?.value==='grid'?'course-grid':'course-list'
  count.textContent=show.length+t(' de ',' of ')+rows.length
  list.replaceChildren()
  if(!show.length)add(list,'p',t('Sin coincidencias. Prueba con otro filtro.','No matches. Try another filter.'))
  for(const row of show)card(list,row)
 }
 bar.oninput=filter
 reset.onclick=()=>{search.value='';status.value='all';sort.value='default';filter()}
 filter()
}

function courseCard(list,c){
 const card=add(list,'div','');card.className='entry course-card'
 cover(card,c)
 const content=add(card,'div','')
 const title=link(content,c.title,url(c));title.dataset.testid='course-link-'+c.id
 title.className='course-title'
 if(c.description)add(content,'p',c.description).className='excerpt'
 if(teacher){
  add(content,'p',state[c.status]+' · '+c.enrolled+t(' matrículas',' enrollments'))
  add(content,'p',c.lessons+' '+lessonLabel+' · '+c.exams+' '+examLabel)
  link(content,t('Editar','Edit'),url(c)+'?tab=lessons')
  link(content,t('Vista previa','Preview'),url(c)+'/preview')
 }else{
  const date=c.enrollment_date?new Date(c.enrollment_date).toLocaleDateString(locale,{timeZone:'America/Lima'}):''
  const badge=c.perpetual?t('Acceso permanente','Lifetime access'):t('Suscripción','Subscription')
  add(content,'p',badge+(date?' · '+t('Matrícula ','Enrolled ')+date:''))
  progress(content,c)
  if(c.next_title)add(content,'p',t('Siguiente · ','Next · ')+c.next_title)
  link(content,percent(c)===100?t('Repasar','Review'):t('Continuar','Continue'),url(c))
 }
}
function courseList(data){
 const side=el('activity')
 el('panel').dataset.testid=teacher?'teacher-courses-list':'student-courses-page'
 el('title').dataset.testid='my-courses-title'
 el('title').textContent=t('Mis cursos','My courses')
 el('intro').textContent=teacher?t('Administra tus cursos y contenidos.','Manage your courses and content.'):
   t('Consulta tu avance y continúa aprendiendo.','Check your progress and continue learning.')
 el('create').textContent=teacher?t('+ Crear curso','+ Create course'):t('Explorar cursos','Browse courses')
 el('create').href=teacher?courses+'/new':home+'/browse'
 add(side,'h2',t('Accesos rápidos','Quick links'))
 link(side,t('Volver al panel','Dashboard'),home)
 if(!teacher){
  link(side,t('Mis certificados','My certificates')+' ('+data.certificates+')',home+'/certificates')
  link(side,t('Informe de avance','Progress report'),home+'/progress')
 }
 link(side,t('Vista completa','Full view'),courses+'?vista=completa')
 explorer(data.courses,false,courseCard)
}

function detail(c,items){
 const side=el('activity'),path=url(c)
 if(location.pathname!==path)history.replaceState(null,'',path)
 el('title').textContent=c.title
 el('intro').textContent=teacher?state[c.status]:c.instructor?t('Docente · ','Instructor · ')+c.instructor:''
 add(side,'h2',t('Sobre el curso','Course details'))
 if(c.thumbnail_url)cover(side,c)
 if(c.description)add(side,'p',c.description)
 const lessonPath=l=>path+'/lessons/'+encodeURIComponent(l.slug)
 if(teacher){
  el('create').textContent=t('+ Agregar lección','+ Add lesson')
  el('create').href=path+'/lessons/new'
  for(const [title,suffix] of [
   [t('Editor completo','Full editor'),'?vista=completa'],
   [t('Vista previa','Preview'),'/preview'],
   [t('Administrar lecciones','Manage lessons')+' ('+c.lessons+')','?tab=lessons'],
   [t('Ejercicios','Exercises')+' ('+c.exercises+')','?tab=exercises'],
   [t('Evaluaciones','Exams')+' ('+c.exams+')','?tab=exams'],
   [t('Estudiantes','Students')+' ('+c.enrolled+')','?tab=students'],
   [t('Certificados','Certificates'),'?tab=certificates'],
   [t('Estadísticas','Analytics'),'/analytics'],
   [t('Configuración del curso','Course settings'),'/settings']
  ])link(side,title,path+suffix)
 }else{
  progress(side,c)
  const next=items.find(l=>!l.completed)
  const toExam=!next&&c.exams>c.passed
  el('create').textContent=toExam?t('Ver evaluaciones','View exams'):next?
   (c.done?t('Continuar','Continue'):t('Comenzar ahora','Start now')):items.length?t('Repasar','Review'):t('Mis cursos','My courses')
  el('create').href=toExam?path+'/exams':items.length?lessonPath(next||items[0]):courses
  if(c.exercises)link(side,t('Ejercicios','Exercises')+' ('+c.exercises+')',path+'/exercises')
  if(c.exams)link(side,t('Evaluaciones','Exams')+' ('+c.exams+')',path+'/exams')
  link(side,t('Mis certificados','My certificates'),home+'/certificates')
  link(side,t('Reseñas y vista completa','Reviews and full view'),path+'?vista=completa')
 }
 const main=el('courses')
 link(main,t('← Mis cursos','← My courses'),courses)
 add(main,'h2',t('Contenido del curso','Course content'))
 explorer(items,true,(list,l)=>{
  const item=add(list,'div','');item.className='entry'
  link(item,(l.sequence??'')+' · '+(l.title||t('Lección','Lesson')),lessonPath(l))
  if(l.description)add(item,'p',l.description)
  const label=teacher?state[l.status]:l.completed?t('✓ Completada','✓ Completed'):t('Pendiente','Pending')
  add(item,'p',label+(l.resources?' · '+l.resources+t(' materiales',' resources'):''))
  if(teacher)link(item,t('Vista previa','Preview'),path+'/preview/lessons/'+l.id)
 })
}
export function render(data){
 if(data.role!==role||!Array.isArray(data.courses)||!['student','teacher'].includes(role))throw Error()
 clear()
 document.body.classList.add('course-page')
 if(data.items===null)courseList(data)
 else detail(data.courses[0],data.items)
 el('status').textContent=''
 el('panel').hidden=false
 document.body.dataset.ready='true'
}
