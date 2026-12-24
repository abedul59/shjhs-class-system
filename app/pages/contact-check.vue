<template>
  <StaffLogin v-if="!ready" title="📒 聯絡簿管理系統" note="此區域僅限授權人員進入" color="#b01e62" :error="error" :busy="busy" @submit="login" />
  <main v-else class="contact">
    <header>
      <NuxtLink to="/" class="home-link">← 首頁</NuxtLink>
      <h1>📒 聯絡簿管理</h1>
      <nav class="tabs" aria-label="檢視">
        <button v-for="tab in tabs" :key="tab.key" type="button" :aria-pressed="view === tab.key" :disabled="busy" @click="show(tab.key)">{{ tab.label }}<span class="wide">{{ tab.suffix }}</span></button>
      </nav>
      <div class="date-row">
        <button type="button" :disabled="busy" :aria-label="`前一${unit}`" @click="move(-1)">◀<span class="wide"> 前一{{ unit }}</span></button>
        <input v-model="date" type="date" :max="today" aria-label="日期" :disabled="busy" @change="load()" />
        <button type="button" :disabled="busy || nextDate > today" :aria-label="`後一${unit}`" @click="move(1)"><span class="wide">後一{{ unit }} </span>▶</button>
      </div>
      <button type="button" class="logout" @click="logout">登出</button>
    </header>

    <div class="tiles" :class="{ picking: view === 'day' }">
      <div v-for="tile in tiles" :key="tile.key" :class="tile.key"><span>{{ tile.label }}</span><strong>{{ tile.count }}</strong></div>
    </div>
    <div class="status-row">
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-else-if="view !== 'day' && stats">{{ stats.from }} ～ {{ stats.to }}，共檢查 {{ stats.days }} 天</p>
      <p v-else class="saving" role="status">{{ busy ? '載入中…' : saving ? '⏳ 儲存中…' : '✓ 已儲存' }}</p>
      <label v-if="canPublish" class="switch"><input type="checkbox" role="switch" :checked="homeVisible" :disabled="publishing" @change="publish" /><i aria-hidden="true"></i>首頁顯示統計細節</label>
    </div>

    <template v-if="view === 'day'">
      <!-- 手機：先選項目，再點學生 -->
      <div class="modes" role="group" aria-label="要登記的項目">
        <button v-for="field in fields" :key="field.key" type="button" :class="field.key" :aria-pressed="mode === field.key" @click="mode = field.key">
          {{ field.label }}<strong>{{ countOf(field.key) }}</strong>
        </button>
      </div>
      <ul class="students">
        <li v-for="student in students" :key="student.id" :class="{ done: checkOf(student).submitted }">
          <div class="card-top">
            <span class="seat">{{ student.seat }}</span>
            <span class="name">{{ student.name }}</span>
            <button type="button" class="check submitted" :aria-pressed="Boolean(checkOf(student).submitted)" :disabled="busy" @click="toggle(student, 'submitted')">繳交</button>
          </div>
          <div class="flags">
            <button v-for="field in fields.slice(1)" :key="field.key" type="button" class="check" :class="field.key" :aria-pressed="Boolean(checkOf(student)[field.key])"
              :disabled="busy || !canToggle(student, field.key)" @click="toggle(student, field.key)"><template v-for="part in field.parts" :key="part">{{ part }}<wbr></template></button>
          </div>
          <button type="button" class="tile" :aria-pressed="Boolean(checkOf(student)[mode])" :disabled="busy || !canToggle(student, mode)" @click="toggle(student, mode)">
            <span><small>{{ student.seat }}</small> {{ student.name }}</span>
            <span class="badges"><i v-for="field in fields.filter(item => checkOf(student)[item.key])" :key="field.key" :class="field.key">{{ field.short }}</i></span>
          </button>
        </li>
      </ul>
    </template>
    <ContactStatsTable v-else-if="stats" :rows="stats.rows" />
  </main>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { applyCheck, canSetCheck } from '../utils/contactCheckRules.js'
import { contactColumns as fieldsWithMissing, contactFields as fields } from '../utils/contactCheckLabels.js'
import { taiwanDateISO } from '../utils/examSchedule.js'

