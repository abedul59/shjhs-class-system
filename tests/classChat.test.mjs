import { test } from 'node:test'
import assert from 'node:assert/strict'
import { verifyMediaIdentity } from '../server/utils/privateMediaAuth.js'
import { publicChatMessage, readChatCursor, requireChatTeacher, validateChatContent } from '../server/utils/classChat.js'

const settingsDb = setting => ({ from: () => ({ select: () => ({ eq: () => ({
  maybeSingle: async () => ({ data: { setting_value: setting }, error: null }) }) }) }) })

test('teacher signs in with the shared admin password, rotating at Taiwan midnight', async () => {
  const before = Date.parse('2026-12-15T15:59:59Z')
  const after = Date.parse('2026-12-15T16:00:00Z')
  const login = (setting, password, now) => verifyMediaIdentity(settingsDb(setting), { role: 'teacher', password }, now)
  const dynamic = { type: 'dynamic' }
  assert.deepEqual(await login(dynamic, '26121559', before), { role: 'teacher' })
  assert.equal(await login(dynamic, '26121559', after), null)
  assert.deepEqual(await login(dynamic, '26121659', after), { role: 'teacher' })
  assert.equal(await login(dynamic, undefined, after), null)
  const custom = { type: 'custom', custom_pwd: 'fixture-password' }
  assert.deepEqual(await login(custom, 'fixture-password', after), { role: 'teacher' })
  assert.equal(await login(custom, '26121659', after), null)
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
