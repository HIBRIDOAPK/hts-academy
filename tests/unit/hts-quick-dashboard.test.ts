import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadQuickDashboardCounts } from '@/lib/hts/quick-dashboard'

function fakeDb(failingIndex = -1) {
  const queries: {table: string; filters: unknown[][]; select: unknown[]}[] = []
  const db = { from(table: string) {
    const index = queries.length
    const q = { table, filters: [] as unknown[][], select: [] as unknown[] }
    queries.push(q)
    const builder = {
      select(...args: unknown[]) { q.select = args; return builder },
      eq(...args: unknown[]) { q.filters.push(args); return builder },
      is(...args: unknown[]) { q.filters.push(args); return builder },
      in(...args: unknown[]) { q.filters.push(args); return builder },
      then(resolve: (value: unknown) => void) {
        return Promise.resolve({ count: index, error: index === failingIndex ? { message: 'failed' } : null }).then(resolve)
      }
    }
    return builder
  } } as unknown as SupabaseClient
  return { db, queries }
}

describe('private HTS quick dashboard', () => {
  it('uses five count-only requests scoped to the given tenant', async () => {
    const {db,queries} = fakeDb()
    expect(await loadQuickDashboardCounts(db, 'tenant-1')).toEqual({students:0,teachers:1,published:2,drafts:3,payments:4})
    expect(queries).toHaveLength(5)
    for(const q of queries) {
      expect(q.filters).toContainEqual(['tenant_id','tenant-1'])
      expect(q.select[1]).toEqual({count:'exact',head:true})
    }
    expect(queries[0].filters).toContainEqual(['role','student'])
    expect(queries[1].filters).toContainEqual(['role','teacher'])
    expect(queries[2].filters).toContainEqual(['deleted_at',null])
    expect(queries[3].filters).toContainEqual(['status','draft'])
  })
  it('never reports a failed count as zero', async () => {
    const {db} = fakeDb(4)
    expect((await loadQuickDashboardCounts(db,'tenant-2')).payments).toBeNull()
  })
})
