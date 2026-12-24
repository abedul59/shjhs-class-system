import { createHmac } from 'node:crypto'
import { createError, deleteCookie, getCookie, setCookie } from 'h3'
import { taiwanDateISO } from '../../app/utils/examSchedule.js'
import { createMediaSession, decodeMediaSession, mediaSecret } from './privateMediaAuth.js'

const COOKIE = 'service_records_session'
const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/api/service-records' }
const HISTORY_LIMIT = 200

// 導師密碼每日更換，登入狀態也只在當日有效
const sessionSecret = (config, now) => createHmac('sha256', mediaSecret(config))
  .update('service-records-session:' + taiwanDateISO(now)).digest('hex')

export function writeServiceSession(event, config, now = Date.now()) {
  setCookie(event, COOKIE, createMediaSession({ role: 'teacher' }, sessionSecret(config, now), now), { ...cookieOptions, maxAge: 8 * 60 * 60 })
}
export function clearServiceSession(event) { deleteCookie(event, COOKIE, cookieOptions) }
export function requireServiceSession(event, config, now = Date.now()) {
  if (decodeMediaSession(getCookie(event, COOKIE), sessionSecret(config, now), now)?.role !== 'teacher') {
    throw createError({ statusCode: 401, statusMessage: 'Teacher sign-in required' })
  }
}

export function serviceData({ data, error }) {
  if (error) throw createError({ statusCode: 503, statusMessage: 'Service records are unavailable' })
  return data
}

export async function readServiceTotals(db, nameColumn) {
  const [students, totals] = await Promise.all([
    db.from('students').select(`id, seat_number, ${nameColumn}`).order('seat_number'),
    db.from('service_record_totals').select('student_id, total')
  ])
  const byId = new Map(serviceData(totals).map(row => [row.student_id, row.total]))
  return serviceData(students).map(student => ({
    id: String(student.id), seat: student.seat_number, name: student[nameColumn] || '', total: byId.get(String(student.id)) || 0
  }))
}

export async function readServiceHistory(db, studentId) {
  return serviceData(await db.from('service_records').select('id, created_at, delta')
    .eq('student_id', studentId).order('id', { ascending: false }).limit(HISTORY_LIMIT))
}

export async function addServiceRecord(db, studentId, delta) {
  const readTotal = async () => serviceData(await db.from('service_record_totals').select('total').eq('student_id', studentId).maybeSingle())?.total || 0
  if (!serviceData(await db.from('students').select('id').eq('id', studentId).maybeSingle())) {
    throw createError({ statusCode: 404, statusMessage: 'Student not found' })
  }
  if (delta < 0 && await readTotal() < 1) throw createError({ statusCode: 409, statusMessage: 'Count is already zero' })
  const record = serviceData(await db.from('service_records').insert({ student_id: studentId, delta }).select('id, created_at, delta').single())
  return { record, total: await readTotal() }
}
