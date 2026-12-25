import { taiwanDateISO } from './examSchedule.js'

const csvTime = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei', dateStyle: 'short', timeStyle: 'medium' })

function csvCell(value) {
  // 避免以 = + - @ 開頭的留言在 Excel 中被當成公式執行
  const text = String(value ?? '').replace(/^(?=[=+\-@\t\r])/, "'")
  return `"${text.replaceAll('"', '""')}"`
}

export function chatMessagesToCsv(messages) {
  const rows = messages.map(message => [
    csvTime.format(new Date(message.created_at)), message.sender_role === 'teacher' ? '導師' : '學生',
    message.sender_name, message.content, message.edited_at ? csvTime.format(new Date(message.edited_at)) : '', message.likes ?? 0
  ])
  return '\uFEFF' + [['時間', '身分', '名稱', '內容', '編輯時間', '愛心數'], ...rows].map(row => row.map(csvCell).join(',')).join('\r\n')
}

export async function exportClassChat(format) {
  const messages = []
  let after = 0
  let through
  while (true) {
    const result = await $fetch('/api/class-chat/messages', { query: { mode: 'export', after, through }, retry: 0 })
    through = result.through
    messages.push(...result.messages)
    if (!result.hasMore) break
    after = result.messages.at(-1).id
  }
  const csv = format === 'csv'
  const content = csv ? chatMessagesToCsv(messages)
    : JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), messages })
  const url = URL.createObjectURL(new Blob([content], { type: csv ? 'text/csv;charset=utf-8' : 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `全班聊天室-${taiwanDateISO()}.${csv ? 'csv' : 'json'}`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return messages.length
}
