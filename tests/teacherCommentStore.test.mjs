import test from 'node:test'
import assert from 'node:assert/strict'
import { isSemester, semesterLabel, semesterOf } from '../app/utils/teacherComment.js'
import { readComments, saveComments } from '../server/utils/teacherCommentStore.js'

const draft = { student: '自評', teacher: '觀察', prompt: '提示', comment: '評語' }
function fakeDb(result) {
  const calls = []
  const query = { select: () => query, eq: () => query, order: () => query, limit: () => query, upsert: (...args) => { calls.push(args); return query }, then: done => done(result) }
  return { calls, from: () => query }
}

test('semester follows the Taiwan school year', () => {
  assert.deepEqual(['2026-08-01', '2027-01-31', '2027-02-01', '2027-07-31', '2027-08-01'].map(semesterOf), ['115-1', '115-1', '115-2', '115-2', '116-1'])
  assert.equal(semesterLabel('115-1'), '115 學年度上學期')
  assert.ok(isSemester('115-2') && !isSemester('115-3') && !isSemester(null))
})
test('inputs, prompt and comment are stored together', async () => {
  const db = fakeDb({ data: null, error: null })
  assert.deepEqual(await saveComments(db, { semester: '115-1', drafts: { s1: draft } }, 0), { saved: 1 })
  assert.deepEqual(db.calls[0], [[{ semester: '115-1', student_id: 's1', student_text: '自評', teacher_text: '觀察', prompt: '提示', comment: '評語', updated_at: '1970-01-01T00:00:00.000Z' }], { onConflict: 'semester,student_id' }])
})
test('invalid saves never reach the database', async () => {
  const db = fakeDb({ data: null, error: null })
  for (const body of [null, {}, { semester: 'x', drafts: { s1: draft } }, { semester: '115-1', drafts: {} }, { semester: '115-1', drafts: { s1: { ...draft, comment: 'a'.repeat(2001) } } }, { semester: '115-1', drafts: { s1: { student: '' } } }]) {
    await assert.rejects(saveComments(db, body), { statusCode: 400 })
  }
  assert.equal(db.calls.length, 0)
})
test('database problems are reported', async () => {
  const db = fakeDb({ data: null, error: { code: '42P01', message: 'missing' } })
  const log = console.error; console.error = () => {}
  try {
    await assert.rejects(readComments(db, '115-1'), { statusCode: 503 })
    await assert.rejects(saveComments(db, { semester: '115-1', drafts: { s1: draft } }), { statusCode: 503 })
  } finally { console.error = log }
  await assert.rejects(readComments(db, ''), { statusCode: 400 })
})
