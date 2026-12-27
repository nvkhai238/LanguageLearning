import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { COVERS, coverOf } from './covers.ts'

test('every topic in the data has covers, and every cover file exists', () => {
  const used = ['vocab', 'lessons'].flatMap((f) => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8')) as { topic: string }[])
  for (const topic of new Set(used.map((x) => x.topic))) assert.ok(COVERS[topic], topic)
  for (const name of Object.values(COVERS).flat()) assert.ok(existsSync(`public/media/covers/${name}.webp`), name)
})

test('a cover is stable for an id and falls back for an unknown topic', () => {
  assert.equal(coverOf('Travel', 'x-1'), coverOf('Travel', 'x-1'))
  assert.equal(coverOf('Travel'), 'canoe')
  assert.ok(COVERS.General!.includes(coverOf('Nowhere', 'a')))
})
