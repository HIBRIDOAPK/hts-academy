// Node 24. See pilot-check.py for the independent QR check. Run only against
// local Supabase with Storage and the candidate SQL already installed.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdirSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {tenant_id, service, client, data, routes, dispatch} from './pilot-runtime.mjs'

const out = process.env.HTS_RESULTS
mkdirSync(out, {recursive: true})
const report = {
  scope: 'Local, Supabase Auth, PostgREST, Storage y controladores Next en proceso. Sin navegador ni correo.',
  passed: [],
}
const users = []
const files = []
let created = false
let stage = 'institución'
function pass(check) {
  report.passed.push(check)
  console.log('OK', check)
}
const slug = 'piloto-'+tenant_id.slice(0, 8)
const studentName = 'Alumno de ensayo'
const title = 'SIMULACIÓN SIN VALIDEZ · Curso de prueba'
const content = '# Registro de datos\n\nEl lote de prueba tiene tres elementos.\n\n| Lote | Cantidad |\n|---|---|\n| A | 3 |\n\nFin de la lección de ensayo.'
const material = 'Lote,Cantidad\r\nA,3\r\n'
const membership = actor => ({user_id: actor.id, tenant_id, role: actor.role, status: 'active'})
const dashboard = async actor => data(await actor.sdk.rpc('hts_dashboard_snapshot', {p_tenant: tenant_id, p_role: actor.role}).single()).payload
const signIn = async actor => {
  actor.jar = new Map()
  actor.sdk = client(actor.jar)
  const {user} = data(await actor.sdk.auth.signInWithPassword({email: actor.email, password: actor.password}))
  assert.equal(user.id, actor.id)
  const session = data(await actor.sdk.rpc('hts_current_session').single())
  assert.equal(session.institution, tenant_id)
  assert.equal(session.role, actor.role)
  assert(session.verified)
}
const signOut = async actor => {
  data(await actor.sdk.auth.signOut({scope: 'local'}))
  assert.equal(data(await actor.sdk.auth.getSession()).session, null)
}

async function account(role, admin) {
  const i = users.length
  const email = slug+'-'+i+'@example.invalid'
  const password = randomUUID()+'Q!3'
  const full_name = role === 'student' ? studentName+' '+(i-1) : 'Ensayo '+role
  // Auth Admin generates an invitation locally without dispatching mail.
  const {user, properties} = data(await service.auth.admin.generateLink({
    type: 'invite', email, options: {data: {full_name, preferred_tenant_id: tenant_id}}
  }))
  const actor = {id: user.id, role, email, password}
  users.push(actor)
  data(await (admin?.sdk ?? service).from('tenant_users').upsert(membership(actor), {onConflict: 'tenant_id,user_id'}))
  const auth = client(new Map()).auth
  data(await auth.verifyOtp({token_hash: properties.hashed_token, type: 'invite'}))
  data(await auth.updateUser({password}))
  data(await auth.signOut({scope: 'local'}))
  await signIn(actor)
  return actor
}

