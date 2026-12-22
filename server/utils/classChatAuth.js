import { createHmac, timingSafeEqual } from 'node:crypto'
import { createError, deleteCookie, getCookie, setCookie } from 'h3'
import { taiwanDateISO } from '../../app/utils/examSchedule.js'
import { createMediaSession, decodeMediaSession, mediaSecret } from './privateMediaAuth.js'

const cookie = 'class_chat_session'
const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/api/class-chat' }

export function teacherDailyCode(secret, now = Date.now()) {
  if (typeof secret !== 'string' || secret.length < 32) return null
  const digest = createHmac('sha256', secret).update('class-chat-teacher-code:' + taiwanDateISO(now)).digest()
  return String(digest.readBigUInt64BE() % 1_000_000_000_000n).padStart(12, '0')
}

export function matchesClassChatTeacherCode(value, secret, now = Date.now()) {
  const expected = teacherDailyCode(secret, now)
  return Boolean(expected && typeof value === 'string' && /^\d{12}$/.test(value)
    && timingSafeEqual(Buffer.from(value), Buffer.from(expected)))
}

function sessionSecret(config, role, now) {
  const scope = role === 'teacher' ? 'teacher:' + taiwanDateISO(now) : 'student'
  return createHmac('sha256', mediaSecret(config)).update('class-chat-session:' + scope)
    .update(role === 'teacher' ? config.classChatTeacherSecret || '' : '').digest('hex')
}

export function readClassChatSession(event, config, now = Date.now()) {
  const token = getCookie(event, cookie)
  if (token) {
    for (const role of ['student', 'teacher']) {
      const session = decodeMediaSession(token, sessionSecret(config, role, now), now)
      if (session?.role === role) return session
    }
  }
  throw createError({ statusCode: 401, statusMessage: 'Class chat sign-in required' })
}

export function writeClassChatSession(event, identity, config, now = Date.now()) {
  const token = createMediaSession(identity, sessionSecret(config, identity.role, now), now)
  setCookie(event, cookie, token, { ...cookieOptions, maxAge: 8 * 60 * 60 })
}

export function clearClassChatSession(event) {
  deleteCookie(event, cookie, cookieOptions)
}
