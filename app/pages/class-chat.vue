<template>
  <main class="class-chat" :class="{ 'room-open': role }">
    <header class="room-header">
      <div>
        <NuxtLink to="/" class="home-link">← 首頁</NuxtLink>
        <h1>全班即時聊天室</h1>
      </div>
      <button v-if="role" class="quiet-button" type="button" :disabled="sending || busy" @click="logout">登出</button>
    </header>

    <section v-if="!role" class="login">
      <div class="login-roles" aria-label="登入身分">
        <button v-for="option in loginOptions" :key="option.value" type="button" :aria-pressed="loginRole === option.value"
          :disabled="busy" @click="selectRole(option.value)">{{ option.label }}</button>
      </div>
      <form class="login-form" novalidate @submit.prevent="login">
        <template v-if="loginRole === 'student'">
          <label for="chat-student">座號與暱稱</label>
          <select id="chat-student" v-model="studentId" required :disabled="busy || loadingStudents">
            <option value="" disabled>{{ loadingStudents ? '載入名單中…' : '請選擇座號' }}</option>
            <option v-for="student in students" :key="student.id" :value="String(student.id)">
              {{ student.seat_number }} 號 {{ student.hidden_name }}
            </option>
          </select>
          <label for="chat-birthday">生日（西元年月日，共 8 碼）</label>
          <input id="chat-birthday" v-model="birthday" type="password" inputmode="numeric" autocomplete="off" maxlength="8" pattern="[0-9]{8}" required :disabled="busy" />
          <label for="chat-student-id">身分證後五碼</label>
          <input id="chat-student-id" v-model="idLast5" type="password" inputmode="numeric" autocomplete="off" maxlength="5" pattern="[0-9]{5}" required :disabled="busy" />
        </template>
        <template v-else>
          <input id="chat-teacher-code" v-model="teacherCode" type="password" aria-label="導師登入" autocomplete="off" required :disabled="busy" />
        </template>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <p v-else-if="loginRole === 'student' && rosterError" class="error" role="alert">{{ rosterError }}</p>
        <button class="primary-button" type="submit" :disabled="busy">{{ busy ? '登入中…' : '進入聊天室' }}</button>
      </form>
    </section>

    <template v-else>
      <section ref="history" class="chat-history" aria-label="全班聊天訊息" tabindex="0">
        <button v-if="hasOlder" class="load-older quiet-button" type="button" :disabled="loadingOlder" @click="loadOlder">
          {{ loadingOlder ? '載入中…' : '載入較早訊息' }}
        </button>
        <p v-if="!messages.length" class="empty">目前還沒有訊息。</p>
        <ol class="messages">
          <li v-for="message in messages" :key="message.id" class="message" :class="{ mine: message.mine }">
            <div class="bubble" :class="{ teacher: message.sender_role === 'teacher' }">
              <div class="message-meta">
                <strong>{{ message.mine && message.sender_role === 'student' ? '我' : message.sender_name }}</strong>
                <time :datetime="message.created_at">{{ formatTime(message.created_at) }}</time>
              </div>
              <p>{{ message.content }}</p>
            </div>
          </li>
        </ol>
      </section>
      <div class="composer">
        <button v-if="showLatest" class="quiet-button latest-button" type="button" @click="scrollToLatest">查看最新訊息 ↓</button>
        <p v-if="error || connectionError" class="error" role="status">{{ error || connectionError }}</p>
        <form @submit.prevent="send">
          <textarea v-model="draft" rows="1" maxlength="1000" aria-label="聊天訊息" placeholder="輸入訊息" :readonly="sending"></textarea>
          <button type="submit" class="primary-button" :disabled="sending || busy || !draft.trim()">{{ sending ? '傳送中…' : '傳送' }}</button>
        </form>
      </div>
    </template>
  </main>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue'

useHead({
  title: '全班即時聊天室',
  bodyAttrs: { class: 'class-chat-page' },
  meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content' }]
})
const supabase = useSupabaseClient()
const loginOptions = [{ value: 'student', label: '學生登入' }, { value: 'teacher', label: '導師登入' }]
const loginRole = ref('student')
const role = ref('')
const students = ref([])
const studentId = ref('')
const birthday = ref('')
const idLast5 = ref('')
const teacherCode = ref('')
const messages = ref([])
const history = ref(null)
const draft = ref('')
const error = ref('')
const connectionError = ref('')
const rosterError = ref('')
const busy = ref(true)
const sending = ref(false)
const loadingStudents = ref(true)
const loadingOlder = ref(false)
const hasOlder = ref(false)
const showLatest = ref(false)
const timeFormat = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const formatTime = value => timeFormat.format(new Date(value))
let updating = false
let generation = 0
let timer
let pendingMessage
let disposed = false
const api = (path, options) => $fetch('/api/class-chat/' + path, { retry: 0, timeout: 10000, ...options })
const status = err => err.statusCode ?? err.response?.status

