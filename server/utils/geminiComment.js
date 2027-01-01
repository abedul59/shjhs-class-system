import { createError } from 'h3'
import { COMMENT_SYSTEM, commentPrompt } from '../../app/utils/teacherComment.js'

const ATTEMPT_MS = 25_000
// 短評語用低思考量即可；第一個模型太慢、忙碌或不可用時改用較輕快的備援（Vercel 上限 60 秒）
const attempts = () => [
  { model: process.env.GEMINI_MODEL || 'gemini-flash-latest', thinkingConfig: { thinkingLevel: 'LOW' } },
  { model: 'gemini-flash-lite-latest' }
]

export async function askGemini(system, prompt, send = fetch) {
  let result
  for (const attempt of attempts()) {
    const started = Date.now()
    try { result = await askModel(attempt, system, prompt, send) }
    catch (error) {
      console.error('Gemini comment error:', attempt.model, error?.name, `${Date.now() - started}ms`)
      result = { reason: error?.name === 'TimeoutError' ? 'slow' : 'failed' }
    }
    if (result.comment || ['key-rejected', 'declined'].includes(result.reason)) break
  }
  return result
}

async function askModel({ model, thinkingConfig }, system, prompt, send) {
  const response = await send(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 8000, ...(thinkingConfig && { thinkingConfig }) }
    }),
    signal: AbortSignal.timeout(ATTEMPT_MS)
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const keyInvalid = data?.error?.details?.some(item => item.reason === 'API_KEY_INVALID')
    console.error('Gemini comment error:', model, response.status, data?.error?.status)
    if (keyInvalid || [401, 403].includes(response.status)) return { reason: 'key-rejected' }
    if ([429, 503].includes(response.status)) return { reason: 'busy' }
    return { reason: [400, 404].includes(response.status) ? 'request-rejected' : 'failed' }
  }
  const candidate = data?.candidates?.[0]
  if (data?.promptFeedback?.blockReason || ['SAFETY', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII', 'RECITATION'].includes(candidate?.finishReason)) return { reason: 'declined' }
  const comment = (candidate?.content?.parts || []).filter(part => part.text && !part.thought).map(part => part.text).join('').trim()
  return candidate?.finishReason === 'STOP' && comment ? { comment } : { reason: 'failed' }
}

const STATUS = { 'key-rejected': 503, busy: 503, slow: 504, 'request-rejected': 503, declined: 422, failed: 502 }
const fail = (statusCode, reason) => { throw createError({ statusCode, statusMessage: reason, data: { reason } }) }

export async function writeTeacherComment(input, send) {
  if (!process.env.GEMINI_API_KEY) fail(503, 'not-configured')
  const result = await askGemini(COMMENT_SYSTEM, commentPrompt(input), send)
  if (result.reason) fail(STATUS[result.reason], result.reason)
  return result.comment
}