useHead({ title: '聯絡簿管理', bodyAttrs: { class: 'contact-check-page' } })
const tabs = [{ key: 'day', label: '每日', suffix: '登記' }, { key: 'week', label: '每週', suffix: '統計' }, { key: 'month', label: '每月', suffix: '統計' }]
const today = ref(taiwanDateISO())
const date = ref(today.value)
const view = ref('day')
const ready = ref(false)
const busy = ref(true)
const homeVisible = ref(false)
const canPublish = ref(false)
const publishing = ref(false)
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
const tiles = computed(() => fieldsWithMissing.map(column => ({
  ...column,
  count: view.value !== 'day' ? (stats.value?.rows || []).reduce((sum, row) => sum + row[column.key], 0)
    : column.key === 'missing' ? students.value.length - countOf('submitted') : countOf(column.key)
})))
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

async function loadSettings() {
  const result = await manage({ action: 'settings' })
  homeVisible.value = result.visible
  canPublish.value = result.canPublish
}
async function publish(event) {
  const visible = event.target.checked
  publishing.value = true
  error.value = ''
  try {
    homeVisible.value = (await manage({ action: 'visibility', visible })).visible
  } catch (err) {
    event.target.checked = homeVisible.value
    fail(err, '開關未儲存成功，請再試一次。')
  } finally {
    publishing.value = false
  }
}

async function login(password) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await manage({ action: 'login', password })
    await Promise.all([fetchView(), loadSettings()])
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
    await Promise.all([fetchView(), loadSettings()])
    ready.value = true
  } catch { /* 尚未登入 */ }
  busy.value = false
})
</script>

