<template>
  <main class="class-chat" :class="{ 'room-open': inRoom }">
    <header class="room-header">
      <div>
        <NuxtLink to="/" class="home-link">← 首頁</NuxtLink>
        <h1>全班即時聊天室</h1>
      </div>
      <div v-if="role" class="header-actions">
        <button v-if="inRoom" class="quiet-button" type="button" @click="openSettings">{{ role === 'teacher' ? '設定' : '說明' }}</button>
        <button v-if="inRoom && pushState !== 'unsupported'" class="quiet-button" type="button"
          :aria-pressed="pushState === 'on'" :disabled="pushBusy" aria-label="手機通知" @click="togglePush">{{ pushState === 'on' ? '🔔' : '🔕' }}<span class="push-label"> {{ pushState === 'on' ? '通知已開' : '開啟通知' }}</span></button>
        <button class="quiet-button" type="button" :disabled="sending || busy" @click="logout">登出</button>
      </div>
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

    <section v-else-if="!inRoom" class="settings">
      <button class="primary-button enter-button" type="button" @click="enterRoom">進入聊天室</button>
      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <form v-if="role === 'teacher'" class="card" @submit.prevent="saveSettings">
        <h2>聊天室功能</h2>
        <label class="switch"><input v-model="form.student_access" type="checkbox" /> 開放學生進入聊天室</label>
        <label class="switch"><input v-model="form.student_posting" type="checkbox" :disabled="!form.student_access" /> 開放學生留言</label>
        <label class="switch"><input v-model="form.push_enabled" type="checkbox" /> 有新訊息時發送手機通知</label>
        <p class="hint">每個人要在自己的手機上開啟一次，做法請看下方的「手機通知說明」，學生登入後也看得到。</p>
        <label class="switch"><input v-model="form.email_enabled" type="checkbox" /> 學生有新留言時寄信給導師</label>
        <p class="hint">寄到後台「家長和學生私訊管理」設定的接收通知信箱；約 1 分鐘內的留言合併成一封。</p>
        <label for="chat-announcement">置頂公告</label>
        <textarea id="chat-announcement" v-model="form.announcement" rows="2" maxlength="200" placeholder="例如：11:30 在大門口集合"></textarea>
        <button class="primary-button" type="submit" :disabled="saving">{{ saving ? '儲存中…' : '儲存設定' }}</button>
        <p v-if="settingsNotice" role="status">{{ settingsNotice }}</p>
      </form>

      <ChatPushGuide :state="pushState" :busy="pushBusy" :error="pushError" :enabled="settings.push_enabled" @toggle="togglePush" />

      <div v-if="role === 'teacher'" class="card">
        <h2>匯出全部訊息</h2>
        <div class="button-row">
          <button class="quiet-button" type="button" :disabled="exporting" @click="exportAll('csv')">Excel 可開啟（CSV）</button>
          <button class="quiet-button" type="button" :disabled="exporting" @click="exportAll('json')">完整備份（JSON）</button>
        </div>
        <p v-if="exportNotice" role="status">{{ exportNotice }}</p>
      </div>
    </section>

    <template v-else>
      <div class="room-notices">
        <p v-if="settings.announcement" class="announcement">📌 {{ settings.announcement }}</p>
        <p v-if="showPushHelp && pushState === 'install'" class="announcement">iPhone 請先點 Safari 的「分享」→「加入主畫面」，再從主畫面開啟聊天室並登入，即可開啟通知。</p>
        <p v-if="showPushHelp && pushState === 'blocked'" class="announcement">此裝置已封鎖通知，請到瀏覽器的網站設定中允許。</p>
        <p v-if="pushError" class="error" role="alert">{{ pushError }}</p>
      </div>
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
                <time :datetime="message.created_at">{{ formatTime(message.created_at) }}{{ message.edited_at ? '（已編輯）' : '' }}</time>
              </div>
              <form v-if="editing?.id === message.id" class="edit-form" @submit.prevent="saveEdit">
                <textarea v-model="editing.content" rows="3" maxlength="1000" aria-label="編輯訊息" :disabled="managing"></textarea>
                <div class="button-row">
                  <button class="primary-button" type="submit" :disabled="managing || !editing.content.trim()">儲存</button>
                  <button class="quiet-button" type="button" :disabled="managing" @click="editing = null">取消</button>
                </div>
              </form>
              <template v-else>
                <p>{{ message.content }}</p>
                <div class="message-actions">
                  <button type="button" class="like" :class="{ liked: message.liked }" :disabled="message.liked" :aria-label="message.liked ? `已按愛心，共 ${message.likes} 個` : `按愛心，目前 ${message.likes} 個`" @click="like(message)">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5S3 15.2 3 8.9A4.9 4.9 0 0 1 12 6.2a4.9 4.9 0 0 1 9 2.7c0 6.3-9 11.6-9 11.6z" /></svg><span v-if="message.likes">{{ message.likes }}</span>
                  </button>
                  <template v-if="role === 'teacher'">
                  <button type="button" :disabled="managing" @click="editing = { id: message.id, content: message.content }">編輯</button>
                  <button type="button" class="danger" :disabled="managing" @click="removeMessage(message)">刪除</button>
                  </template>
                </div>
              </template>
            </div>
          </li>
        </ol>
      </section>
      <div class="composer">
        <button v-if="showLatest" class="quiet-button latest-button" type="button" @click="scrollToLatest">查看最新訊息 ↓</button>
        <p v-if="error || connectionError" class="error" role="status">{{ error || connectionError }}</p>
        <p v-if="!canPost" class="paused">導師目前暫停學生留言。</p>
        <form v-else @submit.prevent="send">
          <textarea v-model="draft" rows="1" maxlength="1000" aria-label="聊天訊息" placeholder="輸入訊息" :readonly="sending"></textarea>
          <button type="submit" class="primary-button" :disabled="sending || busy || !draft.trim()">{{ sending ? '傳送中…' : '傳送' }}</button>
        </form>
      </div>
    </template>
  </main>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { exportClassChat } from '../utils/classChatExport.js'