function selectRole(value) {
  loginRole.value = value
  error.value = ''
}

function resetRoom() {
  generation++
  role.value = ''
  messages.value = []
  draft.value = ''
  pendingMessage = undefined
  hasOlder.value = false
  showLatest.value = false
  connectionError.value = ''
}

async function scrollToLatest() {
  await nextTick()
  if (history.value) history.value.scrollTop = history.value.scrollHeight
  showLatest.value = false
}

function mergeMessages(incoming) {
  const byId = new Map(messages.value.map(message => [message.id, message]))
  for (const message of incoming) byId.set(message.id, message)
  messages.value = [...byId.values()].sort((a, b) => a.id - b.id)
}

async function openRoom(result) {
  role.value = result.role
  messages.value = result.messages
  hasOlder.value = result.hasOlder
  await scrollToLatest()
}

async function login() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const credentials = loginRole.value === 'student'
      ? { studentId: studentId.value, birthday: birthday.value, idLast5: idLast5.value }
      : { password: teacherCode.value }
    await api('session', { method: 'POST', body: { action: 'login', role: loginRole.value, ...credentials } })
    birthday.value = ''
    idLast5.value = ''
    teacherCode.value = ''
    await openRoom(await api('messages'))
  } catch (err) {
    error.value = status(err) === 429 ? '嘗試次數過多，請稍後再試。'
      : [400, 401].includes(status(err)) ? '無法登入，請再試一次。'
        : '聊天室目前無法登入，請稍後再試。'
  } finally {
    busy.value = false
  }
}

async function logout() {
  busy.value = true
  try {
    await api('session', { method: 'POST', body: { action: 'logout' } })
    resetRoom()
    error.value = ''
  } catch {
    error.value = '登出失敗，請再試一次。'
  } finally {
    busy.value = false
  }
}

function handleRoomError(err, fallback) {
  if (status(err) === 401) {
    resetRoom()
    error.value = '登入已到期，請重新登入。'
  } else {
    connectionError.value = fallback
  }
}

async function refresh() {
  if (!role.value || updating || busy.value || sending.value || loadingOlder.value || document.hidden) return
  const currentGeneration = generation
  updating = true
  try {
    const result = await api('messages')
    if (currentGeneration !== generation) return
    connectionError.value = ''
    const box = history.value
    const nearEnd = box && box.scrollHeight - box.scrollTop - box.clientHeight < 80
    const lastId = messages.value.at(-1)?.id
    const knownIds = new Set(messages.value.map(message => message.id))
    if (!result.messages.some(message => !knownIds.has(message.id))) return
    if (lastId == null || result.messages[0]?.id > lastId) {
      messages.value = result.messages
      hasOlder.value = result.hasOlder
    } else {
      mergeMessages(result.messages)
    }
    if (nearEnd) await scrollToLatest()
    else showLatest.value = true
  } catch (err) {
    if (currentGeneration === generation) handleRoomError(err, '連線中斷，系統會自動重新連線。')
  } finally {
    updating = false
  }
}

async function loadOlder() {
  if (loadingOlder.value || !messages.value.length) return
  loadingOlder.value = true
  const currentGeneration = generation
  try {
    const result = await api('messages', { query: { before: messages.value[0].id } })
    if (currentGeneration !== generation) return
    const box = history.value
    const previousHeight = box?.scrollHeight ?? 0
    const previousTop = box?.scrollTop ?? 0
    mergeMessages(result.messages)
    hasOlder.value = result.hasOlder
    connectionError.value = ''
    await nextTick()
    if (box) box.scrollTop = previousTop + box.scrollHeight - previousHeight
  } catch (err) {
    if (currentGeneration === generation) handleRoomError(err, '載入較早訊息失敗，請重試。')
  } finally {
    loadingOlder.value = false
  }
}

async function send() {
  if (!draft.value.trim() || sending.value || busy.value) return
  sending.value = true
  error.value = ''
  try {
    if (pendingMessage?.content !== draft.value) {
      pendingMessage = { content: draft.value, requestId: crypto.randomUUID() }
    }
    const { message } = await api('messages', { method: 'POST', body: pendingMessage })
    mergeMessages([message])
    draft.value = ''
    pendingMessage = undefined
    await scrollToLatest()
  } catch (err) {
    if (status(err) === 401) handleRoomError(err, '')
    else error.value = '傳送失敗，文字已保留，請重試。'
  } finally {
    sending.value = false
  }
}

onMounted(async () => {
  try {
    await openRoom(await api('messages'))
  } catch (err) {
    if (status(err) !== 401) error.value = '聊天室暫時無法連線。'
  } finally {
    busy.value = false
  }
  if (disposed) return
  timer = setInterval(refresh, 2000)
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('online', refresh)
  try {
    const { data, error: loadError } = await supabase.from('students').select('id, seat_number, hidden_name').order('seat_number')
    if (loadError) throw loadError
    students.value = data
  } catch {
    rosterError.value = '學生名單載入失敗，請重新整理頁面。'
  } finally {
    loadingStudents.value = false
  }
})
onBeforeUnmount(() => {
  disposed = true
  generation++
  clearInterval(timer)
  document.removeEventListener('visibilitychange', refresh)
  window.removeEventListener('online', refresh)
})
</script>

