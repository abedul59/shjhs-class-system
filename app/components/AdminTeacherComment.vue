<template>
  <section class="comment-tool">
    <header>
      <h3>🎓 AI 導師評語產生器</h3>
      <p>整合學生自評與導師觀察，產生正向鼓勵的學期評語。名單上的姓名會自動隱藏，不會傳給 AI；綽號、健康或家庭狀況等隱私請不要輸入。</p>
    </header>

    <form v-if="state === 'login'" class="login" @submit.prevent="signIn">
      <p class="error" role="alert">{{ loginError || '登入已過期，請再輸入一次密碼，才能讀取和儲存評語。' }}</p>
      <input v-model="password" type="password" placeholder="請輸入密碼" aria-label="密碼" autocomplete="off" required />
      <button type="submit" class="primary" :disabled="signingIn">確認</button>
    </form>
    <p v-if="state === 'offline'" class="error" role="alert">目前無法連到資料庫，內容只暫存在這個分頁。<button type="button" class="plain" @click="load()">重新連線</button></p>

    <fieldset>
      <legend>一、選擇學生</legend>
      <select :value="semester" aria-label="學期" :disabled="Boolean(busyId) || state === 'loading' || state === 'login'" @change="pickSemester">
        <option v-for="item in semesters" :key="item" :value="item">{{ semesterLabel(item) }}</option>
      </select>
      <div class="picker">
        <select v-model="studentId" aria-label="學生">
          <option value="" disabled>請選擇學生</option>
          <option v-for="item in students" :key="item.id" :value="item.id">{{ item.seat }}號 {{ item.name }}{{ drafts[item.id]?.comment ? ' ✓' : '' }}</option>
        </select>
        <button type="button" class="plain" :disabled="!nextStudent" @click="studentId = nextStudent.id">下一位</button>
      </div>
      <p class="hint">已完成 {{ finished.length }} / {{ students.length }} 位<span v-if="SAVE_TEXT[state]" role="status">　{{ SAVE_TEXT[state] }}</span></p>
      <p v-if="state === 'failed'" class="error" role="alert">還沒存進資料庫。<button type="button" class="plain" @click="save">重試儲存</button></p>
      <p v-if="loadError" class="error" role="alert">{{ loadError }}</p>
    </fieldset>

    <template v-if="draft && state !== 'login' && state !== 'loading'">
      <fieldset>
        <legend>二、學生給自己的學期評語</legend>
        <p id="self-hint" class="hint">將學生親自寫下的內容貼在這裡，約 100 字。</p>
        <textarea v-model="draft.student" rows="5" :maxlength="COMMENT_TEXT_LIMIT" aria-label="學生自評" aria-describedby="self-hint"></textarea>
        <p class="count">{{ countCharacters(draft.student) }} 字</p>
      </fieldset>

      <fieldset>
        <legend>三、導師對學生的觀察</legend>
        <p id="teacher-hint" class="hint">可以記錄學習態度、生活常規、人際互動、責任感、進步情形等。</p>
        <textarea v-model="draft.teacher" rows="5" :maxlength="COMMENT_TEXT_LIMIT" aria-label="導師觀察" aria-describedby="teacher-hint"></textarea>
        <p class="count">{{ countCharacters(draft.teacher) }} 字</p>
      </fieldset>

      <fieldset>
        <legend>四、評語設定</legend>
        <div class="options" role="radiogroup" aria-label="評語風格">
          <strong>評語風格</strong>
          <label v-for="item in COMMENT_STYLES" :key="item.key"><input v-model="options.style" type="radio" name="comment-style" :value="item.key" />{{ item.label }}（{{ item.hint }}）</label>
        </div>
        <div class="options inline" role="radiogroup" aria-label="評語長度">
          <strong>評語長度</strong>
          <label v-for="item in COMMENT_LENGTHS" :key="item"><input v-model="options.length" type="radio" name="comment-length" :value="item" />{{ item }}字</label>
        </div>
        <div class="options" role="radiogroup" aria-label="評語著重方向">
          <strong>評語著重方向</strong>
          <label v-for="item in COMMENT_FOCUSES" :key="item.key"><input v-model="options.focus" type="radio" name="comment-focus" :value="item.key" />{{ item.label }}{{ item.hint ? `（${item.hint}）` : '' }}</label>
        </div>
      </fieldset>

      <div class="actions">
        <button type="button" class="primary" :disabled="Boolean(busyId) || !hasInput" @click="generate">{{ busyId ? '產生中，最久約 50 秒…' : draft.comment ? '重新產生' : '✨ 產生導師評語' }}</button>
        <button type="button" class="plain" :disabled="!hasInput" @click="copyPrompt">複製提示詞</button>
      </div>
      <p class="hint">「複製提示詞」可以貼到 ChatGPT 等其他 AI 使用，同樣不含姓名。</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <fieldset class="result">
        <legend>五、導師評語</legend>
        <p id="result-hint" class="hint">產生後會出現在這裡，可以直接修改，也可以貼上其他 AI 產生的評語。請確認內容符合實際情形再使用。</p>
        <textarea v-model="draft.comment" rows="8" :maxlength="DRAFT_LIMITS.comment" aria-label="導師評語" aria-describedby="result-hint"></textarea>
        <p class="count">{{ countCharacters(draft.comment) }} 字</p>
        <div class="actions"><button type="button" class="primary" :disabled="!draft.comment.trim()" @click="copy(draft.comment, '已複製這則評語。')">複製評語</button></div>
        <details v-if="draft.prompt">
          <summary>查看這則評語使用的提示詞</summary>
          <pre>{{ draft.prompt }}</pre>
        </details>
      </fieldset>
    </template>

    <fieldset>
      <legend>全班一次產生（免費）</legend>
      <ol>
        <li>先替每位學生填好第二、三項，填好的會自動儲存。</li>
        <li>按「複製全班提示詞」，貼到 ChatGPT 或 Gemini 網頁版。</li>
        <li>把 AI 的回覆整段貼到下面，按「分配給每位學生」。</li>
      </ol>
      <button type="button" class="plain" :disabled="!waiting.length" @click="copyBatch">複製全班提示詞（{{ waiting.length }} 位待產生）</button>
      <textarea v-model="reply" rows="5" aria-label="AI 的全班回覆" placeholder="把 AI 的回覆整段貼在這裡"></textarea>
      <button type="button" class="primary" :disabled="!reply.trim()" @click="applyReply">分配給每位學生</button>
      <p v-if="batchResult" class="hint" role="status">{{ batchResult }}</p>
    </fieldset>

    <div v-if="finished.length" class="finish">
      <button type="button" class="plain" @click="copyAll">複製全部已完成的評語（{{ finished.length }} 位）</button>
      <p class="hint">可以直接貼到 Excel，欄位是座號、姓名、評語。自評、觀察、提示詞和評語都會自動存進資料庫，只有導師看得到。</p>
    </div>
    <p class="notice" :class="{ shown: notice }" role="status">{{ notice }}</p>
  </section>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useCommentDrafts } from '../composables/useCommentDrafts.js'
