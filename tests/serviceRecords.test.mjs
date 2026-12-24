import test from 'node:test'
import assert from 'node:assert/strict'
import { addServiceRecord, readServiceTotals } from '../server/utils/serviceRecords.js'
import { createLoginLimiter } from '../server/utils/loginAttempts.js'

function fakeDb() {
  const records = []
  const students = [{ id: 7, seat_number: 1, hidden_name: '王O明' }, { id: 8, seat_number: 2, hidden_name: '李O華' }]
  const rows = table => table === 'students' ? students : table === 'service_records' ? records
    : [...new Set(records.map(r => r.student_id))].map(id => ({ student_id: id, total: records.filter(r => r.student_id === id).reduce((n, r) => n + r.delta, 0) }))
  return { records, from(table) {
    let result = rows(table)
    const query = {
      select: () => query, order: () => query,
      eq: (key, value) => { result = result.filter(row => String(row[key]) === value); return query },
      insert: row => { const saved = { id: records.length + 1, created_at: 'now', ...row }; records.push(saved); result = [saved]; return query },
      maybeSingle: async () => ({ data: result[0] ?? null }), single: async () => ({ data: result[0] }),
      then: resolve => resolve({ data: result })
    }
    return query
  } }
}

test('each press adds a record and totals include students without records', async () => {
  const db = fakeDb()
  assert.equal((await addServiceRecord(db, '7', { delta: 1 })).total, 1)
  assert.equal((await addServiceRecord(db, '7', { delta: 1 })).total, 2)
  assert.equal((await addServiceRecord(db, '7', { delta: -1 })).total, 1)
  assert.equal(db.records.length, 3)
  assert.deepEqual((await readServiceTotals(db, 'hidden_name')).map(s => [s.name, s.total]), [['王O明', 1], ['李O華', 0]])
})

test('counts cannot go below zero and unknown students are rejected', async () => {
  const db = fakeDb()
  await assert.rejects(addServiceRecord(db, '7', { delta: -1 }), { statusCode: 409 })
  await assert.rejects(addServiceRecord(db, '99', { delta: 1 }), { statusCode: 404 })
  assert.equal(db.records.length, 0)
})

test('setting a number records the difference and skips unchanged values', async () => {
  const db = fakeDb()
  const result = await addServiceRecord(db, '7', { setTo: 5 })
  assert.deepEqual([result.total, result.record.delta, result.record.set_to], [5, 5, 5])
  assert.equal((await addServiceRecord(db, '7', { setTo: 2 })).record.delta, -3)
  assert.equal((await addServiceRecord(db, '7', { setTo: 2 })).record, null)
  assert.equal(db.records.length, 2)
})

test('login attempts are limited and expire', () => {
  const limiter = createLoginLimiter()
  for (let i = 0; i < 10; i++) limiter.check('ip', 0)
  assert.throws(() => limiter.check('ip', 0), { statusCode: 429 })
  assert.doesNotThrow(() => limiter.check('other', 0))
  assert.doesNotThrow(() => limiter.check('ip', 15 * 60 * 1000))
})
