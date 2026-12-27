import assert from 'node:assert/strict'
import test from 'node:test'
import type { ExamMeta, ExamResult, LessonMeta, Skill } from '../types.ts'
import { buildPlan, daysUntil, rankTypes, skillBands, type Learner } from './plan.ts'
import { dayKey, review } from './srs.ts'

const now = new Date(2026, 4, 20, 21)
const day = (plus: number) => dayKey(now, plus)
const nobody: Learner = { days: [], cards: {}, results: {}, drafts: {}, goal: null, attempts: {}, exams: [], wrong: [], types: {}, activity: {}, feedback: {} }
const words = Array.from({ length: 100 }, (_, i) => ({ word: `w${i}` }))
const lesson = (skill: Skill, n: number, level: LessonMeta['level'] = 'B1'): LessonMeta => ({ id: `${skill}-${n}`, skill, level, title: `${skill} ${n}`, topic: 'General', minutes: 12, questionCount: skill === 'reading' || skill === 'listening' ? 8 : 0 })
const lessons = (['reading', 'listening', 'writing', 'speaking'] as const).flatMap((s) => [lesson(s, 1), lesson(s, 2, 'C1')])
const exams = (['reading', 'listening'] as const).map((skill): ExamMeta => ({ id: `exam-${skill}`, skill, format: 'academic', title: skill, minutes: 60, sections: [] }))
const plan = (p: Partial<Learner>, at = now) => buildPlan({ ...nobody, ...p }, words, lessons, exams, at)
const kinds = (p: Partial<Learner>) => plan(p).map((s) => s.kind)
const step = (p: Partial<Learner>, kind: string) => plan(p).find((s) => s.kind === kind)
const goal = { band: 6.5, date: '', words: 20, questions: 8 }
const exam = (daysAgo: number, skill: 'reading' | 'listening' = 'reading', band = 6): ExamResult => ({ id: `exam-${skill}`, skill, score: 25, total: 40, band, types: {}, answers: {}, seconds: 3000, at: new Date(2026, 4, 20 - daysAgo, 0, 30).toISOString() })

test('a new learner gets new words and a first lesson, no mock test yet', () => {
  assert.deepEqual(kinds({}), ['new', 'lesson'])
  assert.equal(step({}, 'new')!.title, 'Học 20 từ mới')
  assert.match(step({}, 'new')!.note, /chia 2 phiên, mỗi phiên tối đa 10 từ/)
  assert.match(step({ goal: { ...goal, words: 10 } }, 'new')!.note, /một phiên là đủ/)
  assert.equal(step({ goal: { ...goal, words: 10 } }, 'new')!.title, 'Học 10 từ mới')
  assert.equal(step({}, 'lesson')!.to, '/lesson/reading-1')
})

test('overdue reviews replace new words and are capped at the daily amount', () => {
  const cards = Object.fromEntries(words.slice(0, 60).map((w) => [w.word, { box: 2, due: day(-9) }]))
  assert.deepEqual(kinds({ cards }), ['review', 'lesson'])
  assert.equal(step({ cards }, 'review')!.title, 'Ôn 20 từ đến hạn')
  for (const w of words.slice(0, 20)) cards[w.word] = review(cards[w.word], true, now)
  assert.equal(step({ cards }, 'review')!.done, true)
  assert.match(step({ cards }, 'review')!.note, /40 từ/)
})

test('studying ticks words off without moving the target', () => {
  const cards = Object.fromEntries(words.slice(0, 5).map((w) => [w.word, { box: 1, due: day(0) }]))
  assert.equal(step({ cards }, 'new')!.title, 'Học 15 từ mới')
  for (const w of words.slice(0, 12)) cards[w.word] = review(cards[w.word], true, now)
  assert.equal(step({ cards }, 'review')!.done, true)
  assert.equal(step({ cards }, 'new')!.title, 'Học 8 từ mới')
  for (const w of words.slice(12, 20)) cards[w.word] = review(undefined, true, now)
  assert.equal(step({ cards }, 'new')!.done, true)
})

