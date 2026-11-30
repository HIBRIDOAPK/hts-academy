import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
const url=process.env.NEXT_PUBLIC_SUPABASE_URL
const key=process.env.SUPABASE_SERVICE_ROLE_KEY
assert.equal(process.env.HTS_DISPOSABLE_CI,'1')
assert(['http://127.0.0.1:54321','http://localhost:54321'].includes(url),'Only disposable loopback instance')
assert(key,'Missing local key')
const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})
const bucket=db.storage.from('lesson-resources')
const prefix='hts-backup-fixture/'+randomUUID()
const source=prefix+'/original.csv', restored=prefix+'/restored.csv'
const payload=Buffer.from('unit,exercise\n1,synthetic-recovery\n')
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
function check(result){if(result.error)throw result.error;return result.data}
try{
  check(await bucket.upload(source,payload,{contentType:'text/csv',upsert:false}))
  const copy=Buffer.from(await check(await bucket.download(source)).arrayBuffer())
  assert.equal(hash(copy),hash(payload))
  check(await bucket.remove([source]))
  const absent=await bucket.download(source)
  assert(absent.error,'Original object was not removed')
  check(await bucket.upload(restored,copy,{contentType:'text/csv',upsert:false}))
  assert.equal(hash(Buffer.from(await check(await bucket.download(restored)).arrayBuffer())),hash(payload))
  console.log('Synthetic private Storage object recovery: SHA-256 matches.')
}finally{
  check(await bucket.remove([source,restored]))
}
