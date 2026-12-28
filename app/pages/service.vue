<template>
  <StaffLogin v-if="!ready" title="💚 愛班服務管理系統" note="此區域僅限導師進入" color="#14753f" :error="error" :busy="busy" @submit="login" />
  <main v-else class="service">
    <header>
      <div>
        <NuxtLink to="/" class="home-link">← 首頁</NuxtLink>
        <h1>愛班服務管理</h1>
      </div>
      <span class="saving" role="status">{{ saving ? '⏳ 儲存中…' : '✓ 已儲存' }}</span>
      <button type="button" @click="logout">登出</button>
    </header>

      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="!students.length">目前沒有學生資料。</p>
      <ul class="students">
        <li v-for="student in students" :key="student.id">
          <div class="row">
            <span class="name">{{ student.seat }} 號 {{ student.name }}</span>
            <button type="button" :aria-label="`${student.name} 減一次`" :disabled="!student.total" @click="change(student, { action: 'add', delta: -1 })">−1</button>
            <strong aria-live="polite">{{ student.total }}</strong>
            <button type="button" class="primary" :aria-label="`${student.name} 加一次`" @click="change(student, { action: 'add', delta: 1 })">＋1</button>
          </div>
          <form v-if="settingId === student.id" class="set-form" novalidate @submit.prevent="saveNumber(student)">
            <input v-model="numberText" type="text" inputmode="numeric" maxlength="3" :aria-label="`${student.name} 的次數`" />
            <button type="submit" class="primary" :disabled="!/^\d{1,3}$/.test(numberText)">確定</button>
            <button type="button" @click="settingId = ''">取消</button>
          </form>
          <div class="links">
            <button v-if="settingId !== student.id" type="button" class="history-button" @click="settingId = student.id; numberText = String(student.total)">設定數字</button>
            <button type="button" class="history-button" :aria-expanded="openId === student.id" @click="toggleHistory(student)">
              {{ openId === student.id ? '收起紀錄' : '查看紀錄' }}
            </button>
          </div>
          <ol v-if="openId === student.id" class="history">
            <li v-if="!records.length">{{ loadingHistory ? '載入中…' : '還沒有紀錄。' }}</li>
            <li v-for="record in records" :key="record.id">
              <time :datetime="record.created_at">{{ formatTime(record.created_at) }}</time>
              <span :class="{ minus: record.delta < 0 }">{{ describe(record) }}</span>
            </li>
          </ol>
        </li>
      </ul>
  </main>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useSaveQueue } from '../composables/useSaveQueue.js'

useHead({ title: '愛班服務管理', bodyAttrs: { class: 'service-page' } })
const ready = ref(false)
const busy = ref(true)
const error = ref('')
const students = ref([])
const openId = ref('')
const records = ref([])
const settingId = ref('')
const numberText = ref('')
const loadingHistory = ref(false)
const timeFormat = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
const formatTime = value => timeFormat.format(new Date(value))
const signed = delta => delta > 0 ? `＋${delta}` : `−${-delta}`
const describe = record => record.set_to == null ? signed(record.delta) : `設定為 ${record.set_to}（${signed(record.delta)}）`
const manage = body => $fetch('/api/service-records/manage', { method: 'POST', body, retry: 0, timeout: 10000 })
const status = err => err.statusCode ?? err.response?.status

// 逾時的請求可能已經寫入，因此重新讀取實際次數
const { saving, enqueue, settled } = useSaveQueue(async (err, name) => {
  if (status(err) === 401) return fail(err)
  openId.value = ''
  const reloaded = await load().then(() => true, () => false)
  error.value = reloaded ? `${name} 的次數可能未更新，已重新載入，請確認後再操作。` : '連線異常，畫面上的次數可能不正確，請重新整理頁面。'
})

async function load() {
  students.value = (await manage({ action: 'list' })).students
  ready.value = true
}

function fail(err, text) {
  if (status(err) === 401) {
    ready.value = false
    students.value = []
    openId.value = ''
    error.value = '登入已到期，請重新登入。'
  } else error.value = text
}

