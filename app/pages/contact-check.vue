<template>
  <main class="contact">
    <header>
      <div>
        <NuxtLink to="/" class="home-link">← 首頁</NuxtLink>
        <h1>聯絡簿管理</h1>
      </div>
      <button v-if="ready" type="button" @click="logout">登出</button>
    </header>

    <form v-if="!ready" class="login" novalidate @submit.prevent="login">
      <input v-model="password" type="password" placeholder="請輸入密碼" aria-label="密碼" autocomplete="off" :disabled="busy" />
      <button type="submit" class="primary" :disabled="busy">進入</button>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>

    <template v-else>
      <nav class="tabs" aria-label="檢視">
        <button v-for="tab in tabs" :key="tab.key" type="button" :aria-pressed="view === tab.key" :disabled="busy" @click="show(tab.key)">{{ tab.label }}</button>
      </nav>
      <div class="date-row">
        <button type="button" :disabled="busy" @click="move(-1)">← 前一{{ unit }}</button>
        <input v-model="date" type="date" :max="today" aria-label="日期" :disabled="busy" @change="load()" />
        <button type="button" :disabled="busy || nextDate > today" @click="move(1)">後一{{ unit }} →</button>
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <template v-if="view === 'day'">
        <p class="summary" role="status">
          <span v-for="field in fields" :key="field.key">{{ field.label }} <strong>{{ countOf(field.key) }}</strong></span>
          <span>未繳交 <strong>{{ students.length - countOf('submitted') }}</strong></span>
        </p>
        <ul class="students">
          <li v-for="student in students" :key="student.id" :class="{ done: checkOf(student).submitted }">
            <span class="name">{{ student.seat }} 號 {{ student.name }}</span>
            <div class="checks">
              <button v-for="field in fields" :key="field.key" type="button" :class="field.key" :aria-pressed="Boolean(checkOf(student)[field.key])"
                :disabled="busy || pending[student.id]" @click="toggle(student, field.key)">{{ field.label }}</button>
            </div>
          </li>
        </ul>
      </template>

      <template v-else-if="stats">
        <p class="summary">{{ stats.from }} ～ {{ stats.to }}，共檢查 <strong>{{ stats.days }}</strong> 天</p>
        <div class="table-wrap">
          <table>
            <thead><tr><th scope="col">學生</th><th v-for="column in columns" :key="column.key" scope="col">{{ column.label }}</th></tr></thead>
            <tbody>
              <tr v-for="row in stats.rows" :key="row.id">
                <th scope="row">{{ row.seat }} {{ row.name }}</th>
                <td v-for="column in columns" :key="column.key" :class="{ bad: column.key !== 'submitted' && row[column.key] }">{{ row[column.key] }}</td>
              </tr>
            </tbody>
            <tfoot><tr><th scope="row">全班合計</th><td v-for="column in columns" :key="column.key">{{ stats.rows.reduce((sum, row) => sum + row[column.key], 0) }}</td></tr></tfoot>
          </table>
        </div>
      </template>
    </template>
  </main>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { taiwanDateISO } from '../utils/examSchedule.js'

useHead({ title: '聯絡簿管理', bodyAttrs: { class: 'contact-check-page' } })
const tabs = [{ key: 'day', label: '每日登記' }, { key: 'week', label: '每週統計' }, { key: 'month', label: '每月統計' }]
const fields = [
  { key: 'submitted', label: '繳交' }, { key: 'not_written', label: '沒有書寫' },
  { key: 'too_short', label: '未滿字數' }, { key: 'unsigned', label: '家長未簽名' }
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
const pending = reactive({})
const unit = computed(() => ({ day: '天', week: '週', month: '月' })[view.value])
const checkOf = student => checks.value[student.id] || {}
const countOf = key => students.value.filter(student => checkOf(student)[key]).length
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

async function load() {
  busy.value = true
  error.value = ''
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

async function toggle(student, field) {
  const day = date.value
  pending[student.id] = true
  error.value = ''
  try {
    const { check } = await manage({ action: 'set', studentId: student.id, date: day, field, value: !checkOf(student)[field] })
    if (date.value === day) checks.value = { ...checks.value, [student.id]: check }
  } catch (err) {
    if (status(err) !== 401) await load()
    fail(err, `${student.name} 的登記可能未儲存，請確認後再操作。`)
  } finally {
    pending[student.id] = false
  }
}

onMounted(async () => {
  try {
    await fetchView()
    ready.value = true
  } catch { /* 尚未登入 */ }
  busy.value = false
})
</script>

<style scoped>
:global(body.contact-check-page) { margin: 0; background: #fbf3f7; }
.contact { max-width: 1200px; margin: 0 auto; padding: 12px 16px 32px; box-sizing: border-box; color: #3a1e2d; font-family: system-ui, sans-serif; }
header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
h1 { margin: 4px 0 0; font-size: 1.5rem; }
.home-link { color: #9d174d; }
button { min-height: 44px; padding: 6px 12px; border: 1px solid #ddbccb; border-radius: 8px; background: white; color: #3a1e2d; font: inherit; cursor: pointer; }
button:disabled { opacity: .55; cursor: default; }
.primary, .tabs button[aria-pressed="true"] { background: #9d174d; border-color: #9d174d; color: white; font-weight: 700; }
.login { display: grid; gap: 10px; max-width: 360px; margin: 40px auto; }
input { min-height: 44px; box-sizing: border-box; padding: 8px 10px; border: 1px solid #c99bb0; border-radius: 8px; background: white; color: inherit; font: inherit; font-size: 16px; }
.error { margin: 0 0 10px; color: #a22826; }
.tabs { display: flex; gap: 8px; margin-bottom: 10px; }
.tabs button { flex: 1; max-width: 180px; padding: 6px; }
.date-row { display: flex; gap: 8px; margin-bottom: 10px; }
.date-row input { min-width: 0; flex: 0 1 180px; }
.date-row button { white-space: nowrap; padding: 6px 8px; }
.summary { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 0 0 10px; }
.students { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 370px), 1fr)); gap: 10px; margin: 0; padding: 0; list-style: none; }
.students li { padding: 10px 12px; border: 1px solid #e6cbd7; border-radius: 12px; background: white; }
.students .done { border-color: #57b384; }
.name { font-size: 1.05rem; font-weight: 650; }
.checks { display: grid; grid-template-columns: 1fr 1.25fr 1.25fr 1.45fr; gap: 6px; margin-top: 8px; }
.checks button { min-height: 48px; padding: 4px 2px; font-size: .92rem; }
.checks button[aria-pressed="true"] { background: #b45309; border-color: #b45309; color: white; font-weight: 700; }
.checks .submitted[aria-pressed="true"] { background: #08734a; border-color: #08734a; }
.table-wrap { overflow-x: auto; border: 1px solid #e6cbd7; border-radius: 12px; background: white; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 8px 6px; text-align: center; border-bottom: 1px solid #f0dfe7; font-variant-numeric: tabular-nums; }
tbody th, tfoot th, thead th:first-child { text-align: left; white-space: nowrap; }
thead th { background: #f8e6ee; font-size: .92rem; }
tfoot { font-weight: 700; background: #fbf3f7; }
.bad { color: #a63d06; font-weight: 700; }
@media (max-width: 600px) {
  .contact { padding: 10px 10px 28px; }
  th, td { padding: 8px 4px; font-size: .88rem; }
  thead th { font-size: .8rem; }
}
</style>