useHead({
  title: '全班即時聊天室',
  bodyAttrs: { class: 'class-chat-page' },
  link: [
    { rel: 'manifest', href: '/class-chat.webmanifest' },
    { rel: 'apple-touch-icon', href: '/class-chat-icon.png' }
  ],
  meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content' }]
})
const supabase = useSupabaseClient()
const loginOptions = [{ value: 'student', label: '學生登入' }, { value: 'teacher', label: '導師登入' }]
const loginRole = ref('student')
const role = ref('')
const settings = ref({ student_access: true, student_posting: true, push_enabled: true, email_enabled: true, announcement: '', revision: 0 })
const form = ref({ ...settings.value })
const showSettings = ref(false)
const inRoom = computed(() => Boolean(role.value) && !showSettings.value)
const canPost = computed(() => role.value === 'teacher' || settings.value.student_posting)
const editing = ref(null)
const managing = ref(false)
const saving = ref(false)
const exporting = ref(false)
const settingsNotice = ref('')
const exportNotice = ref('')
const showPushHelp = ref(false)
const { pushState, pushBusy, pushError, initPush, enablePush, disablePush } = useClassChatPush()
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
let liking = 0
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
  editing.value = null
  showSettings.value = false
  showPushHelp.value = false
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

async function openRoom(result, signedIn = false) {
  role.value = result.role
  messages.value = result.messages
  hasOlder.value = result.hasOlder
  settings.value = result.settings
  // 學生登入後先看通知說明；重新整理時直接回到聊天室
  if (result.role === 'teacher' || signedIn) openSettings()
  initPush()
  await scrollToLatest()
}

function openSettings() {
  form.value = { ...settings.value }
  settingsNotice.value = ''
  exportNotice.value = ''
  editing.value = null
  showSettings.value = true
}

async function enterRoom() {
  error.value = ''
  showSettings.value = false
  await scrollToLatest()
}

const manage = body => api('manage', { method: 'POST', body })

async function saveSettings() {
  saving.value = true
  settingsNotice.value = ''
  try {
    const result = await manage({ action: 'settings', settings: form.value })
    settings.value = result.settings
    settingsNotice.value = result.emailReady ? '設定已儲存。' : '設定已儲存，但後台還沒有設定接收通知信箱，因此不會寄信。'
  } catch (err) {
    if (status(err) === 401) handleRoomError(err, '')
    else settingsNotice.value = '儲存失敗，請再試一次。'
  } finally {
    saving.value = false
  }
}

async function exportAll(format) {
  exporting.value = true
  exportNotice.value = '匯出中…'
  try {
    exportNotice.value = `已匯出 ${await exportClassChat(format)} 則訊息。`
  } catch (err) {
    if (status(err) === 401) handleRoomError(err, '')
    else exportNotice.value = '匯出未完成，請稍後重試。'
  } finally {
    exporting.value = false
  }
}

