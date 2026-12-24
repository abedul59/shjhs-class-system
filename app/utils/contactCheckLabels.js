export const contactFields = [
  { key: 'submitted', label: '繳交', parts: ['繳交'], short: '繳' },
  { key: 'not_written', label: '沒有書寫', parts: ['沒有', '書寫'], short: '沒寫' },
  { key: 'too_short', label: '未滿字數', parts: ['未滿', '字數'], short: '字數' },
  { key: 'unsigned', label: '家長未簽名', parts: ['家長', '未簽名'], short: '簽名' }
]
export const contactColumns = [contactFields[0], { key: 'missing', label: '未繳交', parts: ['未繳交'] }, ...contactFields.slice(1)]
