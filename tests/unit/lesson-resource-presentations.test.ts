import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('PowerPoint lesson resources', () => {
  it('allows both formats in the form, action, and private bucket migration', () => {
    const form = readFileSync('components/teacher/lesson-resources-manager.tsx', 'utf8')
    const action = readFileSync('app/actions/teacher/lesson-resources.ts', 'utf8')
    const migration = readFileSync('supabase/migrations/20261130022707_lesson_resource_powerpoint.sql', 'utf8')
    expect(form).toContain('.ppt,.pptx')
    for (const mime of ['application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation']) {
      expect(action).toContain(mime)
      expect(migration).toContain(mime)
    }
    expect(migration).toContain("WHERE id = 'lesson-resources'")
    expect(migration).not.toMatch(/\b(public|file_size_limit)\s*=/i)
  })
})
