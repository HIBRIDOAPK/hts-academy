// Disposable Supabase integration rehearsal. No actual HTS materials, accounts or money.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const service = process.env.SUPABASE_SERVICE_ROLE_KEY
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_OR_ANON_KEY
if (process.env.HTS_DISPOSABLE_CI !== '1' || !['http://127.0.0.1:54321', 'http://localhost:54321'].includes(url) || !service || !publicKey) {
  throw new Error('Requires a disposable local Supabase instance; no hosted access allowed.')
}
const clientOptions = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } }
const db = createClient(url, service, clientOptions)
const student = createClient(url, publicKey, clientOptions)
const anonymous = createClient(url, publicKey, clientOptions)
const tenant = randomUUID()
const suffix = tenant.slice(0, 8)

function checked(result, label) {
  if (result.error) throw new Error(label + ': ' + result.error.message)
  return result.data
}
function assertHidden(result, label) {
  // A denied SELECT may return an empty array through RLS, or a permission error.
  if (result.error) {
    assert.equal(result.error.code, '42501', label + ': unexpected error')
  } else {
    assert.deepEqual(result.data, [], label)
  }
}
async function makeUser(role) {
  const email = 'hts-lab-' + suffix + '-' + role + '@example.invalid'
  const password = randomUUID() + 'Aa!9'
  const { user } = checked(await db.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { full_name: 'Synthetic ' + role },
    app_metadata: { tenant_id: tenant },
  }), 'create synthetic ' + role)
  assert(user?.id)
  const existing = checked(await db.from('tenant_users').select('id').eq('tenant_id', tenant).eq('user_id', user.id).maybeSingle(), 'membership')
  const membership = { tenant_id: tenant, user_id: user.id, role, status: 'active' }
  if (existing) {
    checked(await db.from('tenant_users').update(membership).eq('id', existing.id), 'update membership')
  } else {
    checked(await db.from('tenant_users').insert(membership), 'insert membership')
  }
  return { id: user.id, email, password }
}

checked(await db.from('tenants').insert({
  id: tenant, slug: 'hts-lab-' + suffix, name: 'Synthetic HTS curriculum rehearsal',
  country: 'PE', plan: 'free', status: 'active', billing_mode: 'internal',
}), 'disposable institution')
const author = await makeUser('admin')
const learner = await makeUser('student')
const courseIds = []
const examIds = []
const expectedKeys = new Map()
for (let c = 1; c <= 3; c++) {
  const course = checked(await db.from('courses').insert({
    tenant_id: tenant, author_id: author.id, title: 'Synthetic course ' + c,
    description: 'Fixture only', status: 'draft', learning_objectives: ['Synthetic outcome'],
    estimated_duration_minutes: 1800, require_sequential_completion: true,
  }).select('course_id').single(), 'insert draft course')
  courseIds.push(course.course_id)
  checked(await db.from('lessons').insert(Array.from({length: 6}, (_, i) => ({
    tenant_id: tenant, course_id: course.course_id, title: 'Synthetic lesson ' + (i + 1),
    description: 'Fixture only', content: '## Synthetic lesson\n\nNo actual academic content.',
    sequence: i + 1, status: 'draft', is_preview: false,
  }))), 'insert six draft lessons')
  const exam = checked(await db.from('exams').insert({
    tenant_id: tenant, course_id: course.course_id, title: 'Synthetic final ' + c,
    description: 'Fixture only', duration: 60, sequence: 7, created_by: author.id, status: 'draft',
  }).select('exam_id').single(), 'insert draft exam')
  examIds.push(exam.exam_id)
  for (let q = 1; q <= 18; q++) {
    const question = checked(await db.from('exam_questions').insert({
      exam_id: exam.exam_id, question_text: 'Synthetic question ' + c + '-' + q,
      question_type: 'multiple_choice', points: 10, sequence: q,
    }).select('question_id').single(), 'insert exam question')
    const opts = checked(await db.from('question_options').insert([
      { question_id: question.question_id, option_text: 'Synthetic correct', is_correct: true },
      { question_id: question.question_id, option_text: 'Synthetic distractor A', is_correct: false },
      { question_id: question.question_id, option_text: 'Synthetic distractor B', is_correct: false },
    ]).select('option_id,option_text,is_correct'), 'insert options')
    assert.equal(opts.length, 3)
    assert(opts.every(o => o.is_correct !== true), 'answer flag leaked into question options')
    expectedKeys.set(question.question_id, opts.find(o => o.option_text === 'Synthetic correct').option_id)
  }
}
const courses = checked(await db.from('courses').select('course_id,status,estimated_duration_minutes').in('course_id', courseIds), 'read courses')
const lessons = checked(await db.from('lessons').select('course_id,status,is_preview').in('course_id', courseIds), 'read lessons')
const exams = checked(await db.from('exams').select('exam_id,status').in('exam_id', examIds), 'read exams')
const questions = checked(await db.from('exam_questions').select('question_id,exam_id,correct_answer,grading_rubric,ai_grading_criteria,expected_keywords').in('exam_id', examIds), 'read questions')
const opts = checked(await db.from('question_options').select('question_id,is_correct').in('question_id', [...expectedKeys.keys()]), 'read options')
const keys = checked(await db.from('exam_grading_secrets').select('question_id,tenant_id,correct_option_ids').in('exam_id', examIds), 'read protected keys')
assert.equal(courses.length, 3)
assert.equal(courses.reduce((sum,c) => sum+c.estimated_duration_minutes,0), 5400)
assert(courses.every(c => c.status === 'draft'))
assert.equal(lessons.length, 18)
assert(lessons.every(l => l.status === 'draft' && l.is_preview === false))
assert.equal(exams.length, 3)
assert(exams.every(e => e.status === 'draft'))
assert.equal(questions.length, 54)
assert(questions.every(q => q.correct_answer == null && q.grading_rubric == null && q.ai_grading_criteria == null && q.expected_keywords == null))
assert.equal(opts.length, 162)
assert(opts.every(o => o.is_correct !== true))
assert.equal(keys.length, 54)
for (const key of keys) {
  assert.equal(key.tenant_id, tenant)
  assert.deepEqual(key.correct_option_ids, [expectedKeys.get(key.question_id)])
}
const login = checked(await student.auth.signInWithPassword({email: learner.email, password: learner.password}), 'sign in synthetic learner')
assert.equal(login.user.id, learner.id)
assertHidden(await student.from('exam_grading_secrets').select('question_id,correct_option_ids').in('exam_id', examIds), 'student cannot read keys')
assertHidden(await anonymous.from('exam_grading_secrets').select('question_id,correct_option_ids').in('exam_id', examIds), 'anonymous cannot read keys')
console.log('HTS ACADEMIC REHEARSAL PASS: 3 draft courses / 90 hours / 18 lessons / 3 draft exams / 54 questions / 162 options / 54 protected answer keys; synthetic learner and anonymous key access denied.')