test('a weak question type picks the lesson, but does not crowd out the other skills', () => {
  const weak = { types: { tfng: [2, 10], gap: [9, 10], mcq: [0, 2] } as Learner['types'] }
  assert.deepEqual(rankTypes(weak.types).map((t) => t.type), ['tfng', 'gap'], 'two answers are too few to judge')
  assert.match(step(weak, 'lesson')!.note, /True\/False\/Not Given.*2\/10/)
  assert.match(step(weak, 'lesson')!.to, /reading/)
  const results = { 'reading-1': { score: 2, total: 8, at: day(-1) } }
  assert.equal(step({ ...weak, results }, 'lesson')!.to, '/lesson/listening-1')
})

test('an exam next week brings a mock test every three days, but not on the last day', () => {
  const soon = { goal: { ...goal, date: day(7) } }
  assert.match(step(soon, 'exam')!.note, /Còn 7 ngày/)
  assert.equal(step({ ...soon, exams: [exam(2)] }, 'exam'), undefined)
  assert.equal(step({ ...soon, exams: [exam(3)] }, 'exam')!.to, '/exam/exam-listening', 'the other skill comes next')
  assert.equal(step({ goal: { ...goal, date: day(1) } }, 'exam'), undefined)
  assert.equal(step({ days: [day(-1)], exams: [exam(5)] }, 'exam'), undefined, 'weekly without a date')
  assert.ok(step({ days: [day(-1)], exams: [exam(7)] }, 'exam'))
})

test('unfinished work comes first, and finished work is ticked', () => {
  const attempts = { 'exam-reading': { answers: { 1: 'A', 2: ' ' }, flags: [], marks: [], secondsLeft: 601, section: 0, practice: false } }
  const drafts = { 'writing-1': 'My first words' }
  const open = plan({ attempts, drafts })
  assert.deepEqual(open.map((s) => s.kind), ['exam-attempt', 'draft', 'new', 'lesson'])
  assert.equal(open[0]!.note, 'Đã trả lời 1 câu, còn 11 phút')
  assert.equal(plan({ attempts: { 'exam-reading~2': attempts['exam-reading'] } })[0]!.en, 'reading, phần 2')
  const today = { score: 0, total: 0, at: day(0) }
  const done = { drafts, results: { 'writing-1': today }, exams: [exam(0)] }
  assert.equal(step(done, 'draft'), undefined)
  assert.equal(step(done, 'lesson')!.done, true)
  assert.equal(step(done, 'exam')!.done, true)
  assert.equal(step({ activity: { [day(0)]: { words: 0, questions: 5 } } }, 'lesson')!.done, false)
  assert.equal(step({ activity: { [day(0)]: { words: 0, questions: 8 } } }, 'lesson')!.done, true)
})

test('bands need enough data and prefer full exams', () => {
  const bands = (p: Partial<Learner>) => skillBands({ ...nobody, ...p }, lessons)
  assert.equal(bands({ results: { 'reading-1': { score: 8, total: 8, at: day(0) } } }).reading, null)
  const results = { 'reading-1': { score: 9, total: 12, at: day(0) }, 'reading-2': { score: 9, total: 12, at: day(0) } }
  assert.deepEqual(bands({ results }).reading, { band: 7, from: 'lessons', count: 24 })
  assert.deepEqual(bands({ results, exams: [exam(0, 'reading', 6), exam(1, 'reading', 6.5)] }).reading, { band: 6.5, from: 'exams', count: 2 })
})

test('one section of an exam gives no band and does not count as a mock test', () => {
  const part = { ...exam(0), id: 'exam-reading~1' }
  assert.equal(skillBands({ ...nobody, exams: [part] }, lessons).reading, null)
  assert.equal(step({ days: [day(-1)], exams: [part] }, 'exam')!.done, false)
})

test('days are counted by the calendar', () => {
  assert.equal(daysUntil(day(1), now), 1)
  assert.equal(daysUntil(day(-3), now), -3)
})