<style scoped>
:global(body.class-chat-page) { margin: 0; }
.class-chat { width: min(100%, 760px); margin: 0 auto; color: #172d32; background: #f6faf9; border: 1px solid #d1e3df; border-radius: 14px; box-sizing: border-box; font-family: system-ui, sans-serif; overflow: hidden; }
.room-open { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; height: 88vh; height: 88dvh; min-height: 280px; }
.room-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; background: #123c3d; color: white; padding: 12px 16px; }
.home-link { color: #c3ebe3; font-size: .875rem; }
h1 { font-size: clamp(1.2rem, 4vw, 1.55rem); margin: 4px 0 0; }
.login { padding: clamp(14px, 4vw, 30px); max-width: 440px; margin: auto; }
.login-roles { display: flex; gap: 8px; margin-bottom: 18px; }
.login-roles button, .quiet-button { min-height: 44px; padding: 6px 12px; border-radius: 8px; border: 1px solid #c4dad5; background: white; color: #234747; font: inherit; cursor: pointer; }
.login-roles button { flex: 1; }
.login-roles button[aria-pressed="true"] { background: #d7eee7; border-color: #378b74; font-weight: 700; }
.login-form { display: grid; gap: 8px; }
.login-form label { font-weight: 650; }
.login-form input, .login-form select, textarea { width: 100%; min-width: 0; box-sizing: border-box; min-height: 44px; color: #162e35; border: 1px solid #a5beba; border-radius: 8px; padding: 9px 10px; background: white; font: inherit; font-size: 16px; }
.login-form input, .login-form select { margin-bottom: 5px; }
.primary-button { border: 0; border-radius: 8px; font: inherit; font-weight: 700; background: #126655; color: white; min-height: 44px; padding: 8px 16px; cursor: pointer; }
button:disabled { opacity: .6; cursor: default; }
button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible, a:focus-visible { outline: 2px solid #159c7c; outline-offset: 2px; }
.chat-history { overflow-y: auto; overscroll-behavior: contain; padding: 12px; background: #eaf3f0; }
.load-older { display: block; margin: 0 auto 12px; }
.empty { text-align: center; color: #526863; }
.messages { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.message { display: flex; min-width: 0; }
.message.mine { justify-content: flex-end; }
.bubble { box-sizing: border-box; max-width: min(88%, 540px); min-width: 0; padding: 8px 11px; border-radius: 4px 12px 12px 12px; background: white; color: #182b2c; }
.mine .bubble { background: #ccebdc; border-radius: 12px 4px 12px 12px; }
.bubble.teacher { border: 1px solid #aaabc7; background: #eeedf8; }
.message-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; font-size: .84rem; }
.message-meta strong { overflow-wrap: anywhere; }
.message-meta time { color: #4d6262; font-size: .75rem; }
.bubble p { margin: 5px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.5; }
.composer { padding: 8px 10px max(8px, env(safe-area-inset-bottom)); border-top: 1px solid #d1e3df; background: #fff; }
.composer form { display: flex; gap: 8px; align-items: end; }
.composer button { flex: none; }
.composer textarea { flex: 1; resize: vertical; max-height: 22dvh; field-sizing: content; }
.latest-button { margin-bottom: 6px; }
.error { margin: 0 0 6px; color: #a22826; }
/* 手機：滿版、避開瀏海與手勢列，並加大文字與對比，方便戶外使用 */
@media (max-width: 600px), (max-height: 500px) {
  .class-chat { width: 100%; min-height: 100vh; min-height: 100dvh; border: 0; border-radius: 0; }
  .room-open { height: 100vh; height: 100dvh; min-height: 0; }
  .room-header { padding: max(6px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) 6px max(12px, env(safe-area-inset-left)); }
  .room-header > div { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .home-link { display: inline-flex; align-items: center; min-height: 44px; font-size: 1rem; white-space: nowrap; }
  h1 { margin: 0; font-size: 1.15rem; }
  .login { padding: 20px 16px; }
  .login-form { gap: 10px; }
  .login-roles button, .login-form input, .login-form select, .login-form .primary-button { min-height: 52px; font-size: 1.1rem; }
  .chat-history { padding: 10px max(10px, env(safe-area-inset-right)) 10px max(10px, env(safe-area-inset-left)); }
  .bubble { max-width: 90%; color: #0b1a1b; }
  .bubble p { font-size: 1.125rem; }
  .message-meta { font-size: .95rem; }
  .message-meta time { color: #324646; font-size: .85rem; }
  .composer { padding: 8px max(10px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left)); }
  .composer textarea, .composer form button { min-height: 48px; font-size: 1.1rem; }
}
</style>
