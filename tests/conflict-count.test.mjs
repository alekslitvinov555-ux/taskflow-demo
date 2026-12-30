import assert from 'node:assert/strict'
import test from 'node:test'
import { isStatusConflict } from '../src/services/statusConflict.js'

const legacyText = 'Статус змінився в іншій вкладці або на іншому пристрої.'
const count = (edits) => edits.filter(isStatusConflict).length

test('зміна, яку ще не надіслано, не є конфліктом', () => {
  assert.equal(count([{ issue: '' }, { issue: '' }]), 0)
})

test('нові записи: 409 рахується, 404 ні', () => {
  assert.equal(count([
    { issue: 'Будь-який текст', issueStatus: 409 },
    { issue: legacyText, issueStatus: 404 },
  ]), 1)
})

test('раніше збережені записи розпізнаються за текстом', () => {
  assert.equal(count([
    { issue: legacyText },
    { issue: 'Картка недоступна або видалена.' },
  ]), 1)
})

test('після прийняття рішень лічильник зменшується до нуля', () => {
  const edits = [{ issue: legacyText, issueStatus: 409 }, { issue: legacyText, issueStatus: 409 }]
  assert.equal(count(edits), 2)
  assert.equal(count(edits.slice(1)), 1)
  assert.equal(count([]), 0)
})
