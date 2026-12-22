import { createECDH, createHmac } from 'node:crypto'
import { createError } from 'h3'
import { sendNotification } from 'web-push'
import { mediaSecret } from './privateMediaAuth.js'

export const PUSH_TABLE = 'class_chat_push_subscriptions'
const PUSH_HOSTS = ['fcm.googleapis.com', '.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com']

// 由既有伺服器密鑰推導，不需另外設定環境變數
export function classChatVapidKeys(config) {
  const curve = createECDH('prime256v1')
  const privateKey = createHmac('sha256', mediaSecret(config)).update('class-chat-vapid-v1').digest()
  curve.setPrivateKey(privateKey)
  return { publicKey: curve.getPublicKey('base64url'), privateKey: privateKey.toString('base64url') }
}

// 伺服器會連線到這個網址，因此只接受瀏覽器廠商的推播服務
export function isPushEndpoint(value) {
  if (typeof value !== 'string' || value.length > 1000) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.port && !url.username && !url.password
      && PUSH_HOSTS.some(host => host.startsWith('.') ? url.hostname.endsWith(host) : url.hostname === host)
  } catch { return false }
}

export function validatePushSubscription(value) {
  const { p256dh, auth } = value?.keys || {}
  if (!isPushEndpoint(value?.endpoint) || typeof p256dh !== 'string' || !/^[\w-]{87}=?$/.test(p256dh)
    || typeof auth !== 'string' || !/^[\w-]{22}(==)?$/.test(auth)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid push subscription' })
  }
  return { endpoint: value.endpoint, p256dh, auth }
}

export function pushRecipients(rows, identity, settings) {
  return rows.filter(row => !(row.user_role === identity.role && (row.user_id ?? null) === (identity.studentId ?? null))
    && (row.user_role === 'teacher' || settings.student_access))
}

export async function notifyClassChat(db, config, origin, identity, senderName, settings, send = sendNotification) {
  const { data, error } = await db.from(PUSH_TABLE).select('endpoint, p256dh, auth, user_role, user_id')
  if (error) throw error
  const recipients = pushRecipients(data, identity, settings)
  if (!recipients.length) return
  const vapidDetails = { subject: origin, ...classChatVapidKeys(config) }
  // 鎖定畫面可能被他人看到，因此只顯示發言者，不含訊息內容
  const payload = JSON.stringify({ title: '全班即時聊天室', body: `${senderName} 傳送了新訊息` })
  const expired = []
  let failed = 0
  await Promise.all(recipients.map(async row => {
    try {
      await send({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, payload,
        { vapidDetails, TTL: 3600, urgency: 'high', timeout: 8000 })
    } catch (err) {
      if ([404, 410].includes(err.statusCode)) expired.push(row.endpoint)
      else failed++
    }
  }))
  if (expired.length) await db.from(PUSH_TABLE).delete().in('endpoint', expired)
  if (failed) console.error(`Class chat push: ${failed} of ${recipients.length} failed`)
}
