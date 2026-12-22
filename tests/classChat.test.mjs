import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matchesClassChatTeacherCode, teacherDailyCode } from '../server/utils/classChatAuth.js'
import { publicChatMessage, readChatCursor, requireChatTeacher, validateChatContent } from '../server/utils/classChat.js'

test('teacher code rotates at Taiwan midnight and requires the configured secret', () => {
  const secret = 'development-only-example-secret-at-least-32'
  const before = Date.parse('2026-12-15T15:59:59Z')
  const after = Date.parse('2026-12-15T16:00:00Z')
  const code = teacherDailyCode(secret, before)
  assert.match(code, /^\d{12}$/)
  assert.equal(matchesClassChatTeacherCode(code, secret, before), true)
  assert.equal(matchesClassChatTeacherCode(code, secret, after), false)
  assert.equal(matchesClassChatTeacherCode('26121659', secret, after), false)
  assert.equal(teacherDailyCode('', after), null)
})

test('room displays masked names and omits student IDs, with backups reserved for teachers', () => {
  const row = { id: 42, sender_role: 'student', sender_id: 's1', sender_name: '同學', content: '你好' }
  const mine = publicChatMessage(row, { role: 'student', studentId: 's1' })
  assert.equal(mine.mine, true)
  assert.equal(mine.sender_name, '同學')
  assert.equal('sender_id' in mine, false)
  assert.equal(publicChatMessage(row, { role: 'student', studentId: 's2' }).mine, false)
  assert.throws(() => requireChatTeacher({ role: 'student' }), { statusCode: 403 })
  assert.doesNotThrow(() => requireChatTeacher({ role: 'teacher' }))
})

test('chat content preserves newlines and validates cursor input', () => {
  assert.equal(validateChatContent('  第一行\n第二行 '), '第一行\n第二行')
  assert.throws(() => validateChatContent(' '.repeat(5)), { statusCode: 400 })
  assert.throws(() => validateChatContent('a'.repeat(1001)), { statusCode: 400 })
  assert.equal(readChatCursor('0'), 0)
  assert.equal(readChatCursor(undefined, 0), 0)
  assert.throws(() => readChatCursor('9007199254740992'), { statusCode: 400 })
  assert.throws(() => readChatCursor(['1', '2']), { statusCode: 400 })
})
