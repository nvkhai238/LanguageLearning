import assert from 'node:assert/strict'
import test from 'node:test'
import type { Question } from '../types.ts'
import { estimateBand, isCorrect, score } from './grade.ts'
import { dayKey, isDue, pickSession, review, streak } from './srs.ts'

const gap = (answer: string[]): Question => ({ type: 'gap', prompt: '', options: [], answer, evidence: '', explanation: '' })
const now = new Date(2026, 0, 31, 23, 30)

test('gap answers ignore case, spacing, punctuation and hyphens, but not spelling', () => {
  const q = gap(['well-known', '1,000'])
  for (const ok of ['Well known', ' well-known ', '1000']) assert.ok(isCorrect(q, ok), ok)
  for (const bad of ['', '  ', 'wellknown', 'known']) assert.ok(!isCorrect(q, bad), bad)
  assert.equal(isCorrect(q, undefined), false)
  assert.ok(isCorrect(gap(['3.5']), '3.5.'))
  assert.ok(!isCorrect(gap(['3.5']), '35'))
})

test('score counts only correct answers and bands follow the thresholds', () => {
  assert.equal(score([gap(['a']), gap(['b']), gap(['c'])], { 0: 'a', 1: 'x' }), 1)
  assert.equal(estimateBand(40, 40), 9)
  assert.equal(estimateBand(30, 40), 7)
  assert.equal(estimateBand(0, 8), 3.5)
})

test('remembering moves up and is capped, forgetting resets and is due today', () => {
  const first = review(undefined, true, now)
  assert.deepEqual(first, { box: 1, due: '2026-02-01' })
  assert.equal(review({ box: 5, due: '2026-01-31' }, true, now).box, 5)
  const forgot = review({ box: 4, due: '2026-01-31' }, false, now)
  assert.deepEqual(forgot, { box: 0, due: '2026-01-31' })
  assert.ok(isDue(forgot, now))
  assert.ok(!isDue(first, now))
})

test('streak survives until the end of the next day', () => {
  const days = [dayKey(now, -2), dayKey(now, -1)]
  assert.equal(streak(days, now), 2)
  assert.equal(streak([...days, dayKey(now)], now), 3)
  assert.equal(streak([dayKey(now, -2)], now), 0)
})

test('a session takes due words before new ones and leaves out scheduled ones', () => {
  const words = ['new1', 'later', 'due', 'new2'].map((word) => ({ word }))
  const cards = { later: { box: 2, due: '2026-02-03' }, due: { box: 1, due: '2026-01-30' } }
  assert.deepEqual(pickSession(words, cards, 2, now).map((w) => w.word), ['due', 'new1'])
})