async function runManage(action) {
  managing.value = true
  error.value = ''
  generation++ // 捨棄進行中的更新，避免舊資料蓋回畫面
  try {
    await action()
  } catch (err) {
    if (status(err) === 401) handleRoomError(err, '')
    else error.value = status(err) === 404 ? '這則訊息已被刪除。' : '操作失敗，請再試一次。'
  } finally {
    managing.value = false
  }
}

const saveEdit = () => runManage(async () => {
  const { message } = await manage({ action: 'edit', ...editing.value })
  mergeMessages([message])
  editing.value = null
})

function removeMessage(message) {
  if (!confirm(`確定刪除 ${message.sender_name} 的這則訊息？刪除後無法復原。`)) return
  return runManage(async () => {
    await manage({ action: 'delete', id: message.id })
    messages.value = messages.value.filter(item => item.id !== message.id)
  })
}

// 按下立即顯示，不能取消；失敗時還原
async function like(message) {
  if (message.liked) return
  generation++ // 捨棄進行中的更新，避免舊資料蓋回畫面
  liking++
  mergeMessages([{ ...message, liked: true, likes: message.likes + 1 }])
  try {
    mergeMessages([(await api('like', { method: 'POST', body: { id: message.id } })).message])
  } catch (err) {
    if (status(err) === 404) messages.value = messages.value.filter(item => item.id !== message.id)
    else if (role.value) mergeMessages([message])
    if ([401, 403].includes(status(err))) handleRoomError(err, '')
    else error.value = status(err) === 404 ? '這則訊息已被刪除。' : '愛心未送出，請再試一次。'
  } finally {
    liking--
  }
}

function togglePush() {
  if (['install', 'blocked'].includes(pushState.value)) showPushHelp.value = !showPushHelp.value
  else if (pushState.value === 'on') disablePush()
  else enablePush()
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
    await openRoom(await api('messages'), true)
  } catch (err) {
    error.value = status(err) === 429 ? '嘗試次數過多，請稍後再試。'
      : status(err) === 403 ? '聊天室目前未開放。'
      : [400, 401].includes(status(err)) ? '無法登入，請再試一次。'
        : '聊天室目前無法登入，請稍後再試。'
  } finally {
    busy.value = false
  }
}

async function logout() {
  busy.value = true
  try {
    await disablePush()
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
  } else if (status(err) === 403) {
    resetRoom()
    error.value = '聊天室目前未開放。'
  } else {
    connectionError.value = fallback
  }
}

async function refresh() {
  if (!role.value || updating || busy.value || sending.value || managing.value || liking || loadingOlder.value || document.hidden) return
  const currentGeneration = generation
  updating = true
  try {
    const result = await api('messages')
    if (currentGeneration !== generation) return
    connectionError.value = ''
    const box = history.value
    const nearEnd = box && box.scrollHeight - box.scrollTop - box.clientHeight < 80
    const changed = result.settings.revision !== settings.value.revision
    const lastId = messages.value.at(-1)?.id ?? 0
    const oldestId = messages.value[0]?.id ?? 0
    const hasNew = (result.messages.at(-1)?.id ?? 0) > lastId
    if (changed && messages.value.length) {
      // 有訊息被編輯或刪除：重新載入目前已顯示的範圍
      let page = result
      let reloaded = result.messages
      while (page.hasOlder && page.messages[0].id > oldestId) {
        page = await api('messages', { query: { before: page.messages[0].id } })
        if (currentGeneration !== generation) return
        reloaded = [...page.messages, ...reloaded]
      }
      messages.value = reloaded
      hasOlder.value = page.hasOlder
    } else if (!messages.value.length || result.messages[0]?.id > lastId) {
      messages.value = result.messages
      hasOlder.value = result.hasOlder
    } else if (result.messages.length) {
      // 一併更新近期訊息的愛心數
      mergeMessages(result.messages)
    }
    settings.value = result.settings
    if (!hasNew) return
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
    else if (status(err) === 403) error.value = '目前無法留言，文字已保留。'
    else error.value = '傳送失敗，文字已保留，請重試。'
  } finally {
    sending.value = false
  }
}

