import {authorize,fail,safe,type Bindings} from './access'


async function teacher(r:Request,env:Bindings){
  const session=await authorize(r,env,'teacher')
  if(session instanceof Response)return session
  const {user,data,options}=session
  if(!Array.isArray(data.activity)||!Number.isSafeInteger(data.submissions))return fail(503)
  return Response.json({...data,...options,user,role:'teacher'},{headers:safe})
}
export default {fetch:teacher}
