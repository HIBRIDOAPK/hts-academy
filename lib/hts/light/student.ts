import {authorize,fail,safe,type Bindings} from './access'
import {withSlug} from '../../slug'

async function student(r:Request,env:Bindings){
  const session=await authorize(r,env,'student')
  if(session instanceof Response)return session
  const {user,data,options}=session
  if(!Array.isArray(data.upcoming)||!Array.isArray(data.recent))return fail(503)
  const courses=data.courses as {course_id:number,title:string,lessons:number,done:number}[]
  if(courses.some(c=>!Number.isSafeInteger(c.course_id)||!Number.isSafeInteger(c.lessons)||!Number.isSafeInteger(c.done)||c.done>c.lessons))return fail(503)
  data.courses=courses.map(({course_id,...c})=>({...c,slug:withSlug(course_id,c.title),
    progress:c.lessons?Math.round(c.done*100/c.lessons):0})).sort((a,b)=>b.progress-a.progress)
  return Response.json({...data,...options,user,role:'student'},{headers:safe})
}
export default {fetch:student}
