<template>
  <div>
    <!-- 📅 課表狀態列 -->
    <div v-if="scheduleDisplay" class="schedule-ticker">
      <div class="current-class">
        <span class="pulse-dot" v-if="scheduleDisplay.current.status === '上課中'"></span>
        <strong>{{ scheduleDisplay.current.label }}：</strong>
        <span class="subject-text" :style="{ fontSize: `${clampFontSize(scheduleButtonConfig?.periodFontSize, 18, 12, 40)}px` }">{{ scheduleDisplay.current.subject }}</span>
        <span class="teacher-text" :style="{ fontSize: `${clampFontSize(scheduleButtonConfig?.teacherFontSize, 15, 12, 40)}px` }" v-if="scheduleDisplay.current.teacher && (!scheduleButtonConfig.teacherOnlyInBrownlist || isIpBrownlisted)">
          ({{ scheduleDisplay.current.teacher }})
        </span>
      </div>
      <div class="next-class" v-if="scheduleDisplay.next">
        <strong>下節課：</strong>
        <span :style="{ fontSize: `${clampFontSize(scheduleButtonConfig?.periodFontSize, 18, 12, 40)}px` }">{{ scheduleDisplay.next.subject }}</span>
      </div>
    </div>

    <!-- 🎓 考試模式按鈕 -->
    <button v-if="isIpBrownlisted && examData.isExamModeEnabled && examData.periods && examData.periods.length > 0" 
            @click="$emit('enterExam')" class="btn-enter-exam">
      🎓 切換至大考看板模式
    </button>

    <!-- 🎯 所有功能按鈕 -->
    <div class="button-group">

      <NuxtLink v-if="indexButtonSettings.parentBind" to="/parent-bind" class="btn topic-family">👨‍👩‍👧 綁定</NuxtLink>
      <NuxtLink v-if="indexButtonSettings.parentMsg" to="/parent-message" class="btn topic-talk">💬 家長私訊</NuxtLink>
      <NuxtLink v-if="indexButtonSettings.studentMsg" to="/student-message" class="btn topic-talk">💬 學生私訊</NuxtLink>
      <NuxtLink v-if="indexButtonSettings.classChat" to="/class-chat" class="btn topic-talk">💬 全班即時聊天室</NuxtLink>
      <button type="button" class="btn topic-system" @click="openSpecialMessage">設定</button>
      
      <NuxtLink v-if="indexButtonSettings.parentLeave" to="/leave-application" class="btn topic-family">📝 家長代學生請假</NuxtLink>
      
      <button v-if="isScheduleButtonVisible && indexButtonSettings.schedule" @click="$emit('openLargeSchedule')" class="btn btn-view topic-schedule">🗓️ 顯示班級大課表</button>

      <NuxtLink v-if="indexButtonSettings.assignments" to="/assignments" class="btn topic-study">📚 作業管理</NuxtLink>
      <NuxtLink v-if="indexButtonSettings.discipline" to="/discipline" class="btn topic-discipline">⚖️ 秩序管理</NuxtLink>
      <NuxtLink v-if="indexButtonSettings.hygiene" to="/hygiene" class="btn topic-hygiene">🧹 衛生管理</NuxtLink>
      <NuxtLink v-if="indexButtonSettings.sports" to="/sports" class="btn topic-sports">🏃 運動管理</NuxtLink>
      <NuxtLink v-if="indexButtonSettings.serviceManage" to="/service" class="btn topic-service">💚 愛班服務管理</NuxtLink>
      <button v-if="indexButtonSettings.serviceCounts" type="button" class="btn btn-view topic-service" @click="showServiceCounts = true">💚 顯示愛班服務次數</button>
      <NuxtLink v-if="indexButtonSettings.contactManage" to="/contact-check" class="btn topic-contact">📒 聯絡簿管理</NuxtLink>
      <button v-if="contactStatsVisible && indexButtonSettings.contactStats" type="button" class="btn btn-view topic-contact" @click="showContactStats = true">📊 顯示聯絡簿統計細節</button>
      <NuxtLink v-if="indexButtonSettings.seats" to="/seats" class="btn topic-seat">🪑 座位管理</NuxtLink>
      <NuxtLink v-if="indexButtonSettings.manageSchedule" to="/schedule" class="btn topic-schedule">⚙️ 課表管理</NuxtLink>

      <!-- 💡 修正：直接使用 NuxtLink 導向 pages/teacher-broadcast.vue -->
      <NuxtLink v-if="indexButtonSettings.broadcast" to="/teacher-broadcast" class="btn topic-broadcast">📢 教師廣播站</NuxtLink>

      <NuxtLink v-if="indexButtonSettings.exams" to="/exams" class="btn topic-study">📝 大考管理</NuxtLink>
      <button v-if="indexButtonSettings.emergency" @click="$emit('openPwd', 'emergency')" class="btn topic-emergency">🚨 緊急通知</button>
      <NuxtLink v-if="indexButtonSettings.admin" to="/admin" class="btn topic-system">⚙️ 後台</NuxtLink>
      
      <button v-if="isIpBrownlisted && seatingChart.isVisible && indexButtonSettings.showSeats"
              @click="$emit('update:showSeatingChartLocal', !showSeatingChartLocal)" class="btn btn-view topic-seat">
        {{ showSeatingChartLocal ? '🙈 隱藏教室座位表' : '👀 顯示教室座位表' }}
      </button>
      <button v-if="isIpBrownlisted && indexButtonSettings.smallSeatMap && attendanceLayoutMode !== 'seating'"
              @click="$emit('update:showSmallSeatMap', !showSmallSeatMap)" class="btn btn-view topic-seat"
              :aria-expanded="showSmallSeatMap" aria-controls="homepage-small-seat-map">
        {{ showSmallSeatMap ? '🙈 隱藏小座位表' : '👀 顯示小座位表' }}
      </button>
      
      <button v-if="isIpBrownlisted && hygieneData.isVisibleOnIndex && indexButtonSettings.showHygiene"
              @click="$emit('update:showHygieneLocal', !showHygieneLocal)" class="btn btn-view topic-hygiene">
        {{ showHygieneLocal ? '🙈 隱藏衛生工作' : '🧹 顯示衛生工作' }}
      </button>
      
      <NuxtLink v-if="isHistoryVisibleOnIndex && indexButtonSettings.contactHistory" to="/history" class="btn btn-view topic-contact">📅 查詢近期聯絡簿</NuxtLink>
      <button v-if="hasSportsDetails" type="button" class="btn btn-view topic-sports" :aria-expanded="showSportsDetails" @click="showSportsDetails = !showSportsDetails">{{ showSportsDetails ? '隱藏運動會細節' : '顯示運動會細節' }}</button>
    </div>
    <ContactStatsBoard v-if="showContactStats" @close="showContactStats = false" />
    <ServiceCountBoard v-if="showServiceCounts" @close="showServiceCounts = false" />
  </div>
