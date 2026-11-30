import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  role: 'teacher' as 'teacher' | 'student' | 'admin' | null,
  user: 'author',
  upload: vi.fn(),
  remove: vi.fn(),
  insert: vi.fn(),
  orderError: null as null | { message: string },
  insertError: null as null | { message: string },
}))
vi.mock('@/lib/supabase/tenant', () => ({
  getCurrentTenantId: async () => 'tenant-a',
  getCurrentUserId: async () => state.user,
}))
vi.mock('@/lib/supabase/get-user-role', () => ({
  getActiveMemberRole: async () => state.role,
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    const q = { select: () => q, eq: () => q, single: async () => ({
      data: { id: 1, course_id: 2, courses: { author_id: 'author' } }, error: null,
    }) }
    return { from: () => q }
  },
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => {
    const q = {
      select: () => q, eq: () => q, order: () => q,
      limit: async () => ({ data: [], error: state.orderError }),
      insert: (row: unknown) => { state.insert(row); return q },
      single: async () => ({ data: { id: 1, file_name: 'guide.pdf' }, error: state.insertError }),
    }
    return {
      storage: { from: () => ({ upload: state.upload, remove: state.remove }) },
      from: () => q,
    }
  },
}))
import { uploadLessonResource } from '@/app/actions/teacher/lesson-resources'
function file() {
  const fd = new FormData()
  fd.set('file', new File(['%PDF-1.4 synthetic'], 'guide.pdf', { type: 'application/pdf' }))
  return fd
}
beforeEach(() => {
  state.role = 'teacher'
  state.user = 'author'
  state.orderError = null
  state.insertError = null
  state.upload.mockReset().mockResolvedValue({ error: null })
  state.remove.mockReset().mockResolvedValue({ error: null })
  state.insert.mockReset()
})
describe('HTS private lesson resource upload', () => {
  it.each([null, 'student'] as const)('rejects an author without active staff role: %s', async role => {
    state.role = role
    expect((await uploadLessonResource(1, file())).success).toBe(false)
    expect(state.upload).not.toHaveBeenCalled()
  })
  it('rejects an active teacher who is not the course author', async () => {
    state.user = 'another-teacher'
    expect((await uploadLessonResource(1, file())).success).toBe(false)
    expect(state.upload).not.toHaveBeenCalled()
  })
  it('allows an active author', async () => {
    expect((await uploadLessonResource(1, file())).success).toBe(true)
    expect(state.insert).toHaveBeenCalledOnce()
    expect(state.remove).not.toHaveBeenCalled()
  })
  it('allows an active admin', async () => {
    state.role = 'admin'
    state.user = 'another-admin'
    expect((await uploadLessonResource(1, file())).success).toBe(true)
  })
  it('cleans up the uploaded object if metadata insertion fails', async () => {
    state.insertError = { message: 'metadata failed' }
    expect((await uploadLessonResource(1, file())).success).toBe(false)
    expect(state.remove).toHaveBeenCalledWith([state.upload.mock.calls[0][0]])
  })
  it('cleans up the uploaded object if display order lookup fails', async () => {
    state.orderError = { message: 'lookup failed' }
    expect((await uploadLessonResource(1, file())).success).toBe(false)
    expect(state.insert).not.toHaveBeenCalled()
    expect(state.remove).toHaveBeenCalledWith([state.upload.mock.calls[0][0]])
  })
})