async function pilot() {
  data(await service.from('tenants').insert({id: tenant_id, slug, name: 'Piloto local de ensayo', billing_mode: 'internal'}))
  created = true
  stage = 'alta y activación local'
  const admin = await account('admin')
  const teacher = await account('teacher', admin)
  const students = []
  for (let i=0; i<5; i++) students.push(await account('student', admin))
  const [first, second, third, fourth, fifth] = students
  const head = await dashboard(admin)
  assert.equal(head.students, 5)
  assert.equal(head.teachers, 1)
  pass('Una institución, un administrador, un docente y cinco alumnos activados con contraseña')
  stage = 'cambio de rol'
  const setRole = (actor, target, roles) => dispatch(actor, '/es/dashboard/admin/users', () => routes.roles(target.id,roles))
  const original = data(await service.from('user_roles').select('role').eq('user_id',fifth.id))
  assert.equal((await setRole(admin,admin,['student'])).success,false)
  assert.equal((await setRole(first,first,['admin'])).success,false)
  assert.equal((await setRole(teacher,first,['admin'])).success,false)
  assert.equal((await setRole(admin,fifth,['student','admin'])).success,false)
  assert.equal((await setRole(admin,{id:randomUUID()},['admin'])).success,false)
  for (const role of ['teacher','student']) {
    assert.equal((await setRole(admin,fifth,[role])).success,true)
    assert.equal(data(await fifth.sdk.rpc('hts_current_session').single()).role,role)
    assert.deepEqual(data(await service.from('user_roles').select('role').eq('user_id',fifth.id)),original)
  }
  pass('Rol institucional persistente, sin cambios globales y sin permisos para alumno, docente o cambio propio')

  stage = 'asignación de curso'
  const {course_id} = data(await admin.sdk.from('courses').insert({
    tenant_id, title, author_id: admin.id, status: 'published', published_at: new Date().toISOString(),
    description: 'Curso sintético para el laboratorio privado.'
  }).select('course_id').single())
  assert.notEqual(course_id, 1001)
  const assignment = {tenant_id, course_id, teacher_id: teacher.id, assigned_by: admin.id, status: 'active'}
  data(await admin.sdk.from('course_teacher_assignments').insert(assignment))
  const {id: lesson_id} = data(await teacher.sdk.from('lessons').insert({
    tenant_id, course_id, sequence: 1, title: 'Leer el lote de ensayo', content, status: 'published'
  }).select('id').single())
  const {exam_id} = data(await teacher.sdk.from('exams').insert({
    tenant_id, course_id, title: 'Control de ensayo', duration: 10, created_by: teacher.id, status: 'published', sequence: 2
  }).select('exam_id').single())
  const questions = data(await teacher.sdk.from('exam_questions').insert([
    {exam_id, question_type:'multiple_choice', question_text:'¿Cuántos elementos hay?', points: 7, sequence: 1},
    {exam_id, question_type:'multiple_choice', question_text:'¿Qué lote se analizó?', points: 3, sequence: 2}
  ]).select('question_id,sequence').order('sequence'))
  const [q1,q2] = questions.map(q=>q.question_id)
  const options = data(await teacher.sdk.from('question_options').insert([
    {question_id:q1, option_text:'3', is_correct:true}, {question_id:q1, option_text:'8', is_correct:false},
    {question_id:q2, option_text:'A', is_correct:true}, {question_id:q2, option_text:'B', is_correct:false}
  ]).select('option_text,option_id'))
  const ids = Object.fromEntries(options.map(o=>[o.option_text, String(o.option_id)]))
  data(await teacher.sdk.from('certificate_templates').insert({
    tenant_id, course_id, template_name:'Ensayo local', issuer_name:'ENSAYO LOCAL SIN VALIDEZ', created_by: teacher.id,
    is_active:true, min_lesson_completion_pct:100, min_exam_pass_score:70, requires_all_exams:true, allow_revocation:true
  }))
  pass('Administrador asigna curso y docente asignado prepara lección, examen y plantilla de prueba')

  stage = 'subida privada'
  const form = new FormData()
  form.set('file', new File([material], 'prueba.csv', {type:'text/csv'}))
  const upload = await dispatch(teacher, '/es/dashboard/teacher', () => routes.upload(lesson_id, form))
  assert.equal(upload.success, true, upload.error)
  const resourceId = upload.data.id
  const resource = data(await teacher.sdk.from('lesson_resources').select('file_path').eq('id',resourceId).single())
  assert(resource.file_path.startsWith(tenant_id+'/'))
  files.push(resource.file_path)
  const resourceURL = actor => dispatch(actor, '/api/lessons/'+lesson_id+'/resources/'+resourceId+'/url',
    routes.resource, {lessonId:String(lesson_id), resourceId:String(resourceId)})
  assert.equal((await resourceURL(first)).status, 403)
  const denied = await first.sdk.rpc('submit_exam', {p_exam_id:exam_id,p_answers:{}})
  assert.equal(denied.error?.code, '42501')
  pass('Material privado y examen inaccesibles sin matrícula')

  stage = 'matrículas de ensayo'
  // These are privileged fixtures, not a test of the administrator UI.
  const enrollments = students.map(({id}) => ({tenant_id, course_id,user_id:id,status:'active'}))
  data(await service.from('entitlements').insert(enrollments.map(row=>({...row,source_type:'admin_grant'}))))
  data(await service.from('enrollments').insert(enrollments))
  assert.equal((await dashboard(teacher)).courses.find(c=>c.id===course_id).enrolled, 5)
  for (const s of students) {
    assert.equal((await dashboard(s)).courses[0].course_id, course_id)
    const row = data(await s.sdk.from('lessons').select('content').eq('id',lesson_id).single())
    assert.equal(row.content, content)
  }
  pass('Cinco matrículas de ensayo por servicio, paneles y texto completo de la lección bajo RLS')
  stage = 'descargas con firma'
  for (const actor of [first,admin,teacher]) {
    const response = await resourceURL(actor)
    assert.equal(response.status, 200, actor.role+' status '+response.status)
    const {url} = await response.json()
    const downloaded = await fetch(url)
    assert.equal(downloaded.status, 200)
    assert.equal(await downloaded.text(), material)
  }
  pass('Descarga privada con contenido íntegro por alumno, docente asignado y administrador')
  await exams({admin, teacher, first, second, third, fourth, fifth, course_id, lesson_id, exam_id, q1, q2, ids})
}