async function login(password) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await manage({ action: 'login', password })
    await load()
  } catch (err) {
    error.value = status(err) === 429 ? '嘗試次數過多，請稍後再試。'
      : status(err) === 401 ? '無法登入，請再試一次。' : '目前無法使用，請稍後再試。'
  } finally {
    busy.value = false
  }
}

async function logout() {
  await settled()
  try {
    await manage({ action: 'logout' })
    ready.value = false
    students.value = []
    openId.value = ''
    error.value = ''
  } catch {
    error.value = '登出失敗，請再試一次。'
  }
}

function saveNumber(student) {
  change(student, { action: 'set', setTo: Number(numberText.value) })
  settingId.value = ''
}

// 次數立即變化，再於背景依序儲存；每按一次都是一筆紀錄
function change(student, request) {
  student.total = request.action === 'set' ? request.setTo : student.total + request.delta
  error.value = ''
  enqueue(student, async () => {
    const { record } = await manage({ ...request, studentId: student.id })
    if (record && openId.value === student.id) addRecords([record])
  })
}

const addRecords = added => {
  records.value = [...new Map([...records.value, ...added].map(record => [record.id, record])).values()].sort((a, b) => b.id - a.id)
}

async function toggleHistory(student) {
  if (openId.value === student.id) {
    openId.value = ''
    return
  }
  openId.value = student.id
  records.value = []
  loadingHistory.value = true
  error.value = ''
  try {
    const result = await manage({ action: 'history', studentId: student.id })
    if (openId.value === student.id) addRecords(result.records)
  } catch (err) {
    fail(err, '紀錄載入失敗，請再試一次。')
  } finally {
    loadingHistory.value = false
  }
}

onMounted(async () => {
  try { await load() } catch { /* 尚未登入 */ }
  busy.value = false
})
</script>

<style scoped>
:global(body.service-page) { margin: 0; background: #f0faf4; }
.service { max-width: 1200px; margin: 0 auto; padding: 12px 16px 32px; box-sizing: border-box; color: #17352a; font-family: system-ui, sans-serif; }
header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
h1 { margin: 4px 0 0; font-size: 1.5rem; }
.saving { margin-left: auto; margin-right: 12px; color: #3d5a4c; }
.home-link { color: #08734a; }
button { min-height: 44px; padding: 6px 14px; border: 1px solid #a9ccb9; border-radius: 8px; background: white; color: #17352a; font: inherit; cursor: pointer; touch-action: manipulation; }
button:disabled { opacity: .5; cursor: default; }
.primary { background: #08734a; border-color: #08734a; color: white; font-weight: 700; }
.error { margin: 0 0 10px; color: #a22826; }
.students { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 330px), 1fr)); align-items: start; gap: 10px; margin: 0; padding: 0; list-style: none; }
.students > li { padding: 10px 12px; border: 1px solid #c2dfcf; border-radius: 12px; background: white; }
.row { display: flex; align-items: center; gap: 8px; }
.name { flex: 1; min-width: 0; font-size: 1.05rem; font-weight: 650; overflow-wrap: anywhere; }
.row strong { min-width: 2.2ch; text-align: center; font-size: 1.5rem; }
.set-form { display: flex; gap: 8px; margin-top: 8px; }
.set-form input { width: 5em; min-height: 44px; box-sizing: border-box; padding: 6px 10px; border: 1px solid #8fb8a2; border-radius: 8px; font: inherit; font-size: 1.1rem; text-align: center; }
.links { display: flex; gap: 16px; margin-top: 4px; }
.history-button { padding: 0 4px; border: 0; background: none; color: #08734a; text-decoration: underline; font-size: .9rem; }
.history { max-height: 220px; overflow-y: auto; margin: 0; padding: 6px 4px 0; list-style: none; border-top: 1px solid #dcebe3; }
.history li { display: flex; justify-content: space-between; padding: 3px 0; font-variant-numeric: tabular-nums; }
.minus { color: #a22826; }
</style>
