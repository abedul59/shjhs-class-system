import { checkMediaRequest, privateResponse } from '../../utils/privateMediaAuth.js'
import { mediaClient } from '../../utils/privateMessageMedia.js'
import { readClassChatSession } from '../../utils/classChatAuth.js'
import { readChatNotifyEmail } from '../../utils/classChatEmail.js'
import {
  CHAT_COLUMNS, CHAT_SETTINGS_COLUMNS, CHAT_SETTINGS_TABLE, CLASS_CHAT_TABLE,
  publicChatMessage, requireChatData, requireChatTeacher, validateChatContent, validateChatSettings
} from '../../utils/classChat.js'

export default defineEventHandler(async event => {
  privateResponse(event)
  checkMediaRequest(event)
  const config = useRuntimeConfig(event)
  const identity = readClassChatSession(event, config)
  requireChatTeacher(identity)
  const body = await readBody(event)
  const db = mediaClient(config)

  if (body?.action === 'settings') {
    const settings = requireChatData(await db.from(CHAT_SETTINGS_TABLE).update(validateChatSettings(body.settings))
      .eq('id', true).select(CHAT_SETTINGS_COLUMNS).single())
    return { settings, emailReady: !settings.email_enabled || Boolean(await readChatNotifyEmail(db)) }
  }
  if (!['edit', 'delete'].includes(body?.action) || !Number.isSafeInteger(body.id) || body.id < 1) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid class chat action' })
  }
  if (body.action === 'delete') {
    requireChatData(await db.from(CLASS_CHAT_TABLE).delete().eq('id', body.id))
    return { deleted: body.id }
  }
  const row = requireChatData(await db.from(CLASS_CHAT_TABLE)
    .update({ content: validateChatContent(body.content), edited_at: new Date().toISOString() })
    .eq('id', body.id).select(CHAT_COLUMNS).maybeSingle())
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Message no longer exists' })
  return { message: publicChatMessage(row, identity) }
})