async function exams({admin, teacher, first, second, third, fourth, fifth, course_id, lesson_id, exam_id, q1, q2, ids}) {
  stage = 'progreso y evaluación'
  const complete = actor => actor.sdk.from('lesson_completions')
    .upsert({user_id:actor.id,lesson_id},{onConflict:'user_id,lesson_id',ignoreDuplicates:true})
  const issue = actor => actor.sdk.rpc('issue_certificate_if_eligible',{p_user_id:actor.id,p_course_id:course_id})
  for (const actor of [first,second,third]) data(await complete(actor))
  data(await complete(first))
  assert.equal((await dashboard(first)).completed, 1)
  assert.equal(data(await issue(first)).success, false)
  for (const staff of [admin,teacher]) {
    const rows = data(await staff.sdk.from('lesson_completions').select('user_id,lesson:lessons!inner(id,tenant_id,title,course:courses(course_id,title))')
      .eq('lesson.tenant_id', tenant_id).eq('lesson_id',lesson_id))
    assert.equal(rows.length,3)
    const list = data(await staff.sdk.from('enrollments').select('user_id,course:courses(course_id,title,status)')
      .eq('tenant_id',tenant_id).order('enrollment_date',{ascending:false}))
    assert.equal(list.length, 5)
  }
  pass('Avance sin duplicados, consultas administrativas y docentes, sin emisión antes del examen')
  const exam = data(await first.sdk.from('exams').select('duration,exam_questions(question_id,correct_answer,question_options(option_id,option_text,is_correct))')
    .eq('exam_id',exam_id).single())
  assert.equal(exam.duration,10)
  assert.equal(exam.exam_questions.length,2)
  for (const q of exam.exam_questions) {
    assert.equal(q.correct_answer,null)
    assert.equal(q.question_options.length,2)
    assert(q.question_options.every(o=>!o.is_correct))
  }
  assert.deepEqual(data(await first.sdk.from('exam_grading_secrets').select('question_id').eq('exam_id',exam_id)),[])
  pass('Dos preguntas, duración configurada y claves ocultas antes de calificar')
  stage = 'entrega y calificación'
  const marks = []
  for (const [student, one, two, score] of [[first,'3','A',100],[second,'3','B',70],[third,'8','A',30],[fourth,'3','A',100]]) {
    const answers = {[q1]:ids[one],[q2]:ids[two]}
    const submit = a => student.sdk.rpc('submit_exam',{p_exam_id:exam_id,p_answers:a})
    const submissionId = data(await submit(answers))
    assert.equal(data(await submit({})), submissionId)
    const key = () => student.sdk.rpc('get_exam_answer_key',{p_submission_id:submissionId})
    assert.deepEqual(data(await key()),[])
    const stored = data(await student.sdk.from('exam_answers').select('question_id,answer_text').eq('submission_id', submissionId))
    assert.deepEqual(Object.fromEntries(stored.map(a=>[a.question_id,a.answer_text])),answers)
    const grade = actor => dispatch(actor, '/api/exams/'+exam_id+'/grade',routes.submitGrade,{examId:String(exam_id)},{submissionId,locale:'es'})
    if (student===first) assert.equal((await grade(fifth)).status,404)
    const response = await grade(student)
    assert.equal(response.status,200)
    assert.equal((await response.json()).score,score)
    assert.equal((await grade(student)).status,409)
    assert.equal(data(await key()).length,2)
    const update = await student.sdk.from('exam_scores').update({score:0}).eq('submission_id',submissionId).select('score')
    assert(update.error?.code==='42501' || (!update.error && update.data.length===0))
    const own = data(await student.sdk.from('exam_scores').select('score').eq('submission_id',submissionId).single())
    assert.equal(own.score,score)
    marks.push(score)
  }
  for (const staff of [admin,teacher]) {
    const rows = data(await staff.sdk.from('exam_scores').select('score').eq('exam_id',exam_id).order('submission_id'))
    assert.deepEqual(rows.map(r=>r.score),marks)
  }
  assert.deepEqual(data(await fifth.sdk.from('exam_scores').select('score').eq('exam_id',exam_id)),[])
  report.marks = marks
  pass('Respuestas persistentes, reintento sin reemplazo, cuatro notas de servidor y lecturas por rol')
  stage = 'criterios de certificación'
  const certificates = actor => actor.sdk.from('certificates').select('certificate_id,user_id,verification_code,revoked_at')
    .eq('tenant_id',tenant_id).eq('course_id',course_id)
  const issued = data(await certificates(admin))
  assert.equal(issued.length,2)
  assert(issued.some(c=>c.user_id===first.id))
  assert(issued.some(c=>c.user_id===second.id))
  assert.equal(data(await issue(third)).success,false)
  assert.equal(data(await issue(fourth)).success,false)
  assert.equal(data(await issue(first)).success,false)
  pass('Solo se emiten dos certificados de ensayo con el 100 % de las lecciones y nota mínima de 70')
  await signOut(first)
  await signIn(first)
  const fresh = await dashboard(first)
  assert.equal(fresh.completed,1)
  assert.equal(fresh.recent[0].score,100)
  const certificate = data(await certificates(first).single())
  pass('Reingreso con contraseña, avance, nota y certificado persistentes')

  stage = 'PDF de prueba y lectura óptica del QR'
  const id = certificate.certificate_id
  const code = certificate.verification_code
  const download = (actor,format='pdf') => dispatch(actor,'/api/certificates/'+id+'?format='+format,routes.certificate,{id})
  const verify = async () => (await dispatch(null,'/api/certificates/verify/'+code,routes.verify,{code})).json()
  assert.equal((await download(fifth)).status,404)
  assert.equal((await download(teacher)).status,403)
  assert.equal((await download(admin,'html')).status,200)
  const response = await download(first)
  assert.equal(response.status,200)
  assert.equal(response.headers.get('content-type'),'application/pdf')
  assert.match(response.headers.get('cache-control'),/no-store/)
  const bytes = Buffer.from(await response.arrayBuffer())
  assert.equal(bytes.subarray(0,5).toString(),'%PDF-')
  report.pdfBytes = bytes.length
  const qr = spawnSync('python',[fileURLToPath(new URL('./pilot-check.py',import.meta.url))],{input:bytes,encoding:'utf8'})
  if (qr.status !== 0) throw new Error('Lector QR: '+qr.stderr?.trim().split('\n').pop())
  assert(qr.stdout === process.env.NEXT_PUBLIC_APP_URL+'/verify/'+code, 'El QR no coincide con el código emitido')
  const valid = await verify()
  assert(valid.found && valid.valid && valid.certificate.id===id)
  pass('PDF de una página, QR decodificado desde la página renderizada y verificación válida por código')

  stage = 'revocación'
  const revoke = actor => actor.sdk.from('certificates').update({
    revoked_at:new Date().toISOString(), revoked_by:actor.id, revoke_reason:'Fin de la prueba'
  }).eq('certificate_id',id).select('revoked_at')
  for (const actor of [teacher,first]) {
    const denied = await revoke(actor)
    assert(denied.error?.code==='42501' || (!denied.error && denied.data.length===0))
  }
  assert(data(await revoke(admin).single()).revoked_at)
  const after = await verify()
  assert(after.found && !after.valid && after.revoked)
  assert.equal((await download(first)).status,410)
  assert(data(await certificates(first).single()).revoked_at)
  pass('Revocación solo administrativa, verificación revocada y descarga posterior 410')
  stage = 'protección tras la revocación'
  const replacement = sdk => sdk.rpc('issue_certificate_if_eligible',{p_user_id:first.id,p_course_id:course_id})
  const reissue = data(await issue(first))
  report.reissuedAfterRevocation = reissue.success
  assert.equal(reissue.reason,'Certificate revoked')
  assert.equal(data(await replacement(service)).success,false)
  assert.equal(data(await replacement(teacher.sdk)).success,false)
  const results = await Promise.all([replacement(admin.sdk),replacement(admin.sdk),issue(first)])
  assert.deepEqual(results.map(r=>data(r).success).sort(), [false,false,true])
  assert.equal(data(results[2]).success,false)
  const history = data(await certificates(first))
  assert.equal(history.length,2)
  assert.equal(history.filter(c=>!c.revoked_at && c.verification_code!==code).length,1)
  assert.equal((await verify()).revoked,true)
  pass('Reposición por administrador, una emisión en tres solicitudes simultáneas y QR anterior revocado')
  for (const actor of users) await signOut(actor)
  pass('Siete sesiones cerradas')
  assert.equal(report.reissuedAfterRevocation, false)
  pass('No se permite una nueva emisión automática tras la revocación')
}

async function cleanup() {
  if (!created) return
  if (files.length) data(await service.storage.from('lesson-resources').remove(files))
  for (const {id} of [...users].reverse()) data(await service.auth.admin.deleteUser(id))
  for (const table of ['notifications','certificate_templates','gamification_profiles','community_posts']) {
    data(await service.from(table).delete().eq('tenant_id', tenant_id))
  }
  data(await service.from('tenants').delete().eq('id',tenant_id).eq('slug',slug).select('id').single())
}

try {
  await pilot()
  report.completed = true
} catch (error) {
  report.completed = false
  report.failedStage = stage
  console.error('Fallo', stage, error.message.slice(0,150), error.stack?.match(/pilot\.mjs:\d+:\d+/)?.[0])
  process.exitCode = 1
} finally {
  try {
    await cleanup()
    report.cleaned = true
  } catch (error) {
    report.cleaned = false
    console.error('Revisar solo la institución de prueba', slug, error.message)
    process.exitCode = 1
  }
  writeFileSync(join(out,'pilot.json'), JSON.stringify(report,null,2)+'\n')
}