import { COMMENT_FOCUSES, COMMENT_LENGTHS, COMMENT_STYLES, COMMENT_SYSTEM, COMMENT_TEXT_LIMIT, DRAFT_LIMITS, batchPrompt, blankDraft, commentPrompt, countCharacters, hideNames, readBatchReply, semesterLabel } from '../utils/teacherComment.js'

const OPTIONS = 'teacher_comment_options'
const SAVE_TEXT = { loading: '讀取中…', saving: '儲存中…', saved: '✓ 已儲存' }
const supabase = useSupabaseClient()
const students = ref([])
const studentId = ref('')
const { semester, semesters, drafts, state, load, save, changeSemester } = useCommentDrafts()
const options = ref({ style: 'warm', length: 100, focus: 'balanced' })
const busyId = ref('')
const signingIn = ref(false)
const loginError = ref('')
const password = ref('')
const loadError = ref('')
const error = ref('')
const notice = ref('')
const reply = ref('')
const batchResult = ref('')

const draft = computed(() => drafts.value[studentId.value])
const hasInput = computed(() => Boolean(draft.value?.student.trim() || draft.value?.teacher.trim()))
const finished = computed(() => students.value.filter(item => drafts.value[item.id]?.comment.trim()))
const waiting = computed(() => students.value.filter(({ id }) => {
  const item = drafts.value[id]
  return item && !item.comment.trim() && (item.student.trim() || item.teacher.trim())
}))
const nextStudent = computed(() => students.value[students.value.findIndex(item => item.id === studentId.value) + 1])

