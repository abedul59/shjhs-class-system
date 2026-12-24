import { createHmac } from 'node:crypto'
import { createError, deleteCookie, getCookie, setCookie } from 'h3'
import { taiwanDateISO } from '../../app/utils/examSchedule.js'
import { createMediaSession, decodeMediaSession, mediaSecret } from './privateMediaAuth.js'

// 管理頁的登入狀態：每個頁面各自獨立，且只在台灣時間當日有效
export function createStaffSession(name, roles) {
  const cookie = name.replaceAll('-', '_') + '_session'
  const options = { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/api/' + name }
  const secret = (config, role, now) => createHmac('sha256', mediaSecret(config))
    .update(`${name}-session:${role}:${taiwanDateISO(now)}`).digest('hex')
  return {
    write(event, config, role, now = Date.now()) {
      setCookie(event, cookie, createMediaSession({ role: 'teacher' }, secret(config, role, now), now), { ...options, maxAge: 8 * 60 * 60 })
    },
    clear: event => deleteCookie(event, cookie, options),
    require(event, config, now = Date.now()) {
      const token = getCookie(event, cookie)
      const role = token && roles.find(item => decodeMediaSession(token, secret(config, item, now), now))
      if (!role) throw createError({ statusCode: 401, statusMessage: 'Sign-in required' })
      return role
    }
  }
}
