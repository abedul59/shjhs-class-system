// parts：可換行的位置；brief：手機窄欄位使用的簡稱
const field = (key, parts, short, brief = parts) => ({ key, label: parts.join(''), parts, short, brief })
export const contactFields = [
  field('submitted', ['繳交'], '繳'),
  field('late', ['遲交'], '遲交'),
  field('not_written', ['沒有', '書寫'], '沒寫'),
  field('too_short', ['未滿', '字數'], '字數'),
  field('unsigned', ['家長', '未簽名'], '簽名'),
  field('incomplete', ['未完成', '作業考試', '項目'], '項目', ['項目', '未完成'])
]
export const contactColumns = [contactFields[0], field('missing', ['未繳交'], '未繳'), ...contactFields.slice(1)]
