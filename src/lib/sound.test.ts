import assert from 'node:assert/strict'
import { test } from 'node:test'
import { RATE, pieces, tidy } from './sound.ts'

test('a long recording is cut in its pause and loses nothing', () => {
  const sound = new Float32Array(50 * RATE).fill(0.5)
  sound.fill(0, 24 * RATE, 25 * RATE)
  const parts = pieces(sound)
  assert.equal(parts.length, 2)
  assert.ok(parts[0]!.length > 24 * RATE && parts[0]!.length < 25 * RATE)
  assert.equal(parts.reduce((n, p) => n + p.length, 0), sound.length)
  assert.equal(pieces(sound.subarray(0, 5 * RATE)).length, 1)
})

test('stray quote marks go, apostrophes stay', () => {
  assert.equal(tidy(` "'In my free time, I don't cook.`), "In my free time, I don't cook.")
})
