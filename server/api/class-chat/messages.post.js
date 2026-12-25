import { checkMediaRequest, privateResponse } from '../../utils/privateMediaAuth.js'
import { mediaClient } from '../../utils/privateMessageMedia.js'
import { readClassChatSession } from '../../utils/classChatAuth.js'
import { CHAT_COLUMNS, CLASS_CHAT_TABLE, publicChatMessage, readChatSettings, requireChatData, requireChatPosting, validateChatContent } from '../../utils/classChat.js'
import { runInBackground } from '../../utils/background.js'
import { emailClassChat } from '../../utils/classChatEmail.js'
import { notifyClassChat } from '../../utils/classChatPush.js'

export default defineEventHandler(async event => {
  privateResponse(event)
  checkMediaRequest(event)
  const config = useRuntimeConfig(event)
  const identity = readClassChatSession(event, config)
  const body = await readBody(event)
  const content = validateChatContent(body?.content)
  const requestId = body?.requestId
  if (typeof requestId !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(requestId)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid message request ID' })
  }
  const db = mediaClient(config)
  const settings = await readChatSettings(db)
  requireChatPosting(identity, settings)
  let senderName = '導師'
  if (identity.role === 'student') {
    const student = requireChatData(await db.from('students').select('hidden_name, seat_number')
      .eq('id', identity.studentId).maybeSingle())
    if (!student) throw createError({ statusCode: 401, statusMessage: 'Student account no longer exists' })
    senderName = student.hidden_name?.trim() || (student.seat_number ? `${student.seat_number} 號同學` : '同學')
  }
  const inserted = await db.from(CLASS_CHAT_TABLE).insert({
    sender_role: identity.role,
    sender_id: identity.studentId,
    sender_name: senderName,
    request_id: requestId,
    content
  }).select(CHAT_COLUMNS).single()

  if (inserted.error?.code === '23505') {
    let original = db.from(CLASS_CHAT_TABLE).select(CHAT_COLUMNS).eq('request_id', requestId).eq('sender_role', identity.role)
    original = identity.studentId ? original.eq('sender_id', identity.studentId) : original.is('sender_id', null)
    const previous = requireChatData(await original.maybeSingle())
    if (previous?.content !== content) throw createError({ statusCode: 409, statusMessage: 'Message request conflict' })
    return { message: publicChatMessage(previous, identity) }
  }
  const message = requireChatData(inserted)
  // 回應先送出，通知在背景發送；通知失敗不影響留言
  if (settings.push_enabled) {
    runInBackground(event, notifyClassChat(db, config, getRequestURL(event).origin, identity, senderName, settings)
      .catch(error => console.error('Class chat push failed:', error?.message)))
  }
  if (settings.email_enabled && identity.role === 'student') {
    runInBackground(event, emailClassChat(db).catch(error => console.error('Class chat email failed:', error?.message)))
  }
  return { message: publicChatMessage(message, identity) }
})
