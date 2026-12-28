<template>
  <div class="stats-tables">
    <table v-for="(half, index) in halves" :key="index">
      <thead><tr>
        <th scope="col">學生</th>
        <th v-for="column in contactColumns" :key="column.key" scope="col" :class="column.key"><ContactLabel :field="column" /></th>
      </tr></thead>
      <tbody>
        <tr v-for="row in half" :key="row.seat">
          <th scope="row"><span class="seat">{{ row.seat }}</span>{{ row.name }}</th>
          <td v-for="column in contactColumns" :key="column.key"><span :class="[column.key, { zero: !row[column.key] }]">{{ row[column.key] }}</span></td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import ContactLabel from './ContactLabel.vue'
import { contactColumns } from '../utils/contactCheckLabels.js'

const props = defineProps({ rows: { type: Array, required: true } })
const halves = computed(() => {
  const half = Math.ceil(props.rows.length / 2)
  return [props.rows.slice(0, half), props.rows.slice(half)].filter(rows => rows.length)
})
</script>

<style scoped>
.stats-tables { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: 1fr 1fr; gap: 14px; font-size: clamp(.9rem, 1.9vh, 1.35rem); }
table { width: 100%; height: 100%; table-layout: fixed; border-collapse: collapse; overflow: hidden; border-radius: 12px; background: white; box-shadow: 0 1px 4px rgba(30, 41, 59, .14); }
th, td { padding: 0 4px; border-bottom: 1px solid #edf0f5; text-align: center; line-height: 1.15; font-variant-numeric: tabular-nums; word-break: keep-all; }
tbody tr:nth-child(even) { background: #f8fafc; }
th:first-child { width: 20%; padding-left: 10px; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
thead th { height: 40px; background: #eef1f6; font-size: .82em; line-height: 1.1; }
.seat { display: inline-block; min-width: 1.5em; margin-right: 6px; color: #64748b; font-weight: 500; }
td span { display: inline-block; min-width: 2em; padding: .08em 0; border-radius: 999px; font-weight: 700; }
td .submitted, thead .submitted { color: #08734a; }
td .missing { background: #e8ecf3; color: #334155; }
td .not_written { background: #fde8e6; } .not_written { color: #b42318; }
td .too_short { background: #fdf0d9; } .too_short { color: #93480a; }
td .unsigned { background: #efe8fd; } .unsigned { color: #5f37b8; }
td .late { background: #e5effd; } .late { color: #1d5fbf; }
td .incomplete { background: #fce6f5; } .incomplete { color: #a8177a; }
td .zero { background: none; color: #a3adbb; font-weight: 400; }
@media (max-width: 999px) {
  .stats-tables { display: flex; flex-direction: column; gap: 0; font-size: .8rem; }
  table { flex: 1 1 0; height: auto; border-radius: 0; box-shadow: none; }
  table + table thead { display: none; }
  thead th { height: 26px; font-size: .66rem; }
  th, td { padding: 0 1px; line-height: 1.05; }
  th:first-child { padding-left: 4px; }
  .seat { margin-right: 2px; }
  td span { padding: 0; }
}
</style>
