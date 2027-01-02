import { privateResponse, readMediaSession } from '../../utils/privateMediaAuth.js'
import { mediaClient } from '../../utils/privateMessageMedia.js'
import { readComments } from '../../utils/teacherCommentStore.js'

export default defineEventHandler(event => {
  privateResponse(event)
  const config = useRuntimeConfig(event)
  if (readMediaSession(event, config).role !== 'teacher') throw createError({ statusCode: 403, statusMessage: 'Teacher only' })
  return readComments(mediaClient(config), getQuery(event).semester)
})