watch([studentId, drafts], ([id]) => { if (id && !drafts.value[id]) drafts.value[id] = blankDraft() }, { flush: 'sync' })
watch(studentId, () => { error.value = notice.value = '' })
watch(options, value => {
  try { sessionStorage.setItem(OPTIONS, JSON.stringify(value)) } catch { /* 無法記住設定時仍可使用 */ }
}, { deep: true })

onMounted(async () => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(OPTIONS))
    if (saved) options.value = saved
  } catch { /* 忽略損壞的暫存 */ }
  const { data, error: failure } = await supabase.from('students').select('id, seat_number, real_name, hide_attendance').order('seat_number')
  if (failure) { loadError.value = '無法讀取學生名單，請重新整理。'; return }
  students.value = data.filter(row => !row.hide_attendance).map(row => ({ id: String(row.id), seat: row.seat_number, name: row.real_name || '未命名' }))
})

function request(id = studentId.value) {
  const own = students.value.find(item => item.id === id)?.name
  const names = students.value.map(item => item.name)
  const safe = text => hideNames(text, own, names).trim()
  return { ...options.value, student: safe(drafts.value[id].student), teacher: safe(drafts.value[id].teacher) }
}

const promptFor = id => `${COMMENT_SYSTEM}\n\n${commentPrompt(request(id))}`

const MESSAGES = {
  'not-configured': '網站還沒有設定 AI 金鑰，請先使用「複製提示詞」。',
  'key-rejected': 'AI 金鑰無效或沒有權限，請檢查 Vercel 的 GEMINI_API_KEY。',
  'request-rejected': 'AI 服務沒有接受這次要求，請檢查 Google AI Studio 的專案設定。',
  busy: 'AI 服務忙碌或免費額度暫時用完，請稍後再試。',
  slow: 'Google 回覆太慢，請稍後再試，或改用下方的「全班一次產生」。',
  declined: 'AI 無法處理這段內容，請調整文字後再試。'
}

async function generate() {
  const id = studentId.value
  const target = drafts.value[id]
  const prompt = promptFor(id)
  busyId.value = id
  error.value = notice.value = ''
  try {
    const { comment } = await $fetch('/api/private-media/comment', { method: 'POST', body: request(), retry: 0 })
    Object.assign(target, { comment: comment.slice(0, DRAFT_LIMITS.comment), prompt })
  } catch (err) {
    const code = err.statusCode ?? err.response?.status
    if (code === 401 || code === 403) state.value = 'login'
    else error.value = code === 429 ? '使用次數過多，請 15 分鐘後再試。' : MESSAGES[err.data?.data?.reason] || '評語沒有產生成功，請再試一次。'
  } finally { busyId.value = '' }
}

async function pickSemester(event) {
  error.value = ''
  if (await changeSemester(event.target.value)) return
  event.target.value = semester.value
  if (state.value !== 'login') error.value = '還有內容沒有存好，暫時不能切換學期。'
}

async function signIn() {
  signingIn.value = true
  loginError.value = ''
  try {
    await $fetch('/api/private-media/session', { method: 'POST', retry: 0, body: {
      action: 'login', role: 'teacher', password: password.value, timezoneOffset: new Date().getTimezoneOffset()
    } })
    password.value = ''
    await load()
  } catch (err) {
    loginError.value = (err.statusCode ?? err.response?.status) === 401 ? '密碼不正確，請再試一次。' : '目前無法驗證，請稍後再試。'
  } finally { signingIn.value = false }
}

