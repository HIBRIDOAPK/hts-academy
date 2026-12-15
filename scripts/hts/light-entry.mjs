// Isolated build entry. Never selected by the standard release pipeline.
import previous from './hts-release.js'

export default {
 async fetch(request, env, context) {
  const url=new URL(request.url)
  if(url.origin!==env.ORIGIN || !env.ORIGIN || env.HTS_PRIVATE_PREVIEW!=='true')
    return new Response(null,{status:404,headers:{'Cache-Control':'private, no-store'}})
  if(env.LIGHT_ENABLED==='true' && /^\/(?:api\/hts\/(?:(?:teacher|student|admin)-summary|(?:teacher|student)-courses(?:\/\d+)?)|(?:es|en)\/dashboard\/(?:admin|(?:teacher|student)(?:\/courses(?:\/[\da-z-]+)?)?))$/.test(url.pathname)){
    const {handle}=await import('./hts-light.js')
    const result=await handle(request,env)
    if(result)return result
  }
  return previous.fetch(request,env,context)
 }
}
