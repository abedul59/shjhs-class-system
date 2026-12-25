import { test } from 'node:test'
import assert from 'node:assert/strict'
import { areFamilyAddresses, isTeacherOnly, readMailText, readRecipients } from '../server/utils/mailAccess.js'
import { sendStaffMails } from '../app/utils/staffMail.js'

function database(tables) {
  return { from: name => {
    const result = Promise.resolve({ data: tables[name] ?? [] })
    return { select: () => Object.assign(result, { in: () => result }) }
  } }
}

test('recipients are plain addresses only', () => {
  assert.deepEqual(readRecipients('a@example.test, b@example.test'), ['a@example.test', 'b@example.test'])
  assert.deepEqual(readRecipients(['a@example.test', 'a@example.test']), ['a@example.test'])
  assert.deepEqual(readRecipients(undefined), [])
  for (const value of ['nobody', 'x <a@example.test>', 'a@example.test\r\nBcc: b@example.test', [{ address: 'a@example.test' }], [null],
    Array.from({ length: 201 }, (_, i) => `a${i}@example.test`)]) {
    assert.throws(() => readRecipients(value), { statusCode: 400 })
  }
  assert.throws(() => readMailText({ path: '/etc/passwd' }, 100), { statusCode: 400 })
})

test('only configured teacher addresses skip the password', async () => {
  const db = database({ system_settings: [{ setting_value: 'Teacher@example.test' }, { setting_value: '' }] })
  assert.equal(await isTeacherOnly(db, ['teacher@example.test']), true)
  assert.equal(await isTeacherOnly(db, ['teacher@example.test', 'victim@example.test']), false)
  assert.equal(await isTeacherOnly(database({}), ['victim@example.test']), false)
})

test('staff mail reaches registered families only', async () => {
  const db = database({ parents: [{ email: 'mom@example.test' }, { email: null }], students: [{ parent_email: 'dad@example.test' }] })
  assert.equal(await areFamilyAddresses(db, ['mom@example.test', 'dad@example.test']), true)
  assert.equal(await areFamilyAddresses(db, ['mom@example.test', 'stranger@example.test']), false)
})

test('bulk sending stops on a wrong password and reports other failures', async () => {
  const items = ['a', 'b', 'c'].map(to => ({ mail: { to } }))
  const logged = []
  const result = await sendStaffMails('pw', items, async (_, mail) => { if (mail.to === 'b') throw { statusCode: 500 } }, item => { logged.push(item.mail.to) })
  assert.deepEqual([result, logged], [{ sent: 2, failed: 1 }, ['a', 'c']])
  let calls = 0
  await assert.rejects(sendStaffMails('bad', items, async () => { calls++; throw { statusCode: 401 } }))
  assert.equal(calls, 1)
})