let noticeTimer
async function copy(text, message) {
  try { await navigator.clipboard.writeText(text); notice.value = message }
  catch { notice.value = '無法自動複製，請允許瀏覽器使用剪貼簿後再試。' }
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => { notice.value = '' }, 4000)
}
function copyPrompt() {
  draft.value.prompt = promptFor(studentId.value)
  return copy(draft.value.prompt, '已複製提示詞。')
}
// 每位學生各存一份自己的提示詞
function copyBatch() {
  for (const { id } of waiting.value) drafts.value[id].prompt = promptFor(id)
  return copy(batchPrompt(waiting.value.map(item => ({ ...request(item.id), seat: item.seat }))), `已複製 ${waiting.value.length} 位學生的提示詞。`)
}
// 已有評語的學生不覆蓋，避免蓋掉導師改好的內容
function applyReply() {
  const filled = []
  const kept = []
  const unknown = []
  for (const { seat, comment } of readBatchReply(reply.value)) {
    const student = students.value.find(item => Number(item.seat) === seat)
    if (!student) { unknown.push(seat); continue }
    const item = drafts.value[student.id] ||= blankDraft()
    if (item.comment.trim()) { kept.push(seat); continue }
    item.comment = comment.slice(0, DRAFT_LIMITS.comment)
    filled.push(seat)
  }
  if (!filled.length && !kept.length && !unknown.length) {
    batchResult.value = '找不到【座號】開頭的評語，請確認貼上的是 AI 的完整回覆。'
    return
  }
  batchResult.value = [`已填入 ${filled.length} 位。`,
    kept.length && `${kept.join('、')} 號已有評語，沒有覆蓋。`,
    unknown.length && `名單中沒有 ${unknown.join('、')} 號。`,
    waiting.value.length && `還有 ${waiting.value.map(item => item.seat).join('、')} 號待產生。`].filter(Boolean).join('')
  if (filled.length) reply.value = ''
}
const copyAll = () => copy(finished.value.map(item => [item.seat, item.name, drafts.value[item.id].comment.replace(/\s+/g, ' ').trim()].join('\t')).join('\n'), `已複製 ${finished.value.length} 位學生的評語。`)
</script>

<style scoped>
.comment-tool { display: grid; gap: 16px; max-width: 760px; margin: 0 auto; color: #1e293b; line-height: 1.6; }
h3, p { margin: 0; }
ol { margin: 0; padding-left: 22px; }
header p, .hint, .count { color: #526075; font-size: .92rem; }
fieldset { display: grid; gap: 10px; min-width: 0; margin: 0; padding: 14px 16px 16px; border: 1px solid #cbd5e1; border-radius: 12px; }
legend { padding: 0 6px; font-weight: 700; font-size: 1.08rem; }
textarea, select, input[type="password"] { width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #94a3b8; border-radius: 8px; background: white; color: inherit; font: inherit; font-size: 1rem; }
textarea { resize: vertical; }
.count { text-align: right; }
.picker, .actions, .login { display: flex; flex-wrap: wrap; gap: 10px; }
.login p { width: 100%; }
.error .plain { margin-left: 10px; }
summary { cursor: pointer; font-weight: 600; }
pre { max-height: 300px; overflow: auto; margin: 8px 0 0; padding: 12px; border-radius: 8px; background: white; white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; font-size: .9rem; }
.picker select, .login input { flex: 1; width: auto; min-width: 0; }
.options { display: grid; gap: 2px; }
.options + .options { padding-top: 12px; border-top: 1px solid #e2e8f0; }
.options label { display: flex; align-items: center; gap: 10px; min-height: 42px; cursor: pointer; }
.options.inline { display: flex; flex-wrap: wrap; column-gap: 24px; }
.options.inline strong { width: 100%; }
input[type="radio"] { flex: none; width: 20px; height: 20px; margin: 0; accent-color: #2563eb; }
button { min-height: 46px; padding: 8px 18px; border-radius: 8px; font: inherit; font-weight: 700; cursor: pointer; }
.primary { border: 1px solid #1d4ed8; background: #1d4ed8; color: white; }
.actions .primary { flex: 1; }
.plain { border: 1px solid #94a3b8; background: white; color: #1e293b; }
button:disabled { opacity: .55; cursor: default; }
button:focus-visible, textarea:focus-visible, select:focus-visible, input:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.result { border: 2px solid #15803d; background: #f0fdf4; }
.finish { display: grid; gap: 8px; padding-top: 16px; border-top: 1px solid #cbd5e1; }
.error { color: #b91c1c; font-weight: 600; }
.notice.shown { position: sticky; bottom: 12px; padding: 10px 14px; border-radius: 8px; background: #166534; color: white; font-weight: 600; text-align: center; }
</style>
