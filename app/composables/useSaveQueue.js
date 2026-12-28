import { onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'

// 畫面先變化，再於背景儲存：同一位學生依序儲存，不同學生同時進行。
// 某筆失敗時，該生後續的儲存一併取消；全部結束後呼叫 onFailure 重新讀取實際資料
export function useSaveQueue(onFailure) {
  const saving = ref(0)
  const queues = new Map()
  let failure = null

  function enqueue(student, task) {
    saving.value++
    const previous = queues.get(student.id) || Promise.resolve(true)
    const job = previous.then(async ok => {
      if (!ok) return false
      try {
        await task()
        return true
      } catch (err) {
        failure = { err, name: student.name }
        return false
      }
    }).finally(() => {
      saving.value--
      if (queues.get(student.id) === job) queues.delete(student.id)
      if (saving.value || !failure) return
      const { err, name } = failure
      failure = null
      onFailure(err, name)
    })
    queues.set(student.id, job)
  }

  const warnUnsaved = event => { if (saving.value) event.preventDefault() }
  onMounted(() => window.addEventListener('beforeunload', warnUnsaved))
  onBeforeUnmount(() => window.removeEventListener('beforeunload', warnUnsaved))
  onBeforeRouteLeave(() => !saving.value || confirm('還有登記正在儲存，確定要離開嗎？'))

  return { saving, enqueue, settled: () => Promise.all(queues.values()) }
}
