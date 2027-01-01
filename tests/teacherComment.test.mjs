import test from 'node:test'
import assert from 'node:assert/strict'
import { batchPrompt, commentPrompt, countCharacters, hideNames, readBatchReply, readCommentRequest } from '../app/utils/teacherComment.js'
import { askGemini, writeTeacherComment } from '../server/utils/geminiComment.js'

const valid = { student: '數學不佳', teacher: '上課認真', style: 'warm', focus: 'balanced', length: 100 }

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
test('class reply is split by seat number', () => {
  const text = batchPrompt([{ ...valid, seat: 3 }, { ...valid, seat: 12 }])
  assert.ok(text.includes('共有 2 位') && text.includes('【12】') && !text.includes('只輸出評語本身'))
  assert.deepEqual(readBatchReply('好的：\n**【3】** 你很認真。\n\n【12號】：你很\n熱心。\n【5】\n'), [{ seat: 3, comment: '你很認真。' }, { seat: 12, comment: '你很熱心。' }])
  assert.deepEqual(readBatchReply('沒有格式'), [])
})
test('key and network problems are reported clearly', async () => {
  const key = process.env.GEMINI_API_KEY
  try {
    delete process.env.GEMINI_API_KEY
    await assert.rejects(writeTeacherComment(valid), { statusCode: 503, data: { reason: 'not-configured' } })
    process.env.GEMINI_API_KEY = 'fixture'
    await assert.rejects(writeTeacherComment(valid, async () => { throw new TypeError('offline') }), { statusCode: 502 })
    let sent
    const ok = async (url, options) => { sent = { url, ...options }; return new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '你很棒。' }] } }] })) }
    assert.equal(await writeTeacherComment(valid, ok), '你很棒。')
    assert.equal(sent.headers['x-goog-api-key'], 'fixture')
    assert.ok(!sent.url.includes('fixture') && sent.body.includes('上課認真'))
  } finally { if (key === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = key }
})
test('Gemini replies and failures are mapped', async () => {
  const ask = (data, status = 200) => askGemini('s', 'p', async () => new Response(JSON.stringify(data), { status }))
  assert.deepEqual(await ask({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '想', thought: true }, { text: '你很棒。' }] } }] }), { comment: '你很棒。' })
  assert.deepEqual(await ask({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '你' }] } }] }), { reason: 'failed' })
  assert.deepEqual(await ask({ promptFeedback: { blockReason: 'OTHER' } }), { reason: 'declined' })
  assert.deepEqual(await ask({ error: { details: [{ reason: 'API_KEY_INVALID' }] } }, 400), { reason: 'key-rejected' })
  assert.deepEqual(await ask({}, 429), { reason: 'busy' })
})
test('a slow or busy model falls back once, a rejected key does not', async () => {
  const good = () => new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '你很棒。' }] } }] }))
  const run = async first => {
    const calls = []
    const result = await askGemini('s', 'p', async (url, options) => {
      calls.push([url.match(/models\/([^:]+)/)[1], JSON.parse(options.body).generationConfig.thinkingConfig?.thinkingLevel])
      return calls.length === 1 ? first() : good()
    })
    return { result, calls }
  }
  const slow = () => { throw new DOMException('slow', 'TimeoutError') }
  for (const first of [slow, () => new Response('{}', { status: 429 }), () => new Response('{}', { status: 404 })]) {
    assert.deepEqual(await run(first), { result: { comment: '你很棒。' }, calls: [['gemini-flash-latest', 'LOW'], ['gemini-flash-lite-latest', undefined]] })
  }
  const rejected = await run(() => new Response('{}', { status: 403 }))
  assert.equal(rejected.calls.length, 1)
  assert.deepEqual(await askGemini('s', 'p', slow), { reason: 'slow' })
})