<style scoped>
:global(body.contact-check-page) { margin: 0; background: #f3f5f9; }
.submitted { --c: #08734a; --t: #e4f5ec; } .missing { --c: #475569; } .not_written { --c: #b42318; --t: #fde8e6; }
.too_short { --c: #b45309; --t: #fdf0d9; } .unsigned { --c: #6941c6; --t: #efe8fd; }
/* 一個畫面容納全班：清單依剩餘高度平均分配 */
.contact { display: flex; flex-direction: column; height: 100vh; height: 100dvh; box-sizing: border-box; padding: 0 16px max(12px, env(safe-area-inset-bottom)); color: #1e293b; font-family: system-ui, sans-serif; }
button { min-height: 38px; padding: 4px 12px; border: 1px solid #cbd3df; border-radius: 8px; background: white; color: inherit; font: inherit; cursor: pointer; touch-action: manipulation; }
button:disabled { cursor: default; }
button:focus-visible, input:focus-visible { outline: 3px solid #2f6fd6; outline-offset: 1px; }
header { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; margin: 0 -16px; padding: 8px 16px; background: #9d174d; color: white; }
h1 { margin: 0; font-size: 1.3rem; white-space: nowrap; }
.home-link { color: #ffe0ec; white-space: nowrap; }
.tabs { display: flex; padding: 3px; border-radius: 10px; background: #7a0f3a; }
.tabs button { min-height: 34px; border: 0; background: none; color: #ffe0ec; white-space: nowrap; }
.tabs button[aria-pressed="true"] { background: white; color: #9d174d; font-weight: 700; }
.date-row { display: flex; gap: 6px; margin-left: auto; }
.date-row button, .logout { border-color: #d98aac; background: none; color: white; white-space: nowrap; }
.date-row button:disabled { opacity: .45; }
.date-row input { min-width: 0; min-height: 38px; box-sizing: border-box; padding: 4px 8px; border: 0; border-radius: 8px; background: white; color: #1e293b; font: inherit; font-size: 16px; }
.tiles { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; margin-top: 10px; }
.tiles div { display: flex; align-items: center; justify-content: space-between; padding: 3px 16px; border-left: 6px solid var(--c); border-radius: 10px; background: white; font-weight: 600; box-shadow: 0 1px 3px rgba(30, 41, 59, .14); }
.tiles strong { color: var(--c); font-size: 1.6rem; line-height: 1.25; font-variant-numeric: tabular-nums; }
.status-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 30px; margin: 4px 0; }
.status-row p { margin: 0; color: #526077; }
.status-row .error { color: #b42318; font-weight: 600; }
.switch { position: relative; display: flex; align-items: center; gap: 8px; margin-left: auto; cursor: pointer; white-space: nowrap; }
.switch input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.switch i { position: relative; width: 40px; height: 22px; border-radius: 11px; background: #8b97a8; }
.switch i::after { content: ''; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: white; transition: left .15s; }
.switch input:checked + i { background: #08734a; } .switch input:checked + i::after { left: 21px; }
.switch input:focus-visible + i { outline: 3px solid #2f6fd6; outline-offset: 2px; }
.students { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); grid-auto-rows: minmax(92px, 1fr); gap: 10px; margin: 0; padding: 1px 1px 3px; list-style: none; }
.students li { display: flex; flex-direction: column; gap: 6px; min-width: 0; min-height: 0; box-sizing: border-box; padding: 8px; border-top: 4px solid #cbd3df; border-radius: 12px; background: white; box-shadow: 0 1px 4px rgba(30, 41, 59, .16); }
.students .done { border-top-color: #12935f; background: #f4fbf7; }
.card-top { flex: 1; display: flex; align-items: center; gap: 6px; min-height: 0; }
.seat { flex: none; display: grid; place-items: center; width: 1.75em; height: 1.75em; border-radius: 50%; background: #e8ecf3; color: #475569; font-size: clamp(.8rem, .95vw, 1.1rem); font-weight: 700; }
.done .seat { background: #12784f; color: white; }
.name { flex: 1; min-width: 0; font-size: clamp(.95rem, 1.2vw, 1.4rem); font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.check { min-height: 0; padding: 0 2px; border: 1.5px solid var(--c); background: white; color: var(--c); font-weight: 650; line-height: 1.15; word-break: keep-all; transition: background .1s; }
.check:not(:disabled):hover { background: var(--t); }
.check[aria-pressed="true"], .check[aria-pressed="true"]:hover { background: var(--c); color: white; }
.check:disabled { border-color: #e0e5ec; background: #f6f8fb; color: #98a3b3; }
.card-top .check { flex: none; align-self: stretch; width: 31%; max-height: 62px; margin: auto 0; min-height: 32px; font-size: clamp(.85rem, 1.05vw, 1.2rem); }
.flags { flex: 1; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; min-height: 36px; }
.flags .check { font-size: clamp(.74rem, .92vw, 1.05rem); }
.modes, .tile { display: none; }
@media (max-width: 1250px) { .students { grid-template-columns: repeat(6, minmax(0, 1fr)); grid-auto-rows: minmax(84px, 1fr); gap: 7px; } header { gap: 6px 10px; } }
@media (max-width: 999px) {
  .contact { padding: 0 8px max(6px, env(safe-area-inset-bottom)); }
  .wide, .card-top, .flags, .tiles.picking { display: none; }
  header { gap: 6px 8px; margin: 0 -8px; padding: 6px 8px; }
  h1 { flex: 1; font-size: 1.1rem; }
  .logout { order: 1; min-height: 34px; } .tabs { order: 2; } .date-row { order: 3; flex: 1; gap: 4px; margin: 0; }
  .tabs button { min-height: 32px; padding: 2px 9px; }
  .date-row button { padding: 4px 8px; } .date-row input { flex: 1; width: 0; padding: 4px; }
  .tiles { gap: 4px; margin-top: 6px; }
  .tiles div { flex-direction: column; padding: 2px 0; border-left: 0; border-top: 4px solid var(--c); font-size: .72rem; white-space: nowrap; }
  .tiles strong { font-size: 1.15rem; }
  .status-row { min-height: 28px; margin: 3px 0; font-size: .88rem; }
  .modes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; margin-bottom: 6px; }
  .modes button { min-height: 46px; padding: 2px; border: 1.5px solid var(--c); color: var(--c); font-size: .84rem; font-weight: 650; line-height: 1.15; }
  .modes button[aria-pressed="true"] { background: var(--c); color: white; }
  .modes strong { display: block; }
  .students { grid-template-columns: repeat(4, minmax(0, 1fr)); grid-auto-rows: minmax(44px, 1fr); gap: 5px; }
  .students li { padding: 0; border: 0; border-radius: 10px; }
  .tile { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-width: 0; min-height: 0; padding: 1px; border-width: 1.5px; border-radius: 10px; background: none; font-size: .95rem; font-weight: 700; line-height: 1.15; }
  .tile small { color: #526077; font-weight: 600; }
  .tile:disabled { color: #8c97a7; }
  .done .tile { border-color: #12935f; background: #e4f5ec; }
  .badges { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px; }
  .badges i { padding: 0 3px; border-radius: 4px; background: var(--c); color: white; font-size: .7rem; font-style: normal; }
}
</style>
