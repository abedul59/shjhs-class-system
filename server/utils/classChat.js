import { createError } from 'h3'

export const CLASS_CHAT_TABLE = 'class_chat_messages'
export const CHAT_COLUMNS = 'id, created_at, sender_role, sender_id, sender_name, content, edited_at, class_chat_likes(user_key)'
export const CHAT_LIKES_TABLE = 'class_chat_likes'
export const CHAT_SETTINGS_TABLE = 'class_chat_settings'
export const CHAT_SETTINGS_COLUMNS = 'student_access, student_posting, push_enabled, email_enabled, announcement, revision'
export const CHAT_PAGE_SIZE = 60
export const EXPORT_PAGE_SIZE = 250

export function validateChatContent(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 1000) {
    throw createError({ statusCode: 400, statusMessage: 'Message must contain 1 to 1000 characters' })
  }
  return value.trim()
}

export function readChatCursor(value, fallback) {
  if (value == null) return fallback
  if (typeof value !== 'string' || !/^\d{1,16}$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid message cursor' })
  }
  return Number(value)
}

export const chatUserKey = identity => identity.role === 'teacher' ? 'teacher' : 'student:' + identity.studentId

export function publicChatMessage(row, identity) {
  const { sender_id, class_chat_likes: likes = [], ...message } = row
  return { ...message, likes: likes.length, liked: likes.some(like => like.user_key === chatUserKey(identity)), mine: row.sender_role === identity.role && sender_id === identity.studentId }
}

export function requireChatTeacher(identity) {
  if (identity.role !== 'teacher') throw createError({ statusCode: 403, statusMessage: 'Teacher access required' })
}

export function requireChatData({ data, error }) {
  if (error) throw createError({ statusCode: 503, statusMessage: 'Class chat storage is unavailable' })
  return data
}

export async function readChatSettings(db) {
  return requireChatData(await db.from(CHAT_SETTINGS_TABLE).select(CHAT_SETTINGS_COLUMNS).eq('id', true).single())
}

export function requireChatOpen(identity, settings) {
  if (identity.role !== 'teacher' && !settings.student_access) {
    throw createError({ statusCode: 403, statusMessage: 'Class chat is closed' })
  }
}

export function requireChatPosting(identity, settings) {
  requireChatOpen(identity, settings)
  if (identity.role !== 'teacher' && !settings.student_posting) {
    throw createError({ statusCode: 403, statusMessage: 'Student posting is paused' })
  }
}

export function validateChatSettings(value) {
  const flags = ['student_access', 'student_posting', 'push_enabled', 'email_enabled']
  if (!value || flags.some(key => typeof value[key] !== 'boolean')
    || typeof value.announcement !== 'string' || value.announcement.trim().length > 200) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid class chat settings' })
  }
  return { ...Object.fromEntries(flags.map(key => [key, value[key]])), announcement: value.announcement.trim() }
}
