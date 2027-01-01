import { readCommentRequest } from '../../../app/utils/teacherComment.js'
import { createLoginLimiter } from '../../utils/loginAttempts.js'
import { checkMediaRequest, privateResponse, readMediaSession } from '../../utils/privateMediaAuth.js'
import { writeTeacherComment } from '../../utils/teacherComment.js'

const usage = createLoginLimiter(80)

// 導師評語產生器；放在此路徑下才能沿用後台的導師登入狀態
export default defineEventHandler(async event => {
  privateResponse(event)
  checkMediaRequest(event)
  if (readMediaSession(event, useRuntimeConfig(event)).role !== 'teacher') throw createError({ statusCode: 403, statusMessage: 'Teacher only' })
  const input = readCommentRequest(await readBody(event))
  if (!input) throw createError({ statusCode: 400, statusMessage: 'Invalid comment request' })
  usage.check(getRequestIP(event, { xForwardedFor: true }) || 'unknown', Date.now())
  return { comment: await writeTeacherComment(input) }
})
