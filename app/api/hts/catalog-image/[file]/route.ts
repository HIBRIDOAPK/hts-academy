import { createAdminClient } from '@/lib/supabase/admin'
import { isHtsPrivatePreview } from '@/lib/themes/hts-preview'
import { catalogBucket } from '@/lib/hts/commercial-catalog'
import { publishedImage } from '@/lib/hts/commercial-queries'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, {params}:{params:Promise<{file:string}>}) {
 const {file}=await params
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'}
 const missing=()=>new Response(null,{status:404,headers})
 if(!isHtsPrivatePreview()||!/^[a-z0-9][a-z0-9-]{0,80}\.webp$/.test(file))return missing()
 // The caller cannot choose a bucket, path or transformation. The anonymous
 // RLS projection must still reference this exact image at read time.
 if(!await publishedImage(file))return missing()
 const {data,error}=await createAdminClient().storage.from(catalogBucket).download(file)
 if(error||!data||data.type!=='image/webp'||data.size>262144)return missing()
 return new Response(data,{headers:{...headers,'Content-Type':'image/webp'}})
}
