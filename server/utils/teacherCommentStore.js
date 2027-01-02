import { createError } from 'h3'
import { DRAFT_LIMITS, isSemester } from '../../app/utils/teacherComment.js'

const TABLE = 'teacher_comments'
const fail = (statusCode, statusMessage) => { throw createError({ statusCode, statusMessage }) }

function data({ data: value, error }) {
  if (error) console.error('Teacher comments database error:', error.code, error.message)
  if (error) fail(503, 'Teacher comments are unavailable')
  return value
}

export async function readComments(db, semester) {
  if (!isSemester(semester)) fail(400, 'Invalid semester')
  const [rows, all] = await Promise.all([
    db.from(TABLE).select('student_id, student_text, teacher_text, prompt, comment').eq('semester', semester),
    db.from(TABLE).select('semester').order('semester', { ascending: false }).limit(1000)
  ])
  return {
    semesters: [...new Set(data(all).map(row => row.semester))],
    drafts: Object.fromEntries(data(rows).map(row => [row.student_id, {
      student: row.student_text, teacher: row.teacher_text, prompt: row.prompt, comment: row.comment
    }]))
  }
}

export async function saveComments(db, body, now = Date.now()) {
  const entries = body?.drafts && typeof body.drafts === 'object' ? Object.entries(body.drafts) : []
  const valid = isSemester(body?.semester) && entries.length >= 1 && entries.length <= 100 && entries.every(([id, draft]) =>
    id && id.length <= 80 && Object.entries(DRAFT_LIMITS).every(([key, limit]) => typeof draft?.[key] === 'string' && draft[key].length <= limit))
  if (!valid) fail(400, 'Invalid comments')
  data(await db.from(TABLE).upsert(entries.map(([id, draft]) => ({
    semester: body.semester, student_id: id, student_text: draft.student, teacher_text: draft.teacher,
    prompt: draft.prompt, comment: draft.comment, updated_at: new Date(now).toISOString()
  })), { onConflict: 'semester,student_id' }))
  return { saved: entries.length }
}
