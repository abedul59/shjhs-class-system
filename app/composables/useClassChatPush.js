import { ref } from 'vue'

const post = body => $fetch('/api/class-chat/push', { method: 'POST', body, retry: 0, timeout: 10000 })
const toBase64Url = buffer => btoa(String.fromCharCode(...new Uint8Array(buffer)))
  .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')

export function useClassChatPush() {
  // unsupported | install（iPhone 需先加入主畫面）| off | on | blocked
  const pushState = ref('unsupported')
  const pushBusy = ref(false)
  const pushError = ref('')
  let publicKey
  let registration

  async function save(subscription) {
    await post({ action: 'subscribe', subscription: subscription.toJSON() })
    pushState.value = 'on'
  }

  // 登入後呼叫：沿用此裝置既有的訂閱，並更新為目前登入的身分
  async function initPush() {
    pushError.value = ''
    const iOS = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) {
      pushState.value = iOS && !matchMedia('(display-mode: standalone)').matches ? 'install' : 'unsupported'
      return
    }
    pushState.value = Notification.permission === 'denied' ? 'blocked' : 'off'
    try {
      publicKey = (await post({ action: 'key' })).publicKey
      registration = await navigator.serviceWorker.register('/class-chat-sw.js', { scope: '/class-chat' })
      const existing = await registration.pushManager.getSubscription()
      if (!existing || Notification.permission !== 'granted') return
      if (toBase64Url(existing.options.applicationServerKey) !== publicKey) await existing.unsubscribe()
      else await save(existing)
    } catch { /* 使用者仍可手動開啟 */ }
  }

  async function enablePush() {
    pushBusy.value = true
    pushError.value = ''
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        pushState.value = permission === 'denied' ? 'blocked' : 'off'
        return
      }
      if (!registration || !publicKey) await initPush()
      const deadline = Date.now() + 10000
      while (!registration.active && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 100))
      await save(await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey }))
    } catch {
      pushError.value = '通知開啟失敗，請稍後再試。'
    } finally {
      pushBusy.value = false
    }
  }

  async function disablePush() {
    pushBusy.value = true
    pushError.value = ''
    try {
      const subscription = await registration?.pushManager.getSubscription()
      if (subscription) {
        // 先停用此裝置的訂閱；即使伺服器刪除失敗，也不會再收到通知
        await subscription.unsubscribe()
        await post({ action: 'unsubscribe', endpoint: subscription.endpoint }).catch(() => {})
      }
      if (pushState.value === 'on') pushState.value = 'off'
    } catch {
      pushError.value = '通知關閉失敗，請稍後再試。'
    } finally {
      pushBusy.value = false
    }
  }

  return { pushState, pushBusy, pushError, initPush, enablePush, disablePush }
}
