import { test } from 'node:test'
import assert from 'node:assert/strict'
import { verifyMediaIdentity } from '../server/utils/privateMediaAuth.js'
import { runInBackground } from '../server/utils/background.js'
import { emailClassChat } from '../server/utils/classChatEmail.js'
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
  const valid = { student_access: true, student_posting: true, push_enabled: false, email_enabled: true, announcement: ' 集合 ', revision: 9 }
  assert.deepEqual(validateChatSettings(valid), { student_access: true, student_posting: true, push_enabled: false, email_enabled: true, announcement: '集合' })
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

test('likes are counted once per person and never expose who liked', () => {
  const row = { id: 1, sender_role: 'student', sender_id: 's1', content: 'x', class_chat_likes: [{ user_key: 'student:s2' }, { user_key: 'teacher' }] }
  const seen = publicChatMessage(row, { role: 'student', studentId: 's2' })
  assert.deepEqual([seen.likes, seen.liked, 'class_chat_likes' in seen], [2, true, false])
  assert.equal(publicChatMessage(row, { role: 'student', studentId: 's1' }).liked, false)
  assert.equal(publicChatMessage(row, { role: 'teacher', studentId: null }).liked, true)
})

function chatEmailDb(address) {
  const state = { settings: { id: true, email_enabled: true, email_claim_until: '-infinity', email_last_id: 0 }, messages: [] }
  const tables = {
    system_settings: () => address ? [{ setting_key: 'teacher_msg_notify_email', setting_value: address }] : [],
    class_chat_settings: () => [state.settings], class_chat_messages: () => state.messages,
    students: () => [{ id: 's1', seat_number: 1, real_name: '甲生' }, { id: 's2', seat_number: 2, real_name: '乙生' }]
  }
  const number = value => value === '-infinity' ? -Infinity : typeof value === 'number' ? value : Date.parse(value)
  state.db = { from(table) {
    let rows = tables[table]()
    let patch
    const query = {
      select: () => query, order: () => query, limit: () => query, update: value => (patch = value, query),
      eq: (key, value) => (rows = rows.filter(row => row[key] === value), query),
      in: (key, values) => (rows = rows.filter(row => values.includes(row[key])), query),
      lt: (key, value) => (rows = rows.filter(row => number(row[key]) < number(value)), query),
      gt: (key, value) => (rows = rows.filter(row => number(row[key]) > number(value)), query),
      gte: (key, value) => (rows = rows.filter(row => number(row[key]) >= number(value)), query),
      maybeSingle: async () => ({ data: rows[0] ?? null }),
      then: (resolve, reject) => {
        if (patch) rows.forEach(row => Object.assign(row, patch))
        return Promise.resolve({ data: rows.map(row => ({ ...row })) }).then(resolve, reject)
      }
    }
    return query
  } }
  state.say = (id, sender_id, content, sender_role = 'student') => state.messages.push({ id, sender_id, sender_role, sender_name: '同學', content, created_at: new Date().toISOString() })
  return state
}

test('chat email merges bursts, retries after failure, and never repeats', async () => {
  const state = chatEmailDb('teacher@example.test')
  const sent = []
  const send = async mail => { sent.push(mail) }
  let release
  state.say(1, 's1', '第一則')
  const first = emailClassChat(state.db, { send, wait: () => new Promise(resolve => { release = resolve }) })
  while (!release) await new Promise(resolve => setImmediate(resolve))
  state.say(2, 's2', '第二則')
  state.say(3, null, '導師的話', 'teacher')
  await emailClassChat(state.db, { send, wait: async () => assert.fail('only one sender per burst') })
  release()
  await first
  assert.equal(sent.length, 1)
  assert.equal(sent[0].to, 'teacher@example.test')
  assert.ok(sent[0].subject.includes('2 則新留言 (1號 甲生 等 2 人)'))
  assert.ok(sent[0].text.includes('第一則') && sent[0].text.includes('第二則') && !sent[0].text.includes('導師的話'))

  const wait = async () => {}
  state.say(4, 's1', '寄信失敗')
  await assert.rejects(emailClassChat(state.db, { wait, send: async () => { throw new Error('smtp') } }))
  state.say(5, 's1', '第五則')
  await emailClassChat(state.db, { wait, send })
  assert.ok(sent[1].text.includes('寄信失敗') && sent[1].text.includes('第五則') && !sent[1].text.includes('第二則'))
  await emailClassChat(state.db, { wait, send })
  assert.equal(sent.length, 2)
})

test('chat email stays off without an address', async () => {
  const state = chatEmailDb('')
  state.say(1, 's1', 'x')
  await emailClassChat(state.db, { send: async () => assert.fail('must not send') })
})

test('background work is handed to the hosting platform when available', () => {
  const key = Symbol.for('@vercel/request-context')
  const seen = []
  const event = { waitUntil: value => seen.push(['nitro', value]) }
  runInBackground(event, 1)
  globalThis[key] = { get: () => ({ waitUntil: value => seen.push(['platform', value]) }) }
  try { runInBackground(event, 2) } finally { delete globalThis[key] }
  assert.deepEqual(seen, [['nitro', 1], ['platform', 2]])
})
