<template>
  <main class="contact" :class="{ fit: ready }">
    <header>
      <NuxtLink to="/" class="home-link">← 首頁</NuxtLink>
      <h1>聯絡簿管理</h1>
      <button v-if="ready" type="button" class="logout" @click="logout">登出</button>
    </header>

    <form v-if="!ready" class="login" novalidate @submit.prevent="login">
      <input v-model="password" type="password" placeholder="請輸入密碼" aria-label="密碼" autocomplete="off" :disabled="busy" />
      <button type="submit" class="primary" :disabled="busy">進入</button>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>

    <template v-else>
      <div class="toolbar">
        <nav class="tabs" aria-label="檢視">
          <button v-for="tab in tabs" :key="tab.key" type="button" :aria-pressed="view === tab.key" :disabled="busy" @click="show(tab.key)">{{ tab.label }}<span class="wide">{{ tab.suffix }}</span></button>
        </nav>
        <div class="date-row">
          <button type="button" :disabled="busy" :aria-label="`前一${unit}`" @click="move(-1)">←<span class="wide"> 前一{{ unit }}</span></button>
          <input v-model="date" type="date" :max="today" aria-label="日期" :disabled="busy" @change="load()" />
          <button type="button" :disabled="busy || nextDate > today" :aria-label="`後一${unit}`" @click="move(1)"><span class="wide">後一{{ unit }} </span>→</button>
        </div>
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <template v-if="view === 'day'">
        <p class="summary">
          <span>未繳交 <strong>{{ students.length - countOf('submitted') }}</strong></span>
          <span v-for="field in fields" :key="field.key" class="wide">{{ field.label }} <strong>{{ countOf(field.key) }}</strong></span>
          <span class="saving" role="status">{{ saving ? '儲存中…' : '已儲存' }}</span>
        </p>
        <!-- 手機：先選項目，再點學生 -->
        <div class="modes" role="group" aria-label="要登記的項目">
          <button v-for="field in fields" :key="field.key" type="button" :class="field.key" :aria-pressed="mode === field.key" @click="mode = field.key">
            {{ field.label }}<strong>{{ countOf(field.key) }}</strong>
          </button>
        </div>
        <ul class="students">
          <li v-for="student in students" :key="student.id" :class="{ done: checkOf(student).submitted }">
            <span class="name">{{ student.seat }} {{ student.name }}</span>
            <div class="checks">
              <button v-for="field in fields" :key="field.key" type="button" :class="field.key" :aria-pressed="Boolean(checkOf(student)[field.key])"
                :disabled="busy || !canToggle(student, field.key)" @click="toggle(student, field.key)">{{ field.label }}</button>
            </div>
            <button type="button" class="tile" :aria-pressed="Boolean(checkOf(student)[mode])" :disabled="busy || !canToggle(student, mode)" @click="toggle(student, mode)">
              <span>{{ student.seat }} {{ student.name }}</span>
              <span class="badges"><i v-for="field in fields.filter(item => checkOf(student)[item.key])" :key="field.key" :class="field.key">{{ field.short }}</i></span>
            </button>
          </li>
        </ul>
      </template>

      <template v-else-if="stats">
        <p class="summary">
          <span>{{ stats.from }} ～ {{ stats.to }}，檢查 {{ stats.days }} 天</span>
          <span class="wide">全班合計</span>
          <span v-for="column in columns" :key="column.key" class="wide">{{ column.label }} <strong>{{ totalOf(column.key) }}</strong></span>
        </p>
        <div class="tables">
          <table v-for="(rows, index) in statHalves" :key="index">
            <thead><tr><th scope="col">學生</th><th v-for="column in columns" :key="column.key" scope="col"><span v-if="column.key === 'unsigned'" class="wide">家長</span>{{ column.key === 'unsigned' ? '未簽名' : column.label }}</th></tr></thead>
            <tbody>
              <tr v-for="row in rows" :key="row.id">
                <th scope="row">{{ row.seat }} {{ row.name }}</th>
                <td v-for="column in columns" :key="column.key" :class="{ bad: column.key !== 'submitted' && row[column.key] }">{{ row[column.key] }}</td>
              </tr>
              <tr v-if="index" class="total"><th scope="row">合計</th><td v-for="column in columns" :key="column.key">{{ totalOf(column.key) }}</td></tr>
            </tbody>
          </table>
        </div>
      </template>
    </template>
  </main>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { applyCheck, canSetCheck } from '../utils/contactCheckRules.js'
import { taiwanDateISO } from '../utils/examSchedule.js'

