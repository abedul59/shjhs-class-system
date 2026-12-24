import { createError } from 'h3'

const HISTORY_LIMIT = 200
const RECORD_COLUMNS = 'id, created_at, delta, set_to'

export function serviceData({ data, error }) {
  if (error) console.error('Service records database error:', error.code, error.message)
  if (error) throw createError({ statusCode: 503, statusMessage: 'Service records are unavailable' })
  return data
}

export async function readServiceTotals(db, nameColumn) {
  const [students, totals] = await Promise.all([
    db.from('students').select(`id, seat_number, hide_attendance, ${nameColumn}`).order('seat_number'),
    db.from('service_record_totals').select('student_id, total')
  ])
  const byId = new Map(serviceData(totals).map(row => [row.student_id, row.total]))
  return serviceData(students).map(student => ({
    id: String(student.id), seat: student.seat_number, name: student[nameColumn] || '', hidden: Boolean(student.hide_attendance), total: byId.get(String(student.id)) || 0
  }))
}

export async function readServiceHistory(db, studentId) {
  return serviceData(await db.from('service_records').select(RECORD_COLUMNS)
    .eq('student_id', studentId).order('id', { ascending: false }).limit(HISTORY_LIMIT))
}

async function readTotal(db, studentId) {
  return serviceData(await db.from('service_record_totals').select('total').eq('student_id', studentId).maybeSingle())?.total || 0
}

// change 為 { delta: 1 | -1 } 或 { setTo: 0–999 }；兩者都新增一筆紀錄
export async function addServiceRecord(db, studentId, change) {
  if (!serviceData(await db.from('students').select('id').eq('id', studentId).maybeSingle())) {
    throw createError({ statusCode: 404, statusMessage: 'Student not found' })
  }
  let { delta } = change
  if (change.setTo !== undefined) {
    delta = change.setTo - await readTotal(db, studentId)
    if (!delta) return { record: null, total: change.setTo }
  } else if (delta < 0 && await readTotal(db, studentId) < 1) {
    throw createError({ statusCode: 409, statusMessage: 'Count is already zero' })
  }
  const record = serviceData(await db.from('service_records')
    .insert({ student_id: studentId, delta, set_to: change.setTo ?? null }).select(RECORD_COLUMNS).single())
  return { record, total: await readTotal(db, studentId) }
}
