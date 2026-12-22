import { checkMediaRequest, privateResponse, verifyMediaIdentity } from '../../utils/privateMediaAuth.js'
import { mediaClient } from '../../utils/privateMessageMedia.js'
import { clearClassChatSession, matchesClassChatTeacherCode, writeClassChatSession } from '../../utils/classChatAuth.js'
import { CLASS_CHAT_TABLE, requireChatData } from '../../utils/classChat.js'

const attempts = new Map()

function limitLoginAttempts(key, now) {
  for (const [id, entry] of attempts) if (entry.until <= now) attempts.delete(id)
  const entry = attempts.get(key) || { count: 0, until: now + 15 * 60 * 1000 }
  if (entry.count >= 10 || (attempts.size >= 5000 && !attempts.has(key))) {
    throw createError({ statusCode: 429, statusMessage: 'Try again later' })
  }
  entry.count++
  attempts.set(key, entry)
}

export default defineEventHandler(async event => {
  privateResponse(event)
  checkMediaRequest(event)
  const config = useRuntimeConfig(event)
  const body = await readBody(event)
  if (body?.action === 'logout') {
    clearClassChatSession(event)
    return { authenticated: false }
  }
  if (body?.action !== 'login' || !['student', 'teacher'].includes(body.role)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid sign-in request' })
  }
  if (body.role === 'student' && (typeof body.studentId !== 'string' || !body.studentId || body.studentId.length > 80
    || typeof body.birthday !== 'string' || !/^\d{8}$/.test(body.birthday)
    || typeof body.idLast5 !== 'string' || !/^\d{5}$/.test(body.idLast5))) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid student credentials' })
  }

  const now = Date.now()
  const ip = getRequestIP(event, { xForwardedFor: true }) || 'unknown'
  const key = JSON.stringify([ip, body.role, body.role === 'student' ? body.studentId : null])
  limitLoginAttempts(key, now)
  const db = mediaClient(config)
  let identity
  if (body.role === 'teacher') {
    if (typeof config.classChatTeacherSecret !== 'string' || config.classChatTeacherSecret.length < 32) {
      throw createError({ statusCode: 503, statusMessage: 'Class chat teacher access is not configured' })
    }
    if (matchesClassChatTeacherCode(body.password, config.classChatTeacherSecret, now)) identity = { role: 'teacher' }
  } else {
    identity = await verifyMediaIdentity(db, {
      role: 'student', studentId: body.studentId, birthday: body.birthday, idLast5: body.idLast5
    }, now)
  }
  if (!identity) throw createError({ statusCode: 401, statusMessage: 'Identity verification failed' })
  requireChatData(await db.from(CLASS_CHAT_TABLE).select('id').limit(1))
  attempts.delete(key)
  writeClassChatSession(event, identity, config, now)
  return { authenticated: true, role: identity.role }
})
