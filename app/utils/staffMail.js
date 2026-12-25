// 寄信給家長或學生：密碼由伺服器驗證
export const sendStaffMail = (password, mail) => $fetch('/api/send-email', { method: 'POST', body: { ...mail, password }, retry: 0 })

export function staffMailError(err) {
  const status = err?.statusCode ?? err?.response?.status
  if (status === 400) return '未寄出：請檢查收件信箱格式，以及主旨和內容是否填寫。'
  if (status === 401) return '密碼錯誤，未寄出。'
  if (status === 403) return '收件信箱不在學生與家長名單中，未寄出。'
  if (status === 429) return '密碼嘗試次數過多，請 15 分鐘後再試。'
  return '寄信失敗，請稍後再試。'
}

// 逐封寄送；密碼不正確時立即停止，其他失敗則略過該封並回報數量
export async function sendStaffMails(password, items, send, onSent, pause = 0) {
  let sent = 0
  let failed = 0
  for (const item of items) {
    try {
      await send(password, item.mail)
    } catch (err) {
      if ([401, 429].includes(err?.statusCode ?? err?.response?.status)) throw err
      failed++
      continue
    }
    sent++
    await onSent?.(item)
    if (pause) await new Promise(resolve => setTimeout(resolve, pause))
  }
  return { sent, failed }
}
