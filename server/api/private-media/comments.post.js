import { checkMediaRequest, privateResponse, readMediaSession } from '../../utils/privateMediaAuth.js'
import { mediaClient } from '../../utils/privateMessageMedia.js'
import { saveComments } from '../../utils/teacherCommentStore.js'

export default defineEventHandler(async event => {
  privateResponse(event)
  checkMediaRequest(event)
  const config = useRuntimeConfig(event)
  if (readMediaSession(event, config).role !== 'teacher') throw createError({ statusCode: 403, statusMessage: 'Teacher only' })
  return saveComments(mediaClient(config), await readBody(event))
})
