import {createClient} from '../../../supabase/client'
import {rememberDevice} from '../../session-policy'
const db=createClient()
export async function logout(){
 const {error}=await db.auth.signOut({scope:'local'})
 if(error)throw error
 rememberDevice(false)
}
export async function renew(){
 const {data,error}=await db.auth.getSession()
 // Supabase renews expired sessions. The Worker authorizes the next read again.
 return !error&&!!data.session
}
export async function persist(user,key,value){
 const {error}=await db.from('user_ui_state').upsert({user_id:user.id,key,value},{onConflict:'user_id,key'})
 if(error)throw error
}
function own(user){
 return db.from('user_notifications').select('id,in_app_read,notification:notifications!inner(title,content,tenant_id)')
 .eq('user_id',user.id).eq('notification.tenant_id',user.institution).not('dismissed','is',true)
}
export async function notices(user){
 const {data,error}=await own(user).order('created_at',{ascending:false}).limit(8)
 if(error)throw error
 return data
}
export async function markRead(user){
 for(let batch=0;batch<20;batch++){
  const {data,error}=await own(user).eq('in_app_read',false).order('id').limit(100)
  if(error)throw error
  if(!data.length)return
  const result=await db.from('user_notifications').update({in_app_read:true}).eq('user_id',user.id).in('id',data.map(row=>row.id)).select('id')
  if(result.error||result.data.length!==data.length)throw Error()
  if(data.length<100)return
 }
 throw Error()
}
