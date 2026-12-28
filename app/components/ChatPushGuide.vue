<template>
  <section class="guide">
    <h2>🔔 手機通知說明</h2>
    <p v-if="!enabled" class="note">導師目前沒有開放手機通知，以下設定要等開放後才會生效。</p>
    <p>開啟後，不必停在聊天室畫面，也會收到新訊息通知。每支手機都要各自開啟一次。</p>
    <div class="action">
      <button v-if="['on', 'off'].includes(state)" type="button" :disabled="busy" @click="$emit('toggle')">{{ state === 'on' ? '關閉這台裝置的通知' : '🔕 開啟這台裝置的通知' }}</button>
      <p role="status">{{ stateText }}</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </div>
    <details v-for="item in guides" :key="item.key" :open="item.key === device || (item.key === 'blocked' && state === 'blocked')">
      <summary>{{ item.title }}<span v-if="item.key === device" class="mine">你的手機</span></summary>
      <component :is="item.ordered ? 'ol' : 'ul'"><li v-for="line in item.lines" :key="line">{{ line }}</li></component>
    </details>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'

const props = defineProps({ state: String, busy: Boolean, error: String, enabled: Boolean })
defineEmits(['toggle'])
const device = ref('')
const stateText = computed(() => ({
  on: '✓ 這台裝置已開啟通知。',
  off: '這台裝置還沒有開啟通知。',
  install: '這台裝置要先把聊天室「加入主畫面」才能開啟，請看下方 iPhone 的步驟。',
  blocked: '這台裝置已封鎖通知，請看下方「按過不允許」的做法。'
})[props.state] || '目前的瀏覽器不支援通知，請依下方說明改用建議的瀏覽器。')

const guides = [
  { key: 'ios', title: 'iPhone、iPad', ordered: true, lines: [
    '系統要 iOS 16.4 以上。到「設定 → 一般 → 關於本機」可以查看版本。',
    '用 Safari 開啟聊天室，點「分享」，再點「加入主畫面」。',
    '回到主畫面，點「班級聊天室」圖示開啟，並重新登入一次。',
    '點「開啟通知」，出現詢問時選「允許」。',
    '之後都從主畫面的圖示進入。刪除圖示就收不到通知。'
  ] },
  { key: 'android', title: 'Android 手機（各品牌通用）', ordered: true, lines: [
    '用 Chrome 開啟聊天室，不要使用無痕模式。',
    '登入後點「開啟通知」，出現詢問時選「允許」。',
    '確認手機「設定 → 應用程式 → Chrome → 通知」是開啟的。',
    '收不到或很慢才收到時，請關閉省電模式，並看下一項的品牌設定。'
  ] },
  { key: 'brands', title: '三星、小米、OPPO、vivo、華為要多注意', lines: [
    '三星：到電池的「背景使用限制」，不要把 Chrome 放進休眠應用程式。',
    '小米、紅米、POCO：允許 Chrome「自動啟動」，省電策略選「無限制」。',
    'OPPO、realme、vivo：允許 Chrome 自動啟動和背景執行。',
    '華為：沒有 Google 服務的機種，可能收不到通知。',
    '各機型的選單名稱可能略有不同。'
  ] },
  { key: 'blocked', title: '按過「不允許」或收不到通知', lines: [
    'Android：在 Chrome 開啟聊天室，點網址列左邊的圖示 → 權限 → 通知 → 允許。',
    'iPhone：到「設定 → 通知 → 班級聊天室」，開啟「允許通知」。',
    '關閉勿擾或專注模式，並確認手機有網路。'
  ] },
  { key: 'common', title: '所有手機都要注意', lines: [
    '不要從 LINE、Facebook、Instagram 裡直接開啟，請改用 Safari 或 Chrome。',
    '按「登出」會關閉這支手機的通知，直接離開頁面則不會。',
    '自己傳的訊息不會通知自己。',
    'Android 正在看聊天室時不會跳出通知。',
    '通知只顯示是誰傳的，不會顯示訊息內容。'
  ] }
]

onMounted(() => {
  const agent = navigator.userAgent
  if (/iPhone|iPad/.test(agent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) device.value = 'ios'
  else if (/Android/.test(agent)) device.value = 'android'
})
</script>

<style scoped>
.guide { display: grid; gap: 10px; padding: 16px; border: 1px solid #c4dad5; border-radius: 12px; background: white; line-height: 1.55; }
h2 { margin: 0; font-size: 1.15rem; }
p { margin: 0; }
.note { padding: 8px 12px; border-radius: 8px; background: #fff3cd; color: #4d3900; }
.action { display: grid; gap: 6px; padding: 12px; border-radius: 10px; background: #eaf3f0; }
button { min-height: 48px; padding: 8px 16px; border: 0; border-radius: 8px; background: #126655; color: white; font: inherit; font-weight: 700; cursor: pointer; }
button:disabled { opacity: .6; cursor: default; }
button:focus-visible, summary:focus-visible { outline: 2px solid #159c7c; outline-offset: 2px; }
.error { color: #a22826; }
details { border: 1px solid #d5e4e0; border-radius: 10px; }
summary { padding: 11px 12px; font-weight: 650; cursor: pointer; }
.mine { margin-left: 8px; padding: 2px 8px; border-radius: 999px; background: #d7eee7; color: #0d5546; font-size: .82rem; white-space: nowrap; }
ol, ul { margin: 0; padding: 0 14px 12px 34px; }
li + li { margin-top: 5px; }
</style>
