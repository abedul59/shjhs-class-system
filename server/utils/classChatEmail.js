import { CHAT_SETTINGS_TABLE, CLASS_CHAT_TABLE } from './classChat.js'
import { sendSystemMail } from './mailer.js'

// 寄件信箱有每日上限，且與請假、私訊通知共用，因此把短時間內的留言合併成一封
const COLLECT_MS = 45000
const CLAIM_MS = 60000
const MAX_AGE_MS = 60 * 60 * 1000
const timeFormat = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })

function data(result) {
  if (result.error) throw new Error(result.error.message || 'database error')
  return result.data
}

// 與家長私訊相同：後台「家長和學生私訊管理」設定的接收通知信箱
export async function readChatNotifyEmail(db) {
  const value = data(await db.from('system_settings').select('setting_value')
    .eq('setting_key', 'teacher_msg_notify_email').maybeSingle())?.setting_value
  return typeof value === 'string' && value.includes('@') ? value.trim() : ''
}

export function chatEmail(rows, students) {
  const byId = new Map(students.map(student => [String(student.id), student]))
  const lines = rows.map(row => {
    const student = byId.get(String(row.sender_id))
    const name = student ? `${student.seat_number}號 ${student.real_name}` : row.sender_name
    return { name, text: `【${name}】${timeFormat.format(new Date(row.created_at))}\n${row.content}` }
  })
  const names = [...new Set(lines.map(line => line.name))]
  const who = names.length > 1 ? `${names[0]} 等 ${names.length} 人` : names[0]
  return {
    subject: `🔔 班級系統通知：全班即時聊天室有 ${rows.length} 則新留言 (${who})`.replace(/[\r\n]+/g, ' '),
    text: `導師您好：\n\n全班即時聊天室有 ${rows.length} 則新留言：\n\n${lines.map(line => line.text).join('\n\n')}\n\n請登入聊天室查看完整內容。\n\n此致\n系統自動通知`
  }
}

export async function emailClassChat(db, { send = sendSystemMail, wait = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  const to = await readChatNotifyEmail(db)
  if (!to) return
  // 只有一個請求負責收集並寄信，期間的其他留言會併入同一封
  const claimed = data(await db.from(CHAT_SETTINGS_TABLE)
    .update({ email_claim_until: new Date(Date.now() + CLAIM_MS).toISOString() })
    .eq('id', true).lt('email_claim_until', new Date().toISOString()).select('id'))
  if (!claimed.length) return
  await wait(COLLECT_MS)
  // 先釋放再讀取：釋放前的留言一定讀得到，釋放後的留言會自行負責寄信
  const [settings] = data(await db.from(CHAT_SETTINGS_TABLE).update({ email_claim_until: '-infinity' })
    .eq('id', true).select('email_enabled, email_last_id'))
  if (!settings.email_enabled) return
  const rows = data(await db.from(CLASS_CHAT_TABLE).select('id, created_at, sender_id, sender_name, content')
    .eq('sender_role', 'student').gt('id', settings.email_last_id)
    .gte('created_at', new Date(Date.now() - MAX_AGE_MS).toISOString()).order('id').limit(200))
  if (!rows.length) return
  const students = data(await db.from('students').select('id, seat_number, real_name')
    .in('id', [...new Set(rows.map(row => row.sender_id))]))
  await send({ to, ...chatEmail(rows, students) })
  // 寄出後才記錄進度；若寄信失敗，會併入下一封
  const lastId = rows.at(-1).id
  data(await db.from(CHAT_SETTINGS_TABLE).update({ email_last_id: lastId }).eq('id', true).lt('email_last_id', lastId))
}
