// Vercel 送出回應後會凍結程式，必須透過平台的 waitUntil 才能把背景工作做完；
// Nitro 的 event.waitUntil 在 Vercel 上不會轉交給平台
export function runInBackground(event, promise) {
  const platform = globalThis[Symbol.for('@vercel/request-context')]?.get?.()
  if (platform?.waitUntil) platform.waitUntil(promise)
  else event.waitUntil(promise)
}
