import test from 'node:test'
import assert from 'node:assert/strict'
import { applyCheck, canSetCheck } from '../app/utils/contactCheckRules.js'
import { periodRange, readBoardVisible, summarizeChecks, validateCheckDate, verifyContactStaff } from '../server/utils/contactChecks.js'

const none = { submitted: false, not_written: false, too_short: false, unsigned: false, late: false, incomplete: false }

test('flags need submission first, and withdrawing clears them', () => {
  const submitted = applyCheck(null, 'submitted', true)
  assert.deepEqual(submitted, { ...none, submitted: true })
  for (const field of ['not_written', 'too_short', 'unsigned', 'late', 'incomplete']) {
    assert.equal(canSetCheck(null, field, true), false)
    assert.equal(canSetCheck(submitted, field, true), true)
  }
  const short = applyCheck(submitted, 'too_short', true)
  assert.deepEqual(applyCheck(short, 'unsigned', true), { ...short, unsigned: true })
  assert.deepEqual(applyCheck(short, 'not_written', true), { ...none, submitted: true, not_written: true })
  assert.deepEqual(applyCheck(short, 'too_short', false), submitted)
  assert.deepEqual(applyCheck(short, 'submitted', false), none)
})

test('weeks run Monday to Sunday and months cover every day', () => {
  assert.deepEqual(periodRange('week', '2026-12-24'), { from: '2026-12-21', to: '2026-12-27' })
  assert.deepEqual(periodRange('week', '2026-12-27'), { from: '2026-12-21', to: '2026-12-27' })
  assert.deepEqual(periodRange('week', '2027-01-01'), { from: '2026-12-28', to: '2027-01-03' })
  assert.deepEqual(periodRange('month', '2028-02-10'), { from: '2028-02-01', to: '2028-02-29' })
})

test('dates must exist and not be in the future in Taiwan', () => {
  const now = Date.parse('2026-12-23T16:30:00Z')
  assert.equal(validateCheckDate('2026-12-24', now), '2026-12-24')
  for (const date of ['2026-12-25', '2026-02-30', 'x', undefined]) assert.throws(() => validateCheckDate(date, now), { statusCode: 400 })
})

test('missing counts only days that were actually checked', () => {
  const students = [{ id: 'a' }, { id: 'b' }]
  const checks = [
    { ...none, student_id: 'a', book_date: '2026-12-21', submitted: true, unsigned: true, late: true, incomplete: true },
    { ...none, student_id: 'b', book_date: '2026-12-22', submitted: true },
    { ...none, student_id: 'a', book_date: '2026-12-22', submitted: true },
    { ...none, student_id: 'a', book_date: '2026-12-23' }
  ]
  const { days, rows } = summarizeChecks(students, checks)
  assert.equal(days, 2)
  assert.deepEqual(rows.map(r => [r.submitted, r.missing, r.unsigned, r.late, r.incomplete]), [[2, 0, 1, 1, 1], [1, 1, 0, 0, 0]])
})

test('teacher and counseling passwords both open the page, but blank ones never do', async () => {
  const settings = { admin_password: { type: 'dynamic' }, board_officer_passwords: { counseling: 'fixture-officer', academic: 'other' } }
  const db = { from: () => ({ select: () => ({ eq: (_, key) => ({ maybeSingle: async () => ({ data: { setting_value: settings[key] } }) }) }) }) }
  const now = Date.parse('2026-12-24T04:00:00Z')
  assert.equal(await verifyContactStaff(db, '26122459', now), 'teacher')
  assert.equal(await verifyContactStaff(db, 'fixture-officer', now), 'counseling')
  assert.equal(await verifyContactStaff(db, 'other', now), null)
  settings.board_officer_passwords.counseling = ''
  for (const value of ['', ' ', undefined]) assert.equal(await verifyContactStaff(db, value, now), null)
})

test('the homepage board stays hidden unless explicitly enabled', async () => {
  const db = value => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: value }) }) }) }) })
  for (const value of [null, { setting_value: null }, { setting_value: { visible: 'true' } }, { setting_value: { visible: false } }]) {
    assert.equal(await readBoardVisible(db(value)), false)
  }
  assert.equal(await readBoardVisible(db({ setting_value: { visible: true } })), true)
  assert.deepEqual(periodRange('day', '2026-12-24'), { from: '2026-12-24', to: '2026-12-24' })
})