useHead({ title: '聯絡簿管理', bodyAttrs: { class: 'contact-check-page' } })
const tabs = [{ key: 'day', label: '每日', suffix: '登記' }, { key: 'week', label: '每週', suffix: '統計' }, { key: 'month', label: '每月', suffix: '統計' }]
const fields = [
  { key: 'submitted', label: '繳交', short: '繳' }, { key: 'not_written', label: '沒有書寫', short: '沒寫' },
  { key: 'too_short', label: '未滿字數', short: '字數' }, { key: 'unsigned', label: '家長未簽名', short: '簽名' }
]
const columns = [fields[0], { key: 'missing', label: '未繳交' }, ...fields.slice(1)]
const today = ref(taiwanDateISO())
const date = ref(today.value)
const view = ref('day')
const ready = ref(false)
const busy = ref(true)
const password = ref('')
const error = ref('')
const students = ref([])
const checks = ref({})
const stats = ref(null)
const mode = ref('submitted')
const saving = ref(0)
const queues = new Map() // 每位學生依序儲存，不同學生同時進行
const unit = computed(() => ({ day: '天', week: '週', month: '月' })[view.value])
const checkOf = student => checks.value[student.id] || {}
const countOf = key => students.value.filter(student => checkOf(student)[key]).length
const canToggle = (student, field) => canSetCheck(checkOf(student), field, !checkOf(student)[field])
const totalOf = key => stats.value.rows.reduce((sum, row) => sum + row[key], 0)
const statHalves = computed(() => {
  const rows = stats.value?.rows || []
  const half = Math.ceil((rows.length + 1) / 2)
  return [rows.slice(0, half), rows.slice(half)]
})
const manage = body => $fetch('/api/contact-checks/manage', { method: 'POST', body, retry: 0, timeout: 10000 })
const status = err => err.statusCode ?? err.response?.status

function shifted(step) {
  const day = new Date(date.value)
  if (view.value === 'month') return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + step, 1)).toISOString().slice(0, 10)
  day.setUTCDate(day.getUTCDate() + step * (view.value === 'week' ? 7 : 1))
  if (view.value === 'week' && step > 0) day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7) // 以該週週一判斷是否為未來
  return day.toISOString().slice(0, 10)
}
const nextDate = computed(() => date.value ? shifted(1) : today.value)

function fail(err, text) {
  if (status(err) === 401) {
    ready.value = false
    students.value = []
    checks.value = {}
    stats.value = null
    error.value = '登入已到期，請重新登入。'
  } else error.value = text
}

async function fetchView() {
  today.value = taiwanDateISO()
  if (!date.value || date.value > today.value) date.value = today.value
  if (view.value === 'day') {
    const result = await manage({ action: 'day', date: date.value })
    students.value = result.students
    checks.value = Object.fromEntries(result.checks.map(check => [check.student_id, check]))
  } else {
    stats.value = await manage({ action: 'stats', period: view.value, date: date.value })
  }
}

async function load(message = '') {
  busy.value = true
  error.value = message
  await Promise.all(queues.values()) // 等尚未存完的登記寫入，再讀取
  // 先清空，避免載入失敗時把其他日期的資料當成目前日期
  checks.value = {}
  students.value = []
  stats.value = null
  try { await fetchView() } catch (err) { fail(err, '載入失敗，請再試一次。') } finally { busy.value = false }
}
function show(key) { view.value = key; return load() }
function move(step) { date.value = shifted(step); return load() }

async function login() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await manage({ action: 'login', password: password.value })
    password.value = ''
    await fetchView()
    ready.value = true
  } catch (err) {
    error.value = status(err) === 429 ? '嘗試次數過多，請稍後再試。'
      : status(err) === 401 ? '無法登入，請再試一次。' : '目前無法使用，請稍後再試。'
  } finally {
    busy.value = false
  }
}

async function logout() {
  try {
    await manage({ action: 'logout' })
    fail({ statusCode: 401 })
    error.value = ''
  } catch {
    error.value = '登出失敗，請再試一次。'
  }
}

// 畫面立即變化，再於背景依序儲存；失敗時重新讀取實際資料
function toggle(student, field) {
  if (!canToggle(student, field)) return
  const day = date.value
  const value = !checkOf(student)[field]
  checks.value = { ...checks.value, [student.id]: applyCheck(checkOf(student), field, value) }
  error.value = ''
  saving.value++
  const previous = queues.get(student.id) || Promise.resolve(true)
  const job = previous.then(async ok => {
    if (!ok) return false // 前一筆失敗，後續以重新讀取的資料為準
    try {
      await manage({ action: 'set', studentId: student.id, date: day, field, value })
      return true
    } catch (err) {
      failure = { err, name: student.name }
      return false
    }
  }).finally(() => {
    saving.value--
    if (queues.get(student.id) === job) queues.delete(student.id)
    if (!saving.value && failure) recover()
  })
  queues.set(student.id, job)
}

let failure = null
async function recover() {
  const { err, name } = failure
  failure = null
  const text = `${name} 的登記未儲存成功，已重新載入，請再登記一次。`
  if (status(err) === 401) fail(err)
  else await load(text)
}

const leaveText = '還有登記正在儲存，確定要離開嗎？'
const warnUnsaved = event => { if (saving.value) event.preventDefault() }
onBeforeRouteLeave(() => !saving.value || confirm(leaveText))
onBeforeUnmount(() => window.removeEventListener('beforeunload', warnUnsaved))

onMounted(async () => {
  window.addEventListener('beforeunload', warnUnsaved)
  try {
    await fetchView()
    ready.value = true
  } catch { /* 尚未登入 */ }
  busy.value = false
})
</script>

