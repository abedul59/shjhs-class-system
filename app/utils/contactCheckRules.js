export const CHECK_FIELDS = ['submitted', 'not_written', 'too_short', 'unsigned', 'late', 'incomplete']

// 必須先繳交，才能標記其他項目；「沒有書寫」與「未滿字數」只能擇一
export const canSetCheck = (current, field, value) => field === 'submitted' || !value || Boolean(current?.submitted)

export function applyCheck(current, field, value) {
  if (field === 'submitted' && !value) return Object.fromEntries(CHECK_FIELDS.map(key => [key, false]))
  const next = Object.fromEntries(CHECK_FIELDS.map(key => [key, Boolean(current?.[key])]))
  next[field] = value
  if (value && field === 'not_written') next.too_short = false
  if (value && field === 'too_short') next.not_written = false
  return next
}
