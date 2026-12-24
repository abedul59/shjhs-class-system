import { checkMediaRequest, privateResponse, verifyMediaIdentity } from '../../utils/privateMediaAuth.js'
import { mediaClient } from '../../utils/privateMessageMedia.js'
import { createLoginLimiter } from '../../utils/loginAttempts.js'
import { createStaffSession } from '../../utils/staffSession.js'
import { addServiceRecord, readServiceHistory, readServiceTotals } from '../../utils/serviceRecords.js'

const attempts = createLoginLimiter()
const session = createStaffSession('service-records', ['teacher'])

export default defineEventHandler(async event => {
  privateResponse(event)
  checkMediaRequest(event)
  const config = useRuntimeConfig(event)
  const body = await readBody(event)
  const action = body?.action
  if (action === 'logout') {
    session.clear(event)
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
    session.write(event, config, 'teacher', now)
    return { authenticated: true }
  }

  session.require(event, config)
  if (action === 'list') return { students: await readServiceTotals(db, 'real_name') }
  const { studentId, delta, setTo } = body || {}
  if (typeof studentId !== 'string' || !studentId || studentId.length > 80) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid student' })
  }
  if (action === 'history') return { records: await readServiceHistory(db, studentId) }
  if (action === 'add' && (delta === 1 || delta === -1)) return addServiceRecord(db, studentId, { delta })
  if (action === 'set' && Number.isInteger(setTo) && setTo >= 0 && setTo <= 999) return addServiceRecord(db, studentId, { setTo })
  throw createError({ statusCode: 400, statusMessage: 'Invalid service action' })
})
