<template>
  <div class="blackboard top-board" :class="{ 'mobile-preview': mobilePreview }">
    <h2 class="board-title notice-title">📢 家長須知事項</h2>
    <div class="dashed-divider"></div>

    <div class="board-content-wrapper" :class="{ 'is-collapsed': !isNoticeExpanded }">
      <div class="board-content">
        <div v-if="parentNotices.length === 0" class="empty-text-italic">目前無特別須知事項</div>
        <ul v-else class="item-list">
          <li v-for="(notice, index) in parentNotices" :key="'n-'+index" class="rich-notice-item">
            <span class="bullet">📌</span>
            <div class="rich-notice-wrapper">
              <div class="rich-notice-content" v-html="privacyFilter(notice.content)"></div>
              <div v-if="notice.links && notice.links.length > 0" class="notice-links-box">
                <a v-for="(link, i) in notice.links" :key="'nlink-'+i" :href="link.url" target="_blank" class="notice-link-btn">
                  🔗 {{ privacyFilter(link.title) || '參考連結' }}
                </a>
              </div>
            </div>
          </li>
        </ul>
      </div>
      <div v-if="!isNoticeExpanded" class="fade-mask"></div>
    </div>

    <div class="expand-action" v-if="parentNotices.length > 0">
      <button @click="isNoticeExpanded = !isNoticeExpanded" class="btn-expand">
        {{ isNoticeExpanded ? '▲ 收起內容' : '▼ 展開完整須知' }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'

defineProps({
  parentNotices: { type: Array, default: () => [] },
  privacyFilter: { type: Function, required: true },
  mobilePreview: Boolean
})

const isNoticeExpanded = ref(false)
</script>

<style scoped>
.blackboard { background-color: #315243; border: 8px solid #754d29; border-radius: 8px; padding: 15px 10px; box-shadow: 0 6px 12px rgba(0,0,0,0.15), inset 0 0 10px rgba(0,0,0,0.3); }
.board-title { margin: 0; font-size: 1.4rem; font-weight: bold; }
.notice-title { color: #fca5a5; }
.dashed-divider { border-bottom: 2px dashed #94a3b8; margin: 15px 0; opacity: 0.6; }
.board-content-wrapper { position: relative; transition: max-height 0.3s ease; }
.board-content { color: white; min-height: 40px; }
.fade-mask { display: none; position: absolute; bottom: 0; left: 0; width: 100%; height: 60px; background: linear-gradient(to bottom, rgba(49, 82, 67, 0), rgba(49, 82, 67, 1)); pointer-events: none; }
.expand-action { display: none; text-align: center; margin-top: 5px; }
.btn-expand { background: transparent; border: 1px dashed #fca5a5; color: #fca5a5; padding: 6px 20px; border-radius: 20px; cursor: pointer; font-size: 0.95rem; transition: 0.2s; font-weight: bold;}
.btn-expand:hover { background: rgba(252, 165, 165, 0.15); }
.empty-text-italic { color: #94a3b8; font-style: italic; font-size: 1.1rem; }
.item-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 12px; }
.rich-notice-item { display: flex; align-items: flex-start; gap: 8px; width: 100%; font-size: 1.15rem; letter-spacing: 0.5px; margin-bottom: 10px;}

.rich-notice-wrapper { flex: 1; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.rich-notice-content { word-wrap: break-word; overflow-wrap: break-word; line-height: 1.5; }
.rich-notice-content :deep(p) { margin: 0 0 5px 0; }
.rich-notice-content :deep(a) { color: #fbbf24; text-decoration: underline; word-break: break-all; }
.rich-notice-content :deep(ol), .rich-notice-content :deep(ul) { margin: 5px 0; padding-left: 20px; }

.notice-links-box { display: flex; flex-direction: column; flex-wrap: wrap; gap: 10px; margin-top: 5px; width: 100%;}
.notice-link-btn { display: inline-flex; align-items: flex-start; background: #e0f2fe; color: #0369a1; padding: 8px 15px; border-radius: 6px; text-decoration: none; font-weight: bold; font-size: 0.95rem; transition: 0.2s; border: 1px solid #bae6fd; word-break: break-word; white-space: normal; line-height: 1.4; max-width: 100%;}
.notice-link-btn:hover { background: #bae6fd; color: #0284c7; box-shadow: 0 2px 4px rgba(0,0,0,0.1);}
@media (max-width: 768px) {
  .notice-link-btn { width: 100%; box-sizing: border-box; }
}
.mobile-preview .notice-link-btn { width: 100%; box-sizing: border-box; }

@media (min-width: 769px) {
  .blackboard:not(.mobile-preview) { padding: 20px 25px; border-width: 10px; }
  .blackboard:not(.mobile-preview) .is-collapsed { max-height: 140px; overflow: hidden; }
  .blackboard:not(.mobile-preview) .fade-mask,
  .blackboard:not(.mobile-preview) .expand-action { display: block; }
  .blackboard:not(.mobile-preview) .notice-links-box { flex-direction: row; }
}
</style>
