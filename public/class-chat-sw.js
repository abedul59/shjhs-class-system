// 只處理聊天室推播，不快取任何頁面或訊息
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

self.addEventListener('push', event => {
  const data = event.data?.json() ?? {}
  event.waitUntil((async () => {
    const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const reading = pages.some(page => page.visibilityState === 'visible' && new URL(page.url).pathname === '/class-chat')
    // Apple 要求每次推播都必須顯示通知，否則會取消訂閱
    const apple = /iPhone|iPad|Macintosh/.test(self.navigator.userAgent) && !/Chrome|Firefox|Edg/.test(self.navigator.userAgent)
    if (reading && !apple) return
    await self.registration.showNotification(data.title || '全班即時聊天室', {
      body: data.body || '有新訊息', icon: '/class-chat-icon.png', tag: 'class-chat', renotify: true
    })
  })())
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil((async () => {
    const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const page = pages.find(client => new URL(client.url).pathname === '/class-chat')
    return page ? page.focus() : self.clients.openWindow('/class-chat')
  })())
})
