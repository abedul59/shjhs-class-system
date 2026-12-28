import { createError } from 'h3'
import { taiwanDateISO } from '../../app/utils/examSchedule.js'
import { CHECK_FIELDS, applyCheck, canSetCheck } from '../../app/utils/contactCheckRules.js'
import { verifyMediaIdentity } from './privateMediaAuth.js'

const TABLE = 'contact_book_checks'
const PAGE = 1000

function data({ data: value, error }) {
  if (error) console.error('Contact book checks database error:', error.code, error.message)
  if (error) throw createError({ statusCode: 503, statusMessage: 'Contact book checks are unavailable' })
  return value
}

export async function verifyContactStaff(db, password, now = Date.now()) {
  if (typeof password !== 'string' || !password.trim() || password.length > 1024) return null
  if (await verifyMediaIdentity(db, { role: 'teacher', password }, now)) return 'teacher'
  const row = data(await db.from('system_settings').select('setting_value').eq('setting_key', 'board_officer_passwords').maybeSingle())
  const expected = row?.setting_value?.counseling
  return typeof expected === 'string' && expected.trim() && password === expected ? 'counseling' : null
}

export function validateCheckDate(value, now = Date.now()) {
  const valid = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
  if (!valid || value > taiwanDateISO(now)) throw createError({ statusCode: 400, statusMessage: 'Invalid date' })
  return value
}

export function periodRange(period, date) {
  if (period === 'day') return { from: date, to: date }
  const day = new Date(date)
  if (period === 'week') {
    day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7)
    const from = day.toISOString().slice(0, 10)
    day.setUTCDate(day.getUTCDate() + 6)
    return { from, to: day.toISOString().slice(0, 10) }
  }
  const last = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0))
  return { from: date.slice(0, 8) + '01', to: last.toISOString().slice(0, 10) }
}

export function summarizeChecks(students, checks) {
  const active = checks.filter(check => CHECK_FIELDS.some(field => check[field]))
  const days = new Set(active.map(check => check.book_date)).size
  const rows = students.map(student => {
    const own = active.filter(check => check.student_id === student.id)
    const counts = Object.fromEntries(CHECK_FIELDS.map(field => [field, own.filter(check => check[field]).length]))
    return { ...student, ...counts, missing: days - counts.submitted }
  })
  return { days, rows }
}

export async function readCheckStudents(db, nameColumn = 'real_name') {
  const rows = data(await db.from('students').select(`id, seat_number, hide_attendance, ${nameColumn}`).order('seat_number'))
  return rows.filter(row => !row.hide_attendance).map(row => ({ id: String(row.id), seat: row.seat_number, name: row[nameColumn] || '' }))
}

const BOARD_KEY = 'contact_stats_visible'

export async function readBoardVisible(db) {
  return data(await db.from('system_settings').select('setting_value').eq('setting_key', BOARD_KEY).maybeSingle())?.setting_value?.visible === true
}

export async function setBoardVisible(db, visible) {
  data(await db.from('system_settings').upsert({ setting_key: BOARD_KEY, setting_value: { visible } }, { onConflict: 'setting_key' }))
  return visible
}

export async function readChecks(db, from, to) {
  const rows = []
  while (true) {
    const page = data(await db.from(TABLE).select(`student_id, book_date, ${CHECK_FIELDS.join(', ')}`)
      .gte('book_date', from).lte('book_date', to).order('book_date').order('student_id').range(rows.length, rows.length + PAGE - 1))
    rows.push(...page)
    if (page.length < PAGE) return rows
  }
}

export async function setCheck(db, { studentId, date, field, value }, role) {
  if (typeof studentId !== 'string' || !studentId || studentId.length > 80 || !CHECK_FIELDS.includes(field) || typeof value !== 'boolean') {
    throw createError({ statusCode: 400, statusMessage: 'Invalid check' })
  }
  const [student, existing] = await Promise.all([
    db.from('students').select('id').eq('id', studentId).maybeSingle(),
    db.from(TABLE).select(CHECK_FIELDS.join(', ')).eq('student_id', studentId).eq('book_date', date).maybeSingle()
  ])
  if (!data(student)) throw createError({ statusCode: 404, statusMessage: 'Student not found' })
  const current = data(existing)
  if (!canSetCheck(current, field, value)) throw createError({ statusCode: 409, statusMessage: 'Submit first' })
  const next = applyCheck(current, field, value)
  data(await db.from(TABLE).upsert({
    student_id: studentId, book_date: date, ...next, updated_at: new Date().toISOString(), updated_by: role
  }, { onConflict: 'book_date,student_id' }))
  return next
}
