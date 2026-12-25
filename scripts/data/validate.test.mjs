import test from 'node:test'
import assert from 'node:assert/strict'
import { checkQuestions, checkWords } from './validate.mjs'

const text = ['Cities are often warmer than the countryside. Dark roofs absorb heat during the day.']
const gap = { type: 'gap', prompt: 'Dark ____ absorb heat.', options: [], answer: ['roofs'], evidence: 'Dark roofs absorb heat', explanation: 'x' }
const mcq = { type: 'mcq', prompt: 'Which?', options: ['a', 'b', 'c', 'd'], answer: ['b'], evidence: 'Cities are often warmer', explanation: 'x' }

test('accepts well-formed questions', () => {
  assert.deepEqual(checkQuestions(text, [gap, mcq], { gap: 1, mcq: 1 }), [])
})

test('rejects invented evidence, wrong counts and answers outside the options', () => {
  const bad = [{ ...gap, evidence: 'Dark roofs reflect heat' }, { ...mcq, answer: ['e'] }]
  const errors = checkQuestions(text, bad, { gap: 1, mcq: 2 }).join('\n')
  assert.match(errors, /not an exact quote/)
  assert.match(errors, /exactly one of the options/)
  assert.match(errors, /expected 2 mcq/)
})

test('rejects explanations that point to an option by position', () => {
  assert.match(checkQuestions(text, [{ ...mcq, explanation: 'Phương án đầu tiên sai vì...' }], { mcq: 1 }).join(), /by position/)
  assert.deepEqual(checkQuestions(text, [{ ...mcq, explanation: 'Phương án dùng micro sai, các phương án còn lại cũng vậy.' }], { mcq: 1 }), [])
})

test('NOT GIVEN may leave evidence empty, TRUE may not', () => {
  const q = { type: 'tfng', prompt: 'x', options: ['TRUE', 'FALSE', 'NOT GIVEN'], evidence: '', explanation: 'x' }
  assert.deepEqual(checkQuestions(text, [{ ...q, answer: ['NOT GIVEN'] }], { tfng: 1 }), [])
  assert.equal(checkQuestions(text, [{ ...q, answer: ['TRUE'] }], { tfng: 1 }).length, 1)
})

test('word items must cover the batch and use the word', () => {
  const ok = { word: 'abandon', def: 'd', vi: 'bỏ', example: 'They abandoned the car.', exampleVi: 'v', topic: 'General' }
  assert.deepEqual(checkWords([ok], [{ word: 'abandon' }]), [])
  assert.equal(checkWords([{ ...ok, example: 'They left.' }], [{ word: 'abandon' }, { word: 'cloak' }]).length, 2)
})
