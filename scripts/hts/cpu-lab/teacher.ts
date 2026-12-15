import {authorize, fail, safe, uuid, type Bindings, type Read} from './access'
import {isChecklistDismissed, isTourCompleted, areToursEnabled} from '../../../lib/ui-state-keys'

type Profile = { id: string; full_name: string | null }
type Course = {
  course_id: number; title: string; status: string
  lessons: { count: number }[]; enrolled: { count: number }[]
}
type Activity = { user_id: string; course_id: number; enrollment_date: string }

export async function teacher(r: Request, env: Bindings, read?:Read): Promise<Response> {
  const session=await authorize(r,env,'teacher',read)
  if(session instanceof Response) return session
  if(session.role!=='teacher') return fail(403)
  const {user,me,scope,rows,request}=session
  try {
    // The authenticated identity and live membership above are mandatory for every service read.
    const [profiles, prefs, courses] = await Promise.all([
      rows<Profile>('profiles?select=full_name&id=eq.'+user.id,true),
      rows<{key:string;value:unknown}>('user_ui_state?select=key,value&'+me+'&key=in.(tours_enabled,tour:teacher-dashboard,checklist:teacher)'),
      rows<Course>('courses?select=course_id,title,status,assigned:course_teacher_assignments!course_teacher_assignments_course_id_fkey(),lessons(count),enrolled:enrollments(count)&'+scope+
        '&assigned.'+scope+'&assigned.teacher_id=eq.'+user.id+'&assigned.status=eq.active&enrolled.'+scope+
        '&or=(author_id.eq.'+user.id+',assigned.not.is.null)&order=created_at.desc',true)
    ])
    const ids = courses.map(c=>c.course_id)
    if (ids.length>500 || ids.some(id=>!Number.isSafeInteger(id))) return fail(503)
    const subset='course_id=in.('+ids.join(',')+')'
    const [activity, submissions] = await Promise.all([
      courses.some(c=>c.enrolled[0]?.count>0)
        ? rows<Activity>('enrollments?select=user_id,course_id,enrollment_date&'+scope+'&'+subset+'&order=enrollment_date.desc&limit=5',true) : [],
      ids.length ? request('/rest/v1/exam_submissions?select=submission_id,exams!inner(course_id)&'+scope+'&exams.'+subset,true,true) : null
    ])
    const count = submissions?.headers.get('content-range')?.split('/')[1]
    if (submissions && (!submissions.ok || !count || !/^\d+$/.test(count))) return fail(503)
    if (activity.some(a=>!ids.includes(a.course_id)||!uuid.test(a.user_id))) return fail(503)
    const people=activity.length ? await rows<Profile>('profiles?select=id,full_name&id=in.('+activity.map(a=>a.user_id).join(',')+')',true) : []
    const state = Object.fromEntries(prefs.map(p=>[p.key,p.value]))
    return Response.json({
      role:'teacher', name:profiles[0]?.full_name ?? '',
      checklist:!isChecklistDismissed(state,'teacher'),
      tour:areToursEnabled(state) && !isTourCompleted(state,'teacher-dashboard'),
      courses:courses.map(c=>({id:c.course_id,title:c.title,status:c.status,lessons:c.lessons[0].count,enrolled:c.enrolled[0].count})),
      activity:activity.map(a=>({course:a.course_id,at:a.enrollment_date,student:people.find(p=>p.id===a.user_id)?.full_name ?? ''})),
      submissions:Number(count??0)
    },{headers:safe})
  } catch { return fail(503) }
}
export default { fetch: (request:Request,env:Bindings) => teacher(request,env) }
