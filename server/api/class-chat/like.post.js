import { checkMediaRequest, privateResponse } from '../../utils/privateMediaAuth.js'
import { mediaClient } from '../../utils/privateMessageMedia.js'
import { readClassChatSession } from '../../utils/classChatAuth.js'
import {
  CHAT_COLUMNS, CHAT_LIKES_TABLE, CLASS_CHAT_TABLE, chatUserKey,
  publicChatMessage, readChatSettings, requireChatData, requireChatOpen
} from '../../utils/classChat.js'

// 只能按愛心，不能取消；重複按不會增加次數
export default defineEventHandler(async event => {
  privateResponse(event)
  checkMediaRequest(event)
  const config = useRuntimeConfig(event)
  const identity = readClassChatSession(event, config)
  const id = (await readBody(event))?.id
  if (!Number.isSafeInteger(id) || id < 1) throw createError({ statusCode: 400, statusMessage: 'Invalid message ID' })
  const db = mediaClient(config)
  requireChatOpen(identity, await readChatSettings(db))
  const added = await db.from(CHAT_LIKES_TABLE).upsert({ message_id: id, user_key: chatUserKey(identity) },
    { onConflict: 'message_id,user_key', ignoreDuplicates: true })
  const missing = () => createError({ statusCode: 404, statusMessage: 'Message no longer exists' })
  if (added.error?.code === '23503') throw missing()
  requireChatData(added)
  const row = requireChatData(await db.from(CLASS_CHAT_TABLE).select(CHAT_COLUMNS).eq('id', id).maybeSingle())
  if (!row) throw missing()
  return { message: publicChatMessage(row, identity) }
})
