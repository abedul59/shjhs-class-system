import { taiwanDateISO } from '../../../app/utils/examSchedule.js'
import { mediaClient } from '../../utils/privateMessageMedia.js'
import { periodRange, readBoardVisible, readChecks, readCheckStudents, summarizeChecks } from '../../utils/contactChecks.js'

// 首頁看板：導師開啟後才提供，只含座號、隱藏名與統計數字
export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { period } = getQuery(event)
  if (!['day', 'week', 'month'].includes(period)) throw createError({ statusCode: 400, statusMessage: 'Invalid period' })
  const db = mediaClient(useRuntimeConfig(event))
  if (!await readBoardVisible(db)) throw createError({ statusCode: 403, statusMessage: 'Board is hidden' })
  const range = periodRange(period, taiwanDateISO())
  const [students, checks] = await Promise.all([readCheckStudents(db, 'hidden_name'), readChecks(db, range.from, range.to)])
  const { days, rows } = summarizeChecks(students, checks)
  return { ...range, days, rows: rows.map(({ id, ...row }) => row) }
})
