import { createError } from 'h3'

// 15 分鐘內的次數上限，預設 10 次登入嘗試
export function createLoginLimiter(limit = 10) {
  const attempts = new Map()
  return {
    check(key, now) {
      for (const [id, entry] of attempts) if (entry.until <= now) attempts.delete(id)
      const entry = attempts.get(key) || { count: 0, until: now + 15 * 60 * 1000 }
      if (entry.count >= limit || (attempts.size >= 5000 && !attempts.has(key))) {
        throw createError({ statusCode: 429, statusMessage: 'Try again later' })
      }
      entry.count++
      attempts.set(key, entry)
    },
    clear: key => attempts.delete(key)
  }
}
