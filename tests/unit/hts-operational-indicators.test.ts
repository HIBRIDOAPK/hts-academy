import {describe,it,expect,vi} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import {loadOperationalIndicators} from '@/lib/hts/operational-indicators'
vi.mock('@/lib/hts/quick-dashboard',()=>({loadQuickDashboardCounts:async()=>({students:2,teachers:1,published:3,drafts:0,payments:0})}))
describe('HTS operational indicators',()=>{
 it('uses exact counts for the tenant and preserves unavailable values',async()=>{
  const queries:{table:string;filters:unknown[][];select:unknown[]}[]=[]
  const db={from(table:string){
   const query={table,filters:[] as unknown[][],select:[] as unknown[]};queries.push(query)
   const builder={select(...args:unknown[]){query.select=args;return builder},eq(...args:unknown[]){query.filters.push(args);return builder},then(resolve:(v:unknown)=>void){return Promise.resolve({count:table==='exams'?null:4,error:table==='exams'?{message:'unavailable'}:null}).then(resolve)}}
   return builder
  }} as unknown as SupabaseClient
  expect(await loadOperationalIndicators(db,'tenant-a')).toEqual({students:2,teachers:1,published:3,drafts:0,payments:0,enrollments:4,lessons:4,exams:null,review:4})
  expect(queries).toHaveLength(4)
  for(const q of queries){expect(q.filters).toContainEqual(['tenant_id','tenant-a']);expect(q.select[1]).toEqual({count:'exact',head:true})}
  expect(queries.find(q=>q.table==='exam_submissions')?.filters).toContainEqual(['review_status','pending_teacher_review'])
 })
})
