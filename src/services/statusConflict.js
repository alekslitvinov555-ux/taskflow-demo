// Текст, за яким розпізнаємо записи, збережені до появи issueStatus.
const legacyConflict = 'Статус змінився в іншій вкладці або на іншому пристрої.'

export function isStatusConflict(edit) {
  if (edit.issueStatus === undefined) {
    return edit.issue === legacyConflict
  }
  return edit.issueStatus === 409
}
