<template>
  <Teleport to="body">
    <section ref="board" class="service-board" role="dialog" aria-modal="true" aria-label="愛班服務次數" tabindex="-1" @keydown.esc="$emit('close')">
      <header>
        <h2>💚 愛班服務次數</h2>
        <button type="button" @click="$emit('close')">關閉</button>
      </header>
      <p v-if="message" class="message" role="status">{{ message }}</p>
      <ul v-else>
        <li v-for="student in students" :key="student.seat" :class="{ none: !student.total }">
          <span class="who">{{ student.seat }} {{ student.name }}</span>
          <strong>{{ student.total }}</strong>
        </li>
      </ul>
    </section>
  </Teleport>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

const emit = defineEmits(['close'])
const board = ref(null)
const students = ref([])
const message = ref('載入中…')
let timer
let wasFullscreen = false

async function load() {
  try {
    students.value = (await $fetch('/api/service-records/counts', { retry: 0, timeout: 10000 })).students
    message.value = students.value.length ? '' : '目前沒有學生資料。'
  } catch {
    if (!students.value.length) message.value = '目前無法載入，請稍後再試。'
  }
}
function onFullscreenChange() {
  if (document.fullscreenElement === board.value) wasFullscreen = true
  else if (wasFullscreen) emit('close') // 按 Esc 離開全螢幕時一併關閉
}

onMounted(() => {
  board.value.focus()
  document.addEventListener('fullscreenchange', onFullscreenChange)
  // iPhone 不支援全螢幕 API，仍會以滿版畫面顯示
  board.value.requestFullscreen?.().catch(() => {})
  load()
  timer = setInterval(load, 15000)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  document.removeEventListener('fullscreenchange', onFullscreenChange)
  if (document.fullscreenElement === board.value) document.exitFullscreen().catch(() => {})
})
</script>

<style scoped>
.service-board { position: fixed; inset: 0; z-index: 10000; display: flex; flex-direction: column; box-sizing: border-box; padding: max(12px, env(safe-area-inset-top)) 16px max(12px, env(safe-area-inset-bottom)); background: #f0faf4; color: #12382a; overflow-y: auto; outline: none; font-family: system-ui, sans-serif; }
header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
h2 { margin: 0; font-size: clamp(1.3rem, 3vw, 2.2rem); }
button { min-height: 44px; padding: 6px 18px; border: 1px solid #9ec9b2; border-radius: 8px; background: white; color: #12382a; font: inherit; font-weight: 700; cursor: pointer; }
.message { margin: auto; font-size: 1.4rem; }
ul { flex: 1; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); grid-auto-rows: minmax(76px, 1fr); gap: 10px; margin: 0; padding: 0; list-style: none; }
li { display: flex; flex-direction: column; align-items: center; justify-content: center; min-width: 0; padding: 4px; border: 2px solid #57b384; border-radius: 12px; background: white; }
.who { max-width: 100%; font-size: clamp(1rem, 1.7vw, 2rem); font-weight: 600; text-align: center; overflow-wrap: anywhere; }
strong { font-size: clamp(1.7rem, 3.6vw, 4.2rem); line-height: 1.1; color: #08734a; }
.none { border-color: #cfdcd5; }
.none strong { color: #62756b; }
@media (max-width: 800px) { ul { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
</style>
