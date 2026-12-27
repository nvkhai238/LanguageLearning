import assert from 'node:assert/strict'
import test from 'node:test'
import type { LessonMeta, Level, Skill, TextLesson } from '../types.ts'
import { currentLevel, gradeLesson, groupLessons, lessonForType, nextLesson, weakTypes } from './practice.ts'

const meta = (id: string, level: Level = 'B1', more: Partial<LessonMeta> = {}): LessonMeta => ({ id, skill: 'reading' as Skill, level, title: id, topic: 'Science', minutes: 10, questionCount: 10, ...more })
const result = (score: number, at = '2026-01-01') => ({ score, total: 10, at })

test('only the asked questions are marked, and wrong ones carry their own text', () => {
  const q = (type: 'gap' | 'mcq', answer: string) => ({ type, prompt: `${answer}?`, options: [], answer: [answer], evidence: '', explanation: 'vì thế' })
  const lesson = { ...meta('r1'), questions: [q('gap', 'a'), q('gap', 'b'), q('mcq', 'c')] } as unknown as TextLesson
  const { right, types, wrong } = gradeLesson(lesson, { 0: 'A', 1: 'x', 2: 'x' }, [0, 1])
  assert.equal(right, 1)
  assert.deepEqual(types, { gap: [1, 2] })
  assert.deepEqual(wrong.map((w) => [w.source, w.n, w.given, w.answers]), [['r1', 2, 'x', ['b']]])
})

test('weak types join exam and lesson answers, worst first', () => {
  const weak = weakTypes({ tfng: [1, 2], true_false_not_given: [1, 4], gap: [5, 10], mcq: [9, 10], heading: [0, 2], map_labelling: [0, 9] })
  assert.deepEqual(weak, [{ type: 'tfng', right: 2, total: 6 }, { type: 'gap', right: 5, total: 10 }])
})

test('practice of one type moves on to another lesson and skips lessons without it', () => {
  const lessons = [meta('a', 'B1', { types: ['tfng'] }), meta('b', 'C1', { types: ['heading'] }), meta('c', 'C1', { types: ['heading'] }), meta('l', 'B1', { skill: 'listening' })]
  assert.deepEqual([4, 5].map((n) => lessonForType(lessons, {}, 'heading', n)?.id), ['b', 'c'])
  assert.equal(lessonForType(lessons, { b: result(3) }, 'heading', 4)?.id, 'c')
  assert.equal(lessonForType([], {}, 'heading', 4), undefined)
})

test('the level follows the last two results', () => {
  const lessons = [meta('a'), meta('b'), meta('c', 'B2'), meta('d', 'B2')]
  assert.equal(currentLevel(lessons, {}), 0)
  assert.equal(currentLevel(lessons, {}, 7), 1)
  assert.equal(currentLevel(lessons, { a: result(9), b: result(8) }), 1)
  assert.equal(currentLevel(lessons, { a: result(9) }), 0)
  assert.equal(currentLevel(lessons, { c: result(2), d: result(3), other: result(9) }), 0)
})

test('the next lesson fits the level, then trends, then the least practised topic', () => {
  const lessons = [meta('hard', 'C2'), meta('done'), meta('same'), meta('other', 'B1', { topic: 'Travel' })]
  assert.equal(nextLesson(lessons, { done: result(6) })?.id, 'other')
  assert.equal(nextLesson([...lessons, meta('hot', 'B1', { trending: true })], { done: result(6) })?.id, 'hot')
  assert.equal(nextLesson([meta('x'), meta('y')], { x: result(9), y: result(4) })?.id, 'y')
  assert.equal(nextLesson([], {}), undefined)
})

test('groups put current topics first and finished lessons last, newest first', () => {
  const speak = (id: string, topic: string, trending = false) => meta(id, 'B1', { skill: 'speaking', topic, trending })
  const groups = groupLessons('speaking', [speak('a', 'Work'), speak('b', 'Travel'), speak('c', 'Travel'), speak('d', 'Work', true), speak('e', 'Work'), speak('f', 'Work')], { e: result(0), f: result(0) })
  assert.deepEqual(groups.map((g) => [g.key, g.lessons.map((l) => l.id).join('')]), [['trending', 'd'], ['Travel', 'bc'], ['Work', 'a'], ['done', 'fe']])
})
