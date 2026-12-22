<template>
  <section class="chat-backup">
    <h3>全班即時聊天室備份</h3>
    <p>匯出包含發言時間、身分、名稱及內容的完整 JSON 備份。</p>
    <button v-if="!needsLogin" type="button" :disabled="busy" @click="exportMessages">
      {{ busy ? '匯出中…' : '下載全部聊天訊息' }}
    </button>
    <form v-else @submit.prevent="loginAndExport">
      <label for="chat-export-code">聊天室導師每日動態密碼</label>
      <input id="chat-export-code" v-model="password" type="password" inputmode="numeric" maxlength="12"
        pattern="[0-9]{12}" autocomplete="off" required :disabled="busy" />
      <button type="submit" :disabled="busy">{{ busy ? '匯出中…' : '驗證並下載備份' }}</button>
    </form>
    <p v-if="notice" role="status">{{ notice }}</p>
  </section>
</template>

<script setup>
import { ref } from 'vue'
import { taiwanDateISO } from '../utils/examSchedule.js'

const busy = ref(false)
const needsLogin = ref(false)
const password = ref('')
const notice = ref('')

async function downloadBackup() {
  const chunks = ['{"version":1,"exportedAt":', JSON.stringify(new Date().toISOString()), ',"messages":[']
  let count = 0
  let after = 0
  let through
  while (true) {
    const result = await $fetch('/api/class-chat/messages', { query: { mode: 'export', after, through }, retry: 0 })
    through = result.through
    if (result.messages.length) {
      if (count) chunks.push(',')
      chunks.push(JSON.stringify(result.messages).slice(1, -1))
      count += result.messages.length
      after = result.messages.at(-1).id
    }
    if (!result.hasMore) break
  }
  chunks.push(']}')
  const url = URL.createObjectURL(new Blob(chunks, { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `全班聊天室備份-${taiwanDateISO()}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  notice.value = `已匯出 ${count} 則訊息。`
}

async function runExport(verify = false) {
  busy.value = true
  notice.value = ''
  try {
    if (verify) {
      await $fetch('/api/class-chat/session', {
        method: 'POST', body: { action: 'login', role: 'teacher', password: password.value }, retry: 0
      })
      password.value = ''
    }
    await downloadBackup()
    needsLogin.value = false
  } catch (err) {
    const code = err.statusCode ?? err.response?.status
    if (code === 401 || code === 403) {
      needsLogin.value = true
      notice.value = verify ? '驗證未通過或登入已到期，請確認今日密碼。' : '請先驗證導師身分。'
    } else notice.value = code === 429 ? '嘗試次數過多，請稍後再試。' : '匯出未完成，請稍後重試。'
  } finally {
    busy.value = false
  }
}

const exportMessages = () => runExport()
const loginAndExport = () => runExport(true)
</script>

<style scoped>
.chat-backup { max-width: 560px; margin: auto; color: #243b43; }
.chat-backup p { line-height: 1.5; }
form { display: grid; gap: 8px; }
input { box-sizing: border-box; width: 100%; min-height: 44px; font: inherit; font-size: 16px; padding: 8px; border: 1px solid #8ea6ad; border-radius: 8px; }
button { border: 0; border-radius: 8px; background: #126655; color: white; min-height: 44px; padding: 8px 14px; font: inherit; font-weight: 700; cursor: pointer; }
button:disabled { opacity: .6; }
</style>
