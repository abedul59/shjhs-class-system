<template>
  <section class="chat-backup">
    <h3>全班即時聊天室</h3>
    <p>聊天室設定、編輯與刪除訊息，請以導師身分進入聊天室操作。</p>
    <NuxtLink to="/class-chat" class="open-chat">進入聊天室與設定</NuxtLink>
    <h4>匯出全部訊息</h4>
    <label class="format">檔案格式
      <select v-model="format" :disabled="busy">
        <option value="csv">Excel 可開啟（CSV）</option>
        <option value="json">完整備份（JSON）</option>
      </select>
    </label>
    <button v-if="!needsLogin" type="button" :disabled="busy" @click="exportMessages">
      {{ busy ? '匯出中…' : '匯出全部訊息' }}
    </button>
    <form v-else novalidate @submit.prevent="loginAndExport">
      <input id="chat-export-code" v-model="password" type="password" aria-label="導師驗證"
        autocomplete="off" required :disabled="busy" />
      <button type="submit" :disabled="busy">{{ busy ? '匯出中…' : '驗證並匯出' }}</button>
    </form>
    <p v-if="notice" role="status">{{ notice }}</p>
  </section>
</template>

<script setup>
import { ref } from 'vue'
import { exportClassChat } from '../utils/classChatExport.js'

const format = ref('csv')
const busy = ref(false)
const needsLogin = ref(false)
const password = ref('')
const notice = ref('')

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
    notice.value = `已匯出 ${await exportClassChat(format.value)} 則訊息。`
    needsLogin.value = false
  } catch (err) {
    const code = err.statusCode ?? err.response?.status
    if (code === 401 || code === 403) {
      needsLogin.value = true
      notice.value = verify ? '驗證未通過，請再試一次。' : '請先驗證導師身分。'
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
form, .format { display: grid; gap: 8px; margin-bottom: 10px; }
input, select { box-sizing: border-box; width: 100%; min-height: 44px; font: inherit; font-size: 16px; padding: 8px; border: 1px solid #8ea6ad; border-radius: 8px; }
button, .open-chat { box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; text-decoration: none; border: 0; border-radius: 8px; background: #126655; color: white; min-height: 44px; padding: 8px 14px; font: inherit; font-weight: 700; cursor: pointer; }
button:disabled { opacity: .6; }
</style>
