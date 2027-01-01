import { createError } from 'h3'
import { COMMENT_SYSTEM, commentPrompt } from '../../app/utils/teacherComment.js'

// Google Gemini API；GEMINI_MODEL 可改用指定模型
export async function askGemini(system, prompt, send = fetch) {
  const model = process.env.GEMINI_MODEL || 'gemini-flash-latest'
  const response = await send(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 8000 }
    }),
    signal: AbortSignal.timeout(50_000)
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const keyInvalid = data?.error?.details?.some(item => item.reason === 'API_KEY_INVALID')
    console.error('Gemini comment error:', response.status, data?.error?.status)
    if (keyInvalid || [401, 403].includes(response.status)) return { reason: 'key-rejected' }
    if ([429, 503].includes(response.status)) return { reason: 'busy' }
    return { reason: [400, 404].includes(response.status) ? 'request-rejected' : 'failed' }
  }
  const candidate = data?.candidates?.[0]
  if (data?.promptFeedback?.blockReason || ['SAFETY', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII', 'RECITATION'].includes(candidate?.finishReason)) return { reason: 'declined' }
  const comment = (candidate?.content?.parts || []).filter(part => part.text && !part.thought).map(part => part.text).join('').trim()
  return candidate?.finishReason === 'STOP' && comment ? { comment } : { reason: 'failed' }
}

const STATUS = { 'key-rejected': 503, busy: 503, 'request-rejected': 503, declined: 422, failed: 502 }
const fail = (statusCode, reason) => { throw createError({ statusCode, statusMessage: reason, data: { reason } }) }

export async function writeTeacherComment(input, send) {
  if (!process.env.GEMINI_API_KEY) fail(503, 'not-configured')
  let result
  try { result = await askGemini(COMMENT_SYSTEM, commentPrompt(input), send) }
  catch (error) {
    console.error('Gemini comment error:', error?.name)
    fail(502, 'failed')
  }
  if (result.reason) fail(STATUS[result.reason], result.reason)
  return result.comment
}
