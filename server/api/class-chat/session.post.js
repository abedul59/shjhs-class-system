import { checkMediaRequest, privateResponse, verifyMediaIdentity } from '../../utils/privateMediaAuth.js'
import { mediaClient } from '../../utils/privateMessageMedia.js'
import { clearClassChatSession, writeClassChatSession } from '../../utils/classChatAuth.js'
import { createLoginLimiter } from '../../utils/loginAttempts.js'
import { CLASS_CHAT_TABLE, requireChatData } from '../../utils/classChat.js'

const attempts = createLoginLimiter()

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
  attempts.check(key, now)
  const db = mediaClient(config)
  // 導師與後台共用同一組密碼設定，日期一律以台灣時間計算
  const identity = await verifyMediaIdentity(db, body.role === 'teacher'
    ? { role: 'teacher', password: body.password }
    : { role: 'student', studentId: body.studentId, birthday: body.birthday, idLast5: body.idLast5 }, now)
  if (!identity) throw createError({ statusCode: 401, statusMessage: 'Identity verification failed' })
  requireChatData(await db.from(CLASS_CHAT_TABLE).select('id').limit(1))
  attempts.clear(key)
  writeClassChatSession(event, identity, config, now)
  return { authenticated: true, role: identity.role }
})