</template>

<script setup>
import { clampFontSize } from '../../app/utils/homeDisplaySettings.js'
import { onMounted, ref } from 'vue'
import ContactStatsBoard from './ContactStatsBoard.vue'
import ServiceCountBoard from './ServiceCountBoard.vue'
import { advanceSpecialMessageGate } from '../../app/utils/specialMessageGate.js'
import { isSpecialMessageDateEnabled, normalizeSpecialMessageDates } from '../../app/utils/specialMessageSchedule.js'

const supabase = useSupabaseClient()
const specialGate = ref({ count: 0, lastTap: 0 })
const specialMessageDates = ref([])
const loadSpecialMessageDates = async () => {
  const { data, error } = await supabase.from('system_settings').select('setting_value').eq('setting_key', 'special_message_dates').maybeSingle()
  specialMessageDates.value = error ? [] : normalizeSpecialMessageDates(data?.setting_value)
}
const openSpecialMessage = async () => {
  specialGate.value = advanceSpecialMessageGate(specialGate.value)
  if (specialGate.value.unlocked) {
    await loadSpecialMessageDates()
    if (!isSpecialMessageDateEnabled(specialMessageDates.value)) return
    sessionStorage.setItem('special_message_entry', String(Date.now()))
    await navigateTo('/special-message')
  }
}
onMounted(loadSpecialMessageDates)

