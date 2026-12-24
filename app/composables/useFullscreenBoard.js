import { onBeforeUnmount, onMounted } from 'vue'

// 全螢幕看板共用：進入全螢幕、定時更新，離開全螢幕時關閉
export function useFullscreenBoard(board, load, close) {
  let timer
  let wasFullscreen = false
  const onChange = () => {
    if (document.fullscreenElement === board.value) wasFullscreen = true
    else if (wasFullscreen) close()
  }
  onMounted(() => {
    board.value.focus()
    document.addEventListener('fullscreenchange', onChange)
    // iPhone 不支援全螢幕 API，仍會以滿版畫面顯示
    board.value.requestFullscreen?.().catch(() => {})
    load()
    timer = setInterval(load, 15000)
  })
  onBeforeUnmount(() => {
    clearInterval(timer)
    document.removeEventListener('fullscreenchange', onChange)
    if (document.fullscreenElement === board.value) document.exitFullscreen().catch(() => {})
  })
}
