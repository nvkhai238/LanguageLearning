import assert from 'node:assert/strict'
import test from 'node:test'
import type { Mistake } from '../types.ts'
import { isReworded, markMistakes } from './tutor.ts'

const mistake = (wrong: string): Mistake => ({ type: 'tense', wrong, right: '', why: '' })
const wrongParts = (text: string, ...wrong: string[]) => markMistakes(text, wrong.map(mistake)).filter((p) => p.wrong).map((p) => p.text)

test('marks each mistake once, in order, and keeps the sentence intact', () => {
  const text = 'He go home and I go home'
  const parts = markMistakes(text, [mistake('He go'), mistake('I go')])
  assert.equal(parts.map((p) => p.text).join(''), text)
  assert.deepEqual(parts.filter((p) => p.wrong).map((p) => p.text), ['He go', 'I go'])
})

test('ignores case, and skips words that are not in the sentence', () => {
  assert.deepEqual(wrongParts('Yesterday I go', 'yesterday i GO'), ['Yesterday I go'])
  assert.deepEqual(wrongParts('I went', 'goed', ''), [])
})

test('a changed wording is noticed even when no mistake was listed', () => {
  assert.equal(isReworded('i like apples', 'I like apples.'), false)
  assert.equal(isReworded('I like apple', 'I like apples.'), true)
  assert.equal(isReworded('I like apple', ''), false)
})
