import { teacherDailyCode } from '../server/utils/classChatAuth.js'

const code = teacherDailyCode(process.env.NUXT_CLASS_CHAT_TEACHER_SECRET)
if (!code) {
  console.error('Set NUXT_CLASS_CHAT_TEACHER_SECRET to the same secret configured on the production server.')
  process.exitCode = 1
} else {
  console.log(code)
}
