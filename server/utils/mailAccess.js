import { createError } from 'h3'

const fail = (statusCode, statusMessage) => { throw createError({ statusCode, statusMessage }) }
const normalize = value => String(value).trim().toLowerCase()
const pattern = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/
const FAMILY_FIELDS = ['email', 'parent_email', 'parent_mail', 'guardian_email']

export function readRecipients(value) {
  if (value == null || value === '') return []
  const list = (Array.isArray(value) ? value : [value]).flatMap(item => typeof item === 'string' ? item.split(',') : [null])
    .map(item => item?.trim())
  if (list.length > 200 || list.some(item => !item || item.length > 254 || !pattern.test(item))) fail(400, 'Invalid recipients')
  return [...new Set(list)]
}

export function readMailText(value, limit) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) fail(400, 'Invalid mail content')
  return value
}

const isKnown = (recipients, known) => {
  const allowed = new Set(known.filter(value => typeof value === 'string').flatMap(value => value.split(',')).map(normalize))
  return recipients.every(address => allowed.has(normalize(address)))
}

async function rows(query) {
  const { data, error } = await query
  if (error) fail(503, 'Mail recipients are unavailable')
  return data || []
}

export async function isTeacherOnly(db, recipients) {
  const settings = await rows(db.from('system_settings').select('setting_value')
    .in('setting_key', ['teacher_msg_notify_email', 'teacher_notify_email']))
  return isKnown(recipients, settings.map(row => row.setting_value))
}

export async function areFamilyAddresses(db, recipients) {
  const [parents, students] = await Promise.all([rows(db.from('parents').select('email')), rows(db.from('students').select('*'))])
  return isKnown(recipients, [...parents.map(row => row.email), ...students.flatMap(row => FAMILY_FIELDS.map(key => row[key]))])
}
