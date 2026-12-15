import {authorize, fail, safe, type Bindings} from './access'

async function admin(r: Request, env: Bindings) {
  const session=await authorize(r,env,'admin')
  if(session instanceof Response)return session
  const {user,scope,count}=session
  try {
    const members='tenant_users?select=user_id&'+scope+'&status=eq.active&role=eq.'
    const courses='courses?select=course_id&'+scope+'&deleted_at=is.null&status=eq.'
    const [students,teachers,published,drafts,payments]=await Promise.all([
      count(members+'student'),count(members+'teacher'),count(courses+'published'),count(courses+'draft'),
      count('payment_requests?select=*&'+scope+'&status=in.(pending,contacted,payment_received)')
    ])
    return Response.json({role:'admin',admissions:env.HTS_PRIVATE_PREVIEW==='true'&&env.HTS_ADMISSIONS_ENABLED==='true',user,students,teachers,published,drafts,payments},{headers:safe})
  }catch{return fail(503)}
}
export default {fetch:admin}