onMounted(async () => {
  try {
    await openRoom(await api('messages'))
  } catch (err) {
    if (status(err) !== 401) error.value = status(err) === 403 ? '聊天室目前未開放。' : '聊天室暫時無法連線。'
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
:global(body.class-chat-page) { margin: 0; background: #dfeae7; }
.class-chat { width: min(100%, 1100px); min-height: 100vh; min-height: 100dvh; margin: 0 auto; color: #172d32; background: #f6faf9; box-sizing: border-box; font-family: system-ui, sans-serif; overflow: hidden; }
.room-open { display: grid; grid-template-rows: auto auto minmax(0, 1fr) auto; height: 100vh; height: 100dvh; min-height: 0; }
.room-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; background: #123c3d; color: white; padding: 12px 16px; }
.home-link { color: #c3ebe3; font-size: .875rem; }
h1 { font-size: clamp(1.2rem, 4vw, 1.55rem); margin: 4px 0 0; }
h2 { margin: 0; font-size: 1.15rem; }
.header-actions, .button-row { display: flex; flex-wrap: wrap; gap: 8px; }
.settings { display: grid; gap: 16px; max-width: 640px; margin: 0 auto; padding: clamp(14px, 3vw, 28px); }
.card { display: grid; gap: 12px; padding: 16px; background: white; border: 1px solid #c4dad5; border-radius: 12px; }
.card p { margin: 0; }
.enter-button { min-height: 56px; font-size: 1.2rem; }
.switch { display: flex; align-items: center; gap: 10px; min-height: 44px; font-size: 1.05rem; }
.switch input { width: 24px; height: 24px; flex: none; accent-color: #126655; }
.announcement { margin: 0; padding: 8px 14px; background: #fff3cd; color: #4d3900; font-weight: 650; overflow-wrap: anywhere; white-space: pre-wrap; border-bottom: 1px solid #ecd58a; }
.room-notices { max-height: 30dvh; overflow-y: auto; }
.room-notices .error { padding: 8px 14px; margin: 0; }
.message-actions { display: flex; gap: 6px; justify-content: flex-end; margin-top: 4px; }
.hint { margin: 0; color: #4d6262; font-size: .92rem; line-height: 1.45; }
.message-actions button.like { display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-width: 40px; margin-right: auto; padding: 0 6px; border: 0; background: none; color: #234747; font-weight: 700; }
.like svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; }
.message-actions button.liked { opacity: 1; color: #c4193c; }
.liked svg { fill: currentColor; animation: like-pop .3s ease-out; }
@keyframes like-pop { 50% { transform: scale(1.35); } }
@media (prefers-reduced-motion: reduce) { .liked svg { animation: none; } }
.message-actions button { min-height: 36px; min-width: 52px; border: 1px solid #b9ccc8; border-radius: 8px; background: #ffffffb3; color: #234747; font: inherit; font-size: .9rem; cursor: pointer; }
.message-actions .danger { color: #a22826; border-color: #dfb3b2; }
.edit-form { display: grid; gap: 8px; margin-top: 6px; width: min(70vw, 460px); }
.paused { margin: 0; padding: 10px; text-align: center; color: #4d6262; }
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
.bubble { box-sizing: border-box; max-width: min(88%, 680px); min-width: 0; padding: 8px 11px; border-radius: 4px 12px 12px 12px; background: white; color: #182b2c; }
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
@media (min-width: 900px) {
  .chat-history { padding: 20px 28px; }
  .bubble p { font-size: 1.1rem; }
  .composer { padding: 14px 28px; }
}
/* 手機：滿版、避開瀏海與手勢列，並加大文字與對比，方便戶外使用 */
@media (max-width: 600px), (max-height: 500px) {
  .room-header { padding: max(6px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) 6px max(12px, env(safe-area-inset-left)); }
  .room-header { gap: 8px; }
  .room-header > div { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .room-header > .header-actions { gap: 5px; flex: none; }
  .push-label { display: none; }
  .header-actions { flex-wrap: nowrap; gap: 5px; }
  .header-actions .quiet-button { min-width: 44px; padding: 4px 6px; font-size: .9rem; white-space: nowrap; }
  .home-link { display: inline-flex; align-items: center; min-height: 44px; font-size: 1rem; white-space: nowrap; }
  h1 { margin: 0; font-size: clamp(.95rem, 4.3vw, 1.15rem); }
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
@media (max-width: 350px) {
  .room-open h1 { display: none; }
}
</style>
