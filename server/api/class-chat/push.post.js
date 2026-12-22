import { checkMediaRequest, privateResponse } from '../../utils/privateMediaAuth.js'
import { mediaClient } from '../../utils/privateMessageMedia.js'
import { readClassChatSession } from '../../utils/classChatAuth.js'
import { requireChatData } from '../../utils/classChat.js'
import { PUSH_TABLE, classChatVapidKeys, isPushEndpoint, validatePushSubscription } from '../../utils/classChatPush.js'

export default defineEventHandler(async event => {
  privateResponse(event)
  checkMediaRequest(event)
  const config = useRuntimeConfig(event)
  const identity = readClassChatSession(event, config)
  const body = await readBody(event)
  if (body?.action === 'key') return { publicKey: classChatVapidKeys(config).publicKey }

  const db = mediaClient(config)
  if (body?.action === 'unsubscribe' && isPushEndpoint(body.endpoint)) {
    requireChatData(await db.from(PUSH_TABLE).delete().eq('endpoint', body.endpoint))
    return { subscribed: false }
  }
  if (body?.action !== 'subscribe') throw createError({ statusCode: 400, statusMessage: 'Invalid push action' })
  requireChatData(await db.from(PUSH_TABLE).upsert({
    ...validatePushSubscription(body.subscription), user_role: identity.role, user_id: identity.studentId
  }))
  return { subscribed: true }
})
