import { checkMediaRequest, privateResponse, verifyMediaIdentity } from '../../utils/privateMediaAuth.js'
import { mediaClient } from '../../utils/privateMessageMedia.js'
import { createLoginLimiter } from '../../utils/loginAttempts.js'
import {
  addServiceRecord, clearServiceSession, readServiceHistory, readServiceTotals, requireServiceSession, writeServiceSession
} from '../../utils/serviceRecords.js'

const attempts = createLoginLimiter()

export default defineEventHandler(async event => {
  privateResponse(event)
  checkMediaRequest(event)
  const config = useRuntimeConfig(event)
  const body = await readBody(event)
  const action = body?.action
  if (action === 'logout') {
    clearServiceSession(event)
    return { authenticated: false }
  }

  const db = mediaClient(config)
  if (action === 'login') {
    const now = Date.now()
    const key = getRequestIP(event, { xForwardedFor: true }) || 'unknown'
    attempts.check(key, now)
    if (!await verifyMediaIdentity(db, { role: 'teacher', password: body.password }, now)) {
      throw createError({ statusCode: 401, statusMessage: 'Identity verification failed' })
    }
    attempts.clear(key)
    writeServiceSession(event, config, now)
    return { authenticated: true }
  }

  requireServiceSession(event, config)
  if (action === 'list') return { students: await readServiceTotals(db, 'real_name') }
  const { studentId, delta } = body || {}
  if (typeof studentId !== 'string' || !studentId || studentId.length > 80) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid student' })
  }
  if (action === 'history') return { records: await readServiceHistory(db, studentId) }
  if (action === 'add' && (delta === 1 || delta === -1)) return addServiceRecord(db, studentId, delta)
  throw createError({ statusCode: 400, statusMessage: 'Invalid service action' })
})
