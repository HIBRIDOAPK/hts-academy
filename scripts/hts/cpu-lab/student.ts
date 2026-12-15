// Experimental read-only projection. PostgREST always uses the student's own JWT.
import {authorize, fail, safe, type Bindings} from './access'
import {computeCourseAccess, type EntitlementRow} from '../../../lib/services/enrollment-service'
import {isChecklistDismissed, isTourCompleted, areToursEnabled} from '../../../lib/ui-state-keys'
import {withSlug} from '../../../lib/slug'

type Grant=EntitlementRow & {course_id:number}
type Course={course_id:number,title:string,lessons:{lesson_completions:{user_id:string}[]}[]}
type Exam={title:string,exam_date:string,course:{course_id:number}}

async function student(r: Request, env: Bindings) {
  const session=await authorize(r,env,'student')
  if(session instanceof Response)return session
  if(session.role!=='student')return fail(403)
  const {user,me,scope,selfRows:rows,selfCount:count}=session
  const now=encodeURIComponent(new Date().toISOString())
  const own=me+'&'+scope
  try{
    const available=rows<Grant>('entitlements?select=course_id,source_type,source_id,status,expires_at&'+own+'&status=eq.active')
      .then(grants=>{
        const ids=new Set<number>()
        for(const item of grants){
          if(!Number.isSafeInteger(item.course_id))throw Error('invalid course')
          if(computeCourseAccess([item]).hasAccess)ids.add(item.course_id)
        }
        if(ids.size>500)throw Error('too many courses')
        return ids
      })
    const [allowed,profiles,prefs,enrolled,completed,due,recent,plans,upcoming]=await Promise.all([
      available,
      rows<{full_name:string}>('profiles?select=full_name&id=eq.'+user.id),
      rows<{key:string,value:unknown}>('user_ui_state?select=key,value&'+me+'&key=in.(tours_enabled,tour:student-dashboard,checklist:student)'),
      available.then(ids=>ids.size?rows<{course:Course}>('enrollments?select=course:courses!inner(course_id,title,lessons(lesson_completions(user_id)))&'+own+
        '&status=eq.active&course.status=eq.published&course.deleted_at=is.null&course.'+scope+'&course_id=in.('+[...ids].join(',')+')&course.lessons.lesson_completions.'+me):[]),
      count('lesson_completions?select=lesson_id,lessons!inner(tenant_id)&'+me+'&lessons.'+scope),
      count('review_cards?select=id&'+own+'&suspended=eq.false&due_at=lte.'+now),
      rows<{score:number|null,submission_date:string}>('exam_submissions?select=score,submission_date&student_id=eq.'+user.id+'&'+scope+'&order=submission_date.desc&limit=5'),
      rows<{plan:{plan_name:string}|null}>('subscriptions?select=plan:plans!subscriptions_plan_id_fkey(plan_name)&'+own+'&subscription_status=eq.active&end_date=gte.'+now+'&order=end_date.desc&limit=1'),
      available.then(ids=>ids.size?rows<Exam>('exams?select=title,exam_date,course:courses!inner(course_id)&'+scope+
        '&course.'+scope+'&course_id=in.('+[...ids].join(',')+')&status=eq.published&course.status=eq.published&course.deleted_at=is.null&exam_date=gte.'+now+'&order=exam_date.asc&limit=3'):[])
    ])
    const state=Object.fromEntries(prefs.map(p=>[p.key,p.value]))
    const courses=enrolled.map(({course:c})=>{
      if(!allowed.has(c.course_id))throw Error('scope')
      const lessons=c.lessons.length
      const done=c.lessons.filter(l=>l.lesson_completions.some(row=>row.user_id===user.id)).length
      return {slug:withSlug(c.course_id,c.title),title:c.title,lessons,done,progress:lessons?Math.round(done*100/lessons):0}
    }).sort((a,b)=>b.progress-a.progress)
    return Response.json({role:'student',name:profiles[0]?.full_name??'',courses,completed,due,recent,
      plan:plans.length?(plans[0].plan?.plan_name||'HTS'):null,
      upcoming:upcoming.filter(e=>allowed.has(e.course.course_id)).map(e=>({title:e.title,at:e.exam_date})),
      checklist:!isChecklistDismissed(state,'student'),tour:areToursEnabled(state)&&!isTourCompleted(state,'student-dashboard')
    },{headers:safe})
  }catch{return fail(503)}
}
export default {fetch:student}
