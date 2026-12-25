import { createLoginLimiter } from '../utils/loginAttempts.js'
import { areFamilyAddresses, isTeacherOnly, readMailText, readRecipients } from '../utils/mailAccess.js'
import { sendSystemMail } from '../utils/mailer.js'
import { checkMediaRequest, privateResponse, verifyMediaIdentity } from '../utils/privateMediaAuth.js'
import { mediaClient } from '../utils/privateMessageMedia.js'

const passwordAttempts = createLoginLimiter()
const notices = createLoginLimiter(40)

// 寄給導師的通知不需密碼，但只能寄到後台設定的導師信箱；
// 寄給家長或學生必須通過導師密碼，且只能寄到名單中登記的信箱
export default defineEventHandler(async event => {
  privateResponse(event)
  checkMediaRequest(event)
  const body = await readBody(event)
  const to = readRecipients(body?.to)
  const bcc = readRecipients(body?.bcc)
  const recipients = [...to, ...bcc]
  if (!recipients.length) throw createError({ statusCode: 400, statusMessage: 'Recipients required' })
  const subject = readMailText(body.subject, 300)
  const text = readMailText(body.content, 20000)

  const db = mediaClient(useRuntimeConfig(event))
  const ip = getRequestIP(event, { xForwardedFor: true }) || 'unknown'
  if (await isTeacherOnly(db, recipients)) {
    notices.check(ip, Date.now())
  } else {
    passwordAttempts.check(ip, Date.now())
    const identity = await verifyMediaIdentity(db, { role: 'teacher', password: body.password })
    if (!identity) throw createError({ statusCode: 401, statusMessage: 'Teacher password required' })
    passwordAttempts.clear(ip)
    if (!await areFamilyAddresses(db, recipients)) throw createError({ statusCode: 403, statusMessage: 'Unknown recipient' })
  }

  try {
    const info = await sendSystemMail({ to: to.length ? to : process.env.SENDER_EMAIL, bcc, subject, text })
    return { success: true, messageId: info.messageId }
  } catch (error) {
    console.error('❌ 伺服器寄信失敗:', error?.message)
    throw createError({ statusCode: 500, statusMessage: 'Mail delivery failed' })
  }
})
