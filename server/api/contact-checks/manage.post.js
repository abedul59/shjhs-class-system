import { taiwanDateISO } from '../../../app/utils/examSchedule.js'
import { checkMediaRequest, privateResponse } from '../../utils/privateMediaAuth.js'
import { mediaClient } from '../../utils/privateMessageMedia.js'
import { createLoginLimiter } from '../../utils/loginAttempts.js'
import { createStaffSession } from '../../utils/staffSession.js'
import {
  periodRange, readChecks, readCheckStudents, setCheck, summarizeChecks, validateCheckDate, verifyContactStaff
} from '../../utils/contactChecks.js'

const attempts = createLoginLimiter()
const session = createStaffSession('contact-checks', ['teacher', 'counseling'])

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
    const role = await verifyContactStaff(db, body.password, now)
    if (!role) throw createError({ statusCode: 401, statusMessage: 'Identity verification failed' })
    attempts.clear(key)
    session.write(event, config, role, now)
    return { authenticated: true }
  }

  const role = session.require(event, config)
  const date = validateCheckDate(body?.date ?? taiwanDateISO())
  if (action === 'day') {
    const [students, checks] = await Promise.all([readCheckStudents(db), readChecks(db, date, date)])
    return { date, students, checks }
  }
  if (action === 'stats' && ['week', 'month'].includes(body.period)) {
    const range = periodRange(body.period, date)
    const [students, checks] = await Promise.all([readCheckStudents(db), readChecks(db, range.from, range.to)])
    return { ...range, ...summarizeChecks(students, checks) }
  }
  if (action === 'set') return { check: await setCheck(db, { ...body, date }, role) }
  throw createError({ statusCode: 400, statusMessage: 'Invalid contact book action' })
})
