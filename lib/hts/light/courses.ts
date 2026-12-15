import {fail,readSnapshot,safe,type Bindings} from './access'
import {withSlug} from '../../slug'

export type CourseRole='teacher'|'student'

type Summary={id:number,title:string,lessons:number,done:number,exams:number,passed:number,status:string}
type Lesson={id:number,course_id:number,title:string,status:string,completed:boolean}

const positive=(value:number)=>Number.isSafeInteger(value)&&value>0
const count=(value:number)=>Number.isSafeInteger(value)&&value>=0

export async function courseSnapshot(r:Request,env:Bindings,role:CourseRole,id:number|null){
  const session=await readSnapshot(r,env,role,{kind:'courses',id})
  if(session instanceof Response)return session
  const {user,payload}=session
  const courses=payload.courses as Summary[]
  const items=payload.items as Lesson[]|null
  if(!Array.isArray(courses)||courses.some(c=>!c||!positive(c.id)||typeof c.title!=='string'||
    !count(c.lessons)||!count(c.done)||c.done>c.lessons||!count(c.exams)||!count(c.passed)||
    c.passed>c.exams||(role==='student'&&c.status!=='published')))return fail(503)
  if(id!==null){
    if(!courses.length)return fail(404)
    if(courses.length!==1||courses[0].id!==id||!Array.isArray(items)||items.length!==courses[0].lessons||
      items.some(l=>!l||!positive(l.id)||l.course_id!==id||typeof l.completed!=='boolean'||
        (role==='student'&&l.status!=='published')))return fail(503)
  }else if(items!==null)return fail(503)
  const slug=(row:{id:number,title:string})=>role==='student'?withSlug(row.id,row.title):String(row.id)
  return Response.json({
    user,role,certificates:payload.certificates,
    courses:courses.map(c=>({...c,slug:slug(c)})),
    items:items?.map(l=>({...l,slug:slug(l)}))??null,
  },{headers:safe})
}
