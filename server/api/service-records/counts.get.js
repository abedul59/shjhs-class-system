import { mediaClient } from '../../utils/privateMessageMedia.js'
import { readServiceTotals } from '../../utils/serviceRecords.js'

// 首頁公開顯示：只提供座號、隱藏名與次數，並排除「不列入點名」的休轉學與假帳號
export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const students = await readServiceTotals(mediaClient(useRuntimeConfig(event)), 'hidden_name')
  return { students: students.filter(student => !student.hidden).map(({ seat, name, total }) => ({ seat, name, total })) }
})
