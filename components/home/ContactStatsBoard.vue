<template>
  <Teleport to="body">
    <section ref="board" class="contact-stats-board" role="dialog" aria-modal="true" aria-label="聯絡簿統計細節" tabindex="-1" @keydown.esc="$emit('close')">
      <header>
        <h2>📒 聯絡簿統計細節</h2>
        <nav aria-label="統計期間">
          <button v-for="item in periods" :key="item.key" type="button" :aria-pressed="period === item.key" @click="select(item.key)">{{ item.label }}</button>
        </nav>
        <button type="button" class="close" @click="$emit('close')">關閉</button>
      </header>
      <p v-if="message" class="message" role="status">{{ message }}</p>
      <template v-else>
        <div class="tiles">
          <div v-for="column in contactColumns" :key="column.key" :class="column.key"><ContactLabel :field="column" /><strong>{{ totalOf(column.key) }}</strong></div>
        </div>
        <p class="range">{{ stats.from === stats.to ? stats.from : `${stats.from} ～ ${stats.to}，共檢查 ${stats.days} 天` }}</p>
        <ContactStatsTable :rows="stats.rows" />
      </template>
    </section>
  </Teleport>
</template>

<script setup>
import { ref } from 'vue'
import ContactLabel from '../../app/components/ContactLabel.vue'
import ContactStatsTable from '../../app/components/ContactStatsTable.vue'
import { useFullscreenBoard } from '../../app/composables/useFullscreenBoard.js'
import { contactColumns } from '../../app/utils/contactCheckLabels.js'

const emit = defineEmits(['close'])
const periods = [{ key: 'day', label: '今日' }, { key: 'week', label: '本週' }, { key: 'month', label: '本月' }]
const board = ref(null)
const period = ref('day')
const stats = ref(null)
const message = ref('載入中…')
const totalOf = key => stats.value.rows.reduce((sum, row) => sum + row[key], 0)

async function load() {
  const wanted = period.value
  try {
    const result = await $fetch('/api/contact-checks/board', { query: { period: wanted }, retry: 0, timeout: 10000 })
    if (wanted !== period.value) return
    stats.value = result
    message.value = result.days ? '' : `${periods.find(item => item.key === wanted).label}還沒有登記資料。`
  } catch (err) {
    if (wanted !== period.value) return
    if ((err.statusCode ?? err.response?.status) === 403) message.value = '目前沒有開放顯示。'
    else if (!stats.value) message.value = '目前無法載入，請稍後再試。'
  }
}
function select(key) {
  period.value = key
  stats.value = null
  message.value = '載入中…'
  load()
}
useFullscreenBoard(board, load, () => emit('close'))
</script>

<style scoped>
.contact-stats-board { position: fixed; inset: 0; z-index: 10000; display: flex; flex-direction: column; box-sizing: border-box; padding: max(12px, env(safe-area-inset-top)) 18px max(12px, env(safe-area-inset-bottom)); background: #f3f5f9; color: #1e293b; outline: none; font-family: system-ui, sans-serif; }
header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; }
h2 { margin: 0; font-size: clamp(1.15rem, 2.4vw, 2rem); }
nav { display: flex; gap: 6px; }
button { min-height: 42px; padding: 6px 18px; border: 1px solid #c8d0dc; border-radius: 8px; background: white; color: inherit; font: inherit; font-weight: 700; cursor: pointer; }
button[aria-pressed="true"] { background: #9d174d; border-color: #9d174d; color: white; }
.close { margin-left: auto; }
.message { margin: auto; font-size: 1.4rem; }
.tiles { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 10px; margin-top: 12px; }
.tiles div { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 4px 12px; border-left: 6px solid var(--c); border-radius: 10px; background: white; font-size: clamp(.82rem, 1.1vw, 1.3rem); line-height: 1.15; word-break: keep-all; box-shadow: 0 1px 4px rgba(30, 41, 59, .14); }
.tiles strong { color: var(--c); font-size: 1.8em; line-height: 1.2; }
.submitted { --c: #08734a; } .missing { --c: #475569; } .not_written { --c: #b42318; } .too_short { --c: #b45309; } .unsigned { --c: #6941c6; } .late { --c: #1d5fbf; } .incomplete { --c: #a8177a; }
.range { margin: 8px 0; color: #526077; }
@media (max-width: 999px) {
  .contact-stats-board { padding-left: 8px; padding-right: 8px; }
  h2 { flex: 1; } nav { order: 3; width: 100%; } nav button { flex: 1; }
  button { min-height: 36px; padding: 4px 12px; }
  .tiles { gap: 4px; margin-top: 8px; }
  .tiles div { flex-direction: column; align-items: center; padding: 3px 1px; border-left: 0; border-top: 4px solid var(--c); font-size: .66rem; text-align: center; }
  .tiles strong { font-size: 1.05rem; line-height: 1.1; }
  .range { margin: 2px 0; font-size: .85rem; }
}
</style>
