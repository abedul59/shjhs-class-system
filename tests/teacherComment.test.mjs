import test from 'node:test'
import assert from 'node:assert/strict'
import { commentPrompt, countCharacters, hideNames, readCommentRequest } from '../app/utils/teacherComment.js'
import { writeTeacherComment } from '../server/utils/teacherComment.js'

const valid = { student: '數學不佳', teacher: '上課認真', style: 'warm', focus: 'balanced', length: 100 }
const reply = (stop_reason, content) => ({ beta: { messages: { create: async params => { reply.sent = params; return { stop_reason, content } } } } })

test('comment request accepts one text and rejects bad options', () => {
  assert.deepEqual(readCommentRequest({ ...valid, name: '王小明' }), valid)
  assert.ok(readCommentRequest({ ...valid, student: '' }))
  for (const bad of [null, {}, { ...valid, student: ' ', teacher: '' }, { ...valid, length: 500 }, { ...valid, style: 'x' }, { ...valid, focus: 'x' }, { ...valid, teacher: 'a'.repeat(1001) }, { ...valid, teacher: 5 }]) assert.equal(readCommentRequest(bad), null)
})
test('names are removed before text leaves the browser', () => {
  assert.equal(hideNames('王小明和陳大文很要好，小明很認真', '王小明', ['王小明', '陳大文']), '這位同學和同學很要好，這位同學很認真')
  assert.equal(hideNames('認真', '', []), '認真')
})
test('prompt carries the chosen settings', () => {
  const text = commentPrompt(valid)
  for (const part of ['數學不佳', '上課認真', '溫暖鼓勵型', '均衡發展', '約 100 字']) assert.ok(text.includes(part))
  assert.equal(countCharacters('你 好。\n'), 3)
})
test('only a finished reply is returned', async () => {
  assert.equal(await writeTeacherComment(valid, reply('end_turn', [{ type: 'thinking', thinking: '' }, { type: 'text', text: ' 你很棒。 ' }])), '你很棒。')
  assert.equal(reply.sent.messages.length, 1)
  await assert.rejects(writeTeacherComment(valid, reply('refusal', [])), { statusCode: 422 })
  await assert.rejects(writeTeacherComment(valid, reply('max_tokens', [{ type: 'text', text: '你' }])), { statusCode: 502 })
})
test('a missing key is reported clearly', async () => {
  const key = process.env.ANTHROPIC_API_KEY
  delete process.env.ANTHROPIC_API_KEY
  try { await assert.rejects(writeTeacherComment(valid), { statusCode: 503, data: { reason: 'not-configured' } }) }
  finally { if (key !== undefined) process.env.ANTHROPIC_API_KEY = key }
})