const contactStatsVisible = ref(false)
const showContactStats = ref(false)
onMounted(async () => {
  const { data } = await supabase.from('system_settings').select('setting_value').eq('setting_key', 'contact_stats_visible').maybeSingle()
  contactStatsVisible.value = data?.setting_value?.visible === true
})
const showServiceCounts = ref(false)
const showSportsDetails = useState('sports-details-open', () => false)
const props = defineProps({
  hasSportsDetails: Boolean,
  scheduleDisplay: Object,
  scheduleButtonConfig: Object,
  isIpBrownlisted: Boolean,
  examData: Object,
  indexButtonSettings: { type: Object, default: () => ({}) },
  isScheduleButtonVisible: Boolean,
  seatingChart: Object,
  showSeatingChartLocal: Boolean,
  showSmallSeatMap: Boolean,
  attendanceLayoutMode: { type: String, default: 'number' },
  hygieneData: Object,
  showHygieneLocal: Boolean,
  isHistoryVisibleOnIndex: Boolean
})

// 💡 修正：移除多餘的 openBroadcast 事件
defineEmits(['enterExam', 'openLargeSchedule', 'openPwd', 'update:showSeatingChartLocal', 'update:showSmallSeatMap', 'update:showHygieneLocal'])
</script>

<style scoped>
.schedule-ticker { background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 6px; padding: 10px 15px; margin-bottom: 20px; display: flex; justify-content: center; gap: 20px; align-items: center; flex-wrap: wrap; }
.subject-text { font-weight: bold; color: #047857;}
.teacher-text { font-size: 0.95rem; color: #475569; }
.next-class { color: #64748b; font-size: 1rem; border-left: 2px solid #cbd5e1; padding-left: 20px; }
.pulse-dot { width: 10px; height: 10px; background: #3b82f6; border-radius: 50%; display: inline-block; animation: pulse 1.5s infinite; margin-right: 5px;}
@keyframes pulse { 0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.7); } 70% { transform: scale(1); box-shadow: 0 0 0 6px rgba(59, 130, 246, 0); } 100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(59, 130, 246, 0); } }

.button-group { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
/* 同一主題同一顏色：實心為管理或操作，淺底為顯示或查詢 */
.btn { padding: 8px 12px; border-radius: 6px; font-size: 0.95rem; font-weight: bold; color: white !important; background: var(--topic); border: 2px solid var(--topic); cursor: pointer; display: inline-block; text-decoration: none !important; transition: filter 0.2s;}
.btn:hover { filter: brightness(0.9); }
.btn-view { color: var(--topic) !important; background: var(--tint); }

.topic-family { --topic: #a8480b; --tint: #fff3e8; }      /* 家庭：暖橘 */
.topic-talk { --topic: #1d63c4; --tint: #eaf2ff; }        /* 對話：藍 */
.topic-schedule { --topic: #4a45c9; --tint: #eeeeff; }    /* 課表：靛 */
.topic-study { --topic: #7a35bd; --tint: #f5ecff; }       /* 作業與考試：紫 */
.topic-contact { --topic: #b01e62; --tint: #ffecf4; }     /* 聯絡簿：桃紅 */
.topic-discipline { --topic: #1f2f5c; --tint: #eaeefa; }  /* 秩序：深藍 */
.topic-hygiene { --topic: #0b7285; --tint: #e5f8fb; }     /* 衛生：水藍 */
.topic-sports { --topic: #c03d0c; --tint: #fff0ea; }      /* 運動：活力橘紅 */
.topic-service { --topic: #14753f; --tint: #e9f9ef; }     /* 愛班服務：綠 */
.topic-seat { --topic: #77512f; --tint: #f8f0e7; }        /* 座位：木質棕 */
.topic-broadcast { --topic: #8a6100; --tint: #fff7dc; }   /* 廣播：琥珀 */
.topic-emergency { --topic: #c81e1e; --tint: #ffeaea; }   /* 緊急：紅 */
.topic-system { --topic: #56637a; --tint: #eff2f6; }      /* 系統：灰 */

.btn-enter-exam { width: 100%; padding: 12px; background: #991b1b; color: white; border: none; border-radius: 6px; font-size: 1.1rem; font-weight: bold; cursor: pointer; margin-bottom: 15px; box-shadow: 0 4px 6px rgba(153, 27, 27, 0.3); animation: subtle-pulse 2s infinite;}

@media (max-width: 768px) {
  .schedule-ticker { flex-direction: column; gap: 10px; text-align: center; }
  .next-class { border-left: none; padding-left: 0; border-top: 1px dashed #cbd5e1; padding-top: 10px; width: 100%;}
}
</style>
