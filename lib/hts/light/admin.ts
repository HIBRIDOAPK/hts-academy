import {authorize,fail,safe,type Bindings} from './access'


async function admin(r:Request,env:Bindings){
  const session=await authorize(r,env,'admin')
  if(session instanceof Response)return session
  const {user,data,options}=session
  if(!['students','teachers','published','drafts','payments'].every(k=>Number.isSafeInteger(data[k])))return fail(503)
  data.admissions=env.HTS_PRIVATE_PREVIEW==='true'&&env.HTS_ADMISSIONS_ENABLED==='true'
  return Response.json({...data,...options,user,role:'admin'},{headers:safe})
}
export default {fetch:admin}
