import assert from 'node:assert/strict'
import test from 'node:test'
import { chartRows, countParagraphs, countWords, grammarMistakes, halfBand, ticks } from './writing.ts'

test('words and paragraphs are counted as an examiner would', () => {
  assert.equal(countWords(''), 0)
  assert.equal(countWords("  It's a well-known fact - 50% agree.\n"), 6)
  assert.equal(countParagraphs('One.\n\nTwo.\nThree.\n \n'), 3)
})

test('averages round to the nearest half, quarters up', () => {
  assert.deepEqual([6.125, 6.25, 6.5, 6.75].map(halfBand), [6, 6.5, 6.5, 7])
})

test('only new grammar mistakes are filed, with their own sentence', () => {
  const tense = { type: 'tense', wrong: 'go', right: 'went', why: '' }
  const spelling = { type: 'spelling', wrong: 'happyness', right: 'happiness', why: '' }
  const essay = 'I like happyness. Yesterday I go home! Good.'
  assert.deepEqual(grammarMistakes(essay, [tense, spelling]), [{ said: 'Yesterday I go home!', mistake: tense }])
  assert.deepEqual(grammarMistakes(essay, [tense], [tense]), [])
})

test('axis steps are round numbers that cover the data', () => {
  assert.deepEqual(ticks(0, 45), [0, 10, 20, 30, 40, 50])
  assert.deepEqual(ticks(0, 0.6), [0, 0.2, 0.4, 0.6])
  assert.deepEqual(ticks(0, 100), [0, 20, 40, 60, 80, 100])
  assert.deepEqual(ticks(-10, 10), [-10, -5, 0, 5, 10])
  assert.deepEqual(ticks(0, 0), [0])
})

test('a chart turns into a table with one row per category', () => {
  const rows = chartRows({ kind: 'line', title: '', x_axis: { label: 'Year', categories: ['2000', '2010'] }, series: [{ name: 'Rail', values: [1, 2] }, { name: 'Road', values: [3] }] })
  assert.deepEqual(rows, [['Year', 'Rail', 'Road'], ['2000', 1, 3], ['2010', 2, '']])
})
