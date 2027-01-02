import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { DRAFT_LIMITS, blankDraft, semesterOf } from '../utils/teacherComment.js'
import { taiwanDateISO } from '../utils/examSchedule.js'

// 尚未存進資料庫的內容先留在分頁；全部存好後即移除
export const UNSAVED_COMMENTS = 'teacher_comment_drafts'
const URL = '/api/private-media/comments'
const copyDraft = draft => Object.fromEntries(Object.keys(DRAFT_LIMITS).map(key => [key, draft?.[key] || '']))
const fingerprint = draft => JSON.stringify(copyDraft(draft))
const BLANK = fingerprint(blankDraft())

// state：loading、login、offline（讀不到資料庫）、saving、failed、saved
export function useCommentDrafts() {
  const current = semesterOf(taiwanDateISO())
  const semester = ref(current)
  const semesters = ref([current])
  const drafts = ref({})
  const state = ref('loading')
  const stored = ref({})
  let loaded = false
  let timer
  let running = null

  const changed = computed(() => Object.keys(drafts.value).filter(id => fingerprint(drafts.value[id]) !== (stored.value[id] ?? BLANK)))
  const readLocal = () => { try { return JSON.parse(sessionStorage.getItem(UNSAVED_COMMENTS)) } catch { return null } }
  function writeLocal() {
    try {
      if (!changed.value.length) sessionStorage.removeItem(UNSAVED_COMMENTS)
      else sessionStorage.setItem(UNSAVED_COMMENTS, JSON.stringify({ semester: semester.value, drafts: Object.fromEntries(changed.value.map(id => [id, drafts.value[id]])) }))
    } catch { /* 無法暫存時仍會存到資料庫 */ }
  }

  async function load(target = semester.value) {
    state.value = 'loading'
    let result
    try { result = await $fetch(URL, { query: { semester: target }, retry: 0 }) }
    catch (err) {
      state.value = [401, 403].includes(err.statusCode ?? err.response?.status) ? 'login' : 'offline'
      return false
    }
    const local = target === semester.value ? Object.fromEntries(changed.value.map(id => [id, drafts.value[id]])) : {}
    semester.value = target
    semesters.value = [...new Set([current, target, ...result.semesters])].sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
    stored.value = Object.fromEntries(Object.entries(result.drafts).map(([id, draft]) => [id, fingerprint(draft)]))
    const merged = Object.fromEntries(Object.entries(result.drafts).map(([id, draft]) => [id, copyDraft(draft)]))
    // 分頁中未儲存的內容優先，空白欄位則保留資料庫的內容
    for (const [id, draft] of Object.entries(local)) {
      merged[id] ||= blankDraft()
      for (const key of Object.keys(DRAFT_LIMITS)) if (draft[key]) merged[id][key] = draft[key]
    }
    drafts.value = merged
    loaded = true
    state.value = 'saved'
    if (changed.value.length) void save()
    return true
  }

  // 依序儲存；儲存期間又有修改時接著再存一次
  function save() {
    clearTimeout(timer)
    return running ||= (async () => {
      while (loaded && changed.value.length) {
        state.value = 'saving'
        const target = semester.value
        const batch = Object.fromEntries(changed.value.slice(0, 100).map(id => [id, copyDraft(drafts.value[id])]))
        try { await $fetch(URL, { method: 'POST', body: { semester: target, drafts: batch }, retry: 0 }) }
        catch (err) {
          state.value = [401, 403].includes(err.statusCode ?? err.response?.status) ? 'login' : 'failed'
          return false
        }
        for (const [id, draft] of Object.entries(batch)) stored.value[id] = fingerprint(draft)
      }
      if (loaded) state.value = 'saved'
      return !changed.value.length
    })().finally(() => { running = null })
  }

  async function changeSemester(target) {
    if (changed.value.length && !await save()) return false
    return load(target)
  }

  watch([drafts, stored], () => {
    writeLocal()
    clearTimeout(timer)
    if (loaded && changed.value.length) timer = setTimeout(save, 1000)
  }, { deep: true })

  const warnUnsaved = event => { if (changed.value.length) event.preventDefault() }
  onMounted(() => {
    window.addEventListener('beforeunload', warnUnsaved)
    const local = readLocal()
    if (local?.drafts) {
      semester.value = local.semester || current
      drafts.value = Object.fromEntries(Object.entries(local.drafts).map(([id, draft]) => [id, copyDraft(draft)]))
    }
    void load()
  })
  onBeforeUnmount(() => {
    window.removeEventListener('beforeunload', warnUnsaved)
    void save().then(writeLocal)
  })

  return { semester, semesters, drafts, state, load, save, changeSemester }
}
