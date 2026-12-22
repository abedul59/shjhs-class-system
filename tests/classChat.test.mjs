import { test } from 'node:test'
import assert from 'node:assert/strict'
import { verifyMediaIdentity } from '../server/utils/privateMediaAuth.js'
import { classChatVapidKeys, isPushEndpoint, notifyClassChat } from '../server/utils/classChatPush.js'
import { chatMessagesToCsv } from '../app/utils/classChatExport.js'
import { publicChatMessage, readChatCursor, requireChatPosting, requireChatTeacher, validateChatContent, validateChatSettings } from '../server/utils/classChat.js'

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

test('settings close the room or pause posting for students only', () => {
  const settings = { student_access: true, student_posting: false }
  assert.throws(() => requireChatPosting({ role: 'student' }, settings), { statusCode: 403 })
  assert.throws(() => requireChatPosting({ role: 'student' }, { student_access: false, student_posting: true }), { statusCode: 403 })
  assert.doesNotThrow(() => requireChatPosting({ role: 'teacher' }, settings))
  const valid = { student_access: true, student_posting: true, push_enabled: false, announcement: ' 集合 ', revision: 9 }
  assert.deepEqual(validateChatSettings(valid), { student_access: true, student_posting: true, push_enabled: false, announcement: '集合' })
  assert.throws(() => validateChatSettings({ ...valid, student_access: 'yes' }), { statusCode: 400 })
})

test('push only targets browser push services', () => {
  assert.equal(isPushEndpoint('https://fcm.googleapis.com/fcm/send/abc'), true)
  assert.equal(isPushEndpoint('https://web.push.apple.com/abc'), true)
  for (const url of ['http://fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com.evil.test/x',
    'https://evil.test/#.push.apple.com', 'https://fcm.googleapis.com:8443/x', null]) assert.equal(isPushEndpoint(url), false)
})

test('push skips the sender and closed-out students, hides content, and removes expired devices', async () => {
  const config = { privateMediaSecret: 'development-only-example-secret-at-least-32' }
  assert.deepEqual(classChatVapidKeys(config), classChatVapidKeys(config))
  const rows = [['a', 'student', 's1'], ['b', 'student', 's2'], ['t', 'teacher', null]]
    .map(([endpoint, user_role, user_id]) => ({ endpoint, user_role, user_id, p256dh: 'p', auth: 'a' }))
  const deleted = []
  const db = { from: () => ({ select: async () => ({ data: rows }), delete: () => ({ in: async (_, list) => deleted.push(...list) }) }) }
  const run = async (identity, student_access) => {
    const sent = []
    await notifyClassChat(db, config, 'https://example.test', identity, '同學', { student_access }, async (target, payload) => {
      sent.push(target.endpoint)
      assert.equal(JSON.parse(payload).body, '同學 傳送了新訊息')
      if (target.endpoint === 'b') throw Object.assign(new Error('gone'), { statusCode: 410 })
    })
    return sent
  }
  assert.deepEqual(await run({ role: 'student', studentId: 's1' }, true), ['b', 't'])
  assert.deepEqual(deleted, ['b'])
  assert.deepEqual(await run({ role: 'teacher', studentId: null }, false), [])
})

test('CSV export escapes quotes and spreadsheet formulas', () => {
  const csv = chatMessagesToCsv([{ created_at: '2026-12-22T07:16:00Z', sender_role: 'student', sender_name: '同學', content: '=1+"2"' }])
  assert.ok(csv.startsWith('\uFEFF"時間"'))
  assert.ok(csv.includes('"2026-12-22 15:16:00","學生","同學","\'=1+""2""",""'))
})
