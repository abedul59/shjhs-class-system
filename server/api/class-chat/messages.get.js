import { privateResponse } from '../../utils/privateMediaAuth.js'
import { mediaClient } from '../../utils/privateMessageMedia.js'
import { readClassChatSession } from '../../utils/classChatAuth.js'
import {
  CHAT_COLUMNS, CHAT_PAGE_SIZE, CLASS_CHAT_TABLE, EXPORT_PAGE_SIZE,
  publicChatMessage, readChatCursor, readChatSettings, requireChatData, requireChatOpen, requireChatTeacher
} from '../../utils/classChat.js'

export default defineEventHandler(async event => {
  privateResponse(event)
  const config = useRuntimeConfig(event)
  const identity = readClassChatSession(event, config)
  const { before, after, through, mode } = getQuery(event)
  if (mode === 'export') requireChatTeacher(identity)

  const db = mediaClient(config)
  if (mode === 'export') {
    const end = readChatCursor(through) ?? requireChatData(await db.from(CLASS_CHAT_TABLE)
      .select('id').order('id', { ascending: false }).limit(1))?.[0]?.id ?? 0
    const rows = requireChatData(await db.from(CLASS_CHAT_TABLE).select(CHAT_COLUMNS)
      .gt('id', readChatCursor(after, 0)).lte('id', end).order('id').limit(EXPORT_PAGE_SIZE))
    return { through: end, messages: rows.map(({ class_chat_likes: likes, ...row }) => ({ ...row, likes: likes.length })), hasMore: rows.length === EXPORT_PAGE_SIZE && rows.at(-1).id < end }
  }

  const settings = await readChatSettings(db)
  requireChatOpen(identity, settings)
  const cursor = readChatCursor(before)
  let query = db.from(CLASS_CHAT_TABLE).select(CHAT_COLUMNS).order('id', { ascending: false }).limit(CHAT_PAGE_SIZE + 1)
  if (cursor !== undefined) query = query.lt('id', cursor)
  const rows = requireChatData(await query)
  return {
    role: identity.role,
    settings,
    messages: rows.slice(0, CHAT_PAGE_SIZE).reverse().map(row => publicChatMessage(row, identity)),
    hasOlder: rows.length > CHAT_PAGE_SIZE
  }
})