<style scoped>
:global(body.contact-check-page) { margin: 0; background: #fbf3f7; }
.contact { margin: 0 auto; padding: 8px 12px; box-sizing: border-box; color: #3a1e2d; font-family: system-ui, sans-serif; }
/* 一個畫面容納全班：清單依剩餘高度平均分配 */
.fit { display: flex; flex-direction: column; height: 100vh; height: 100dvh; padding-bottom: max(8px, env(safe-area-inset-bottom)); }
header { display: flex; align-items: center; gap: 12px; }
h1 { margin: 0; font-size: 1.25rem; }
.home-link { color: #9d174d; white-space: nowrap; }
.logout { margin-left: auto; }
button { min-height: 38px; padding: 4px 12px; border: 1px solid #ddbccb; border-radius: 8px; background: white; color: #3a1e2d; font: inherit; cursor: pointer; touch-action: manipulation; }
button:disabled { opacity: .45; cursor: default; }
.primary, .tabs button[aria-pressed="true"] { background: #9d174d; border-color: #9d174d; color: white; font-weight: 700; }
.login { display: grid; gap: 10px; max-width: 360px; margin: 40px auto; }
input { min-height: 38px; box-sizing: border-box; padding: 4px 10px; border: 1px solid #c99bb0; border-radius: 8px; background: white; color: inherit; font: inherit; font-size: 16px; }
.login input, .login button { min-height: 46px; }
.error { margin: 4px 0; color: #a22826; }
.toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 12px; margin-top: 6px; }
.tabs, .date-row { display: flex; gap: 6px; }
.summary { display: flex; flex-wrap: wrap; gap: 2px 16px; margin: 6px 0; }
.saving { margin-left: auto; color: #6b4a5a; }
.students { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); grid-auto-rows: minmax(56px, 1fr); gap: 5px; margin: 0; padding: 0; list-style: none; }
.students li { display: flex; flex-direction: column; justify-content: center; gap: 2px; min-width: 0; padding: 2px 8px; border: 1px solid #e6cbd7; border-radius: 10px; background: white; }
.students .done { border-color: #57b384; background: #f3fbf6; }
.name { font-weight: 650; line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.checks { display: grid; grid-template-columns: 1fr 1.35fr 1.35fr 1.6fr; gap: 4px; }
.checks button { min-height: 30px; padding: 2px 0; font-size: clamp(.78rem, 1.02vw, 1rem); white-space: nowrap; }
.checks button[aria-pressed="true"], .modes button[aria-pressed="true"] { background: #b45309; border-color: #b45309; color: white; font-weight: 700; }
.checks .submitted[aria-pressed="true"], .modes .submitted[aria-pressed="true"] { background: #08734a; border-color: #08734a; }
.modes, .tile { display: none; }
.tables { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
table { width: 100%; height: 100%; table-layout: fixed; border-collapse: collapse; background: white; }
th, td { padding: 0 4px; text-align: center; border: 1px solid #f0dfe7; line-height: 1.2; font-variant-numeric: tabular-nums; }
th:first-child { width: 24%; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
thead th { height: 28px; background: #f8e6ee; font-size: .9rem; }
.total { background: #f8e6ee; font-weight: 700; }
.bad { color: #a63d06; font-weight: 700; }
@media (min-width: 1700px) { .students { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
@media (max-width: 999px) {
  .contact { padding: 4px 8px; }
  .wide, .name, .checks { display: none; }
  .toolbar { flex-wrap: nowrap; gap: 6px; margin-top: 4px; }
  .tabs, .date-row { gap: 4px; min-width: 0; }
  .tabs button { font-size: .95rem; white-space: nowrap; }
  .tabs { flex: none; }
  .tabs button { padding: 4px 7px; }
  .date-row { flex: 1; justify-content: flex-end; }
  .date-row button { padding: 4px 8px; }
  .date-row input { min-width: 0; width: 100%; max-width: 150px; padding: 4px; font-size: 16px; }
  .summary { margin: 4px 0; }
  .modes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; margin-bottom: 6px; }
  .modes button { min-height: 46px; padding: 2px; font-size: .84rem; line-height: 1.15; }
  .modes strong { display: block; }
  .students { grid-template-columns: repeat(4, minmax(0, 1fr)); grid-auto-rows: minmax(46px, 1fr); gap: 5px; }
  .students li { padding: 0; border: 0; background: none; }
  .tile { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-width: 0; min-height: 0; padding: 1px; font-size: .92rem; font-weight: 650; line-height: 1.15; }
  .done .tile { border: 2px solid #08734a; background: #e2f5ea; }
  .badges { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px; }
  .badges i { padding: 0 3px; border-radius: 4px; background: #b45309; color: white; font-size: .72rem; font-style: normal; }
  .badges .submitted { background: #08734a; }
  .tables { display: flex; flex-direction: column; gap: 0; }
  table { flex: 14 1 0; height: auto; font-size: .8rem; }
  table + table { flex-grow: 13; }
  table + table thead { display: none; }
  thead th { height: 20px; font-size: .68rem; padding: 0; white-space: nowrap; }
  th, td { padding: 0 2px; line-height: 1.1; }
  th:first-child { width: 25%; }
}
</style>
