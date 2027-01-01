import Anthropic from '@anthropic-ai/sdk'
import { createError } from 'h3'
import { COMMENT_SYSTEM, commentPrompt } from '../../app/utils/teacherComment.js'

const fail = (statusCode, reason) => { throw createError({ statusCode, statusMessage: reason, data: { reason } }) }

// 金鑰由 SDK 讀取環境變數 ANTHROPIC_API_KEY
export async function writeTeacherComment(input, client) {
  if (!client) {
    if (!process.env.ANTHROPIC_API_KEY) fail(503, 'not-configured')
    client = new Anthropic({ timeout: 50_000, maxRetries: 0 })
  }
  let response
  try {
    response = await client.beta.messages.create({
      model: 'claude-opus-5-6',
      max_tokens: 8000,
      output_config: { effort: 'medium' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: COMMENT_SYSTEM,
      messages: [{ role: 'user', content: commentPrompt(input) }]
    })
  } catch (error) {
    // 只記錄類型，不記錄學生內容
    console.error('Teacher comment error:', error?.name, error?.status)
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) fail(503, 'key-rejected')
    if (error instanceof Anthropic.RateLimitError) fail(503, 'busy')
    if (error instanceof Anthropic.BadRequestError) fail(503, 'request-rejected')
    fail(502, 'failed')
  }
  const comment = response.content.filter(block => block.type === 'text').map(block => block.text).join('').trim()
  if (response.stop_reason === 'refusal') fail(422, 'declined')
  if (response.stop_reason !== 'end_turn' || !comment) fail(502, 'failed')
  return comment
}
