import assert from 'node:assert/strict'
import test from 'node:test'
import type { Exam, ExamQuestion, Mark, QuestionGroup } from '../types.ts'
import { addMark, gradeExam, inkPieces, isRight, listeningLeft, parseGaps, parseId, pickPart, weakestType } from './exam.ts'
import { examBand } from './grade.ts'

const q = (n: number, answers: string[], prompt = 'x {{gap}}'): ExamQuestion => ({ n, prompt, options: null, answers, evidence: '', explanation: '' })
const group = (type: QuestionGroup['type'], questions: ExamQuestion[], options: QuestionGroup['options'] = null): QuestionGroup => ({ type, instruction: '', options, layout: null, image: null, questions })
const mark = (start: number, end: number, note = '', paragraph = 0): Mark => ({ section: 0, paragraph, start, end, note })

test('gaps are parsed with their numbers', () => {
  assert.deepEqual(parseGaps('about {{20}} people'), ['about ', 20, ' people'])
  assert.deepEqual(parseGaps('{{7}}{{8}}'), [7, 8])
  assert.deepEqual(parseGaps('a {{gap}}', 5), ['a ', 5])
  assert.deepEqual(parseGaps('no gap'), ['no gap'])
})

test('answers are lenient on commas, case and times, not on articles, plurals or decimals', () => {
  for (const [accepted, given] of [['1,500', '1500'], ['4000', '4,000'], ['9.30', '9:30'], ['Not Given', 'not given'], ['well-known', ' Well known ']] as const) assert.ok(isRight(q(1, [accepted]), given), given)
  for (const [accepted, given] of [['river', 'the river'], ['the river', 'river'], ['sites', 'site'], ['3.5', '35'], ['x', ''], ['x', undefined]] as const) assert.ok(!isRight(q(1, [accepted]), given), given)
})

test('each paper has its own band table', () => {
  const band = (skill: 'reading' | 'listening', format: 'academic' | 'general', n: number, total = 40) => examBand({ skill, format }, n, total)
  assert.deepEqual([40, 35, 32, 30, 26, 23, 16, 0].map((n) => band('listening', 'general', n)), [9, 8, 7.5, 7, 6.5, 6, 5, 0])
  assert.deepEqual([39, 35, 32, 30, 26, 23, 15].map((n) => band('reading', 'academic', n)), [9, 8, 7, 7, 6, 6, 5])
  assert.deepEqual([40, 39, 34, 30, 23, 15].map((n) => band('reading', 'general', n)), [9, 8.5, 7, 6, 5, 4])
  assert.equal(band('reading', 'academic', 13, 13), 9)
})

test('grading files type stats and wrong answers with readable choices', () => {
  const exam: Exam = { id: 'r1', skill: 'reading', format: 'academic', title: 'T', minutes: 60, sections: [
    { title: 'S1', paragraphs: [], audio: null, groups: [group('note_completion', [q(1, ['temperature']), q(2, ['sites'])])] },
    { title: 'S2', paragraphs: [], audio: null, groups: [group('matching_features', [q(3, ['B'], 'He said.')], [{ key: 'A', text: 'Ann' }, { key: 'B', text: 'Bo' }]), group('true_false_not_given', [q(4, ['TRUE'])])] },
  ] }
  const { result, wrong } = gradeExam(exam, 'r1', { 1: 'Temperature', 3: 'A', 4: 'TRUE' }, 90)
  assert.deepEqual([result.score, result.total, result.types], [2, 4, { note_completion: [1, 2], matching_features: [0, 1], true_false_not_given: [1, 1] }])
  assert.deepEqual(wrong.map((w) => [w.n, w.given, w.answers, w.prompt]), [[2, '', ['sites'], 'x ____'], [3, 'A. Ann', ['B. Bo'], 'He said.']])
  assert.deepEqual(wrong[1]!.options, ['A. Ann', 'B. Bo'])
  assert.equal(weakestType(result.types), 'matching_features')
  assert.equal(weakestType({ a: [2, 2] }), null)
  assert.deepEqual([pickPart(exam, 2)!.sections.length, pickPart(exam, 2)!.minutes, pickPart(exam, 3)], [1, 30, null])
})

test('a section id carries its number', () => {
  assert.deepEqual(parseId('rt_academic_1'), ['rt_academic_1', 0])
  assert.deepEqual(parseId('rt_academic_1~3'), ['rt_academic_1', 3])
})

test('overlapping highlights join and keep notes, others stay', () => {
  const marks = [mark(0, 5, 'a'), mark(8, 12, 'b'), mark(20, 25), mark(0, 30, '', 1)]
  assert.deepEqual(addMark(marks, mark(4, 9)), [mark(20, 25), mark(0, 30, '', 1), mark(0, 12, 'a\nb')])
  assert.equal(addMark([mark(0, 5)], mark(5, 8)).length, 2)
})

test('text is cut at highlights and evidence without losing a letter', () => {
  const pieces = inkPieces('abcdefghij', [mark(2, 5)], 'defg')
  assert.deepEqual(pieces.map((p) => [p.text, Boolean(p.mark), p.evidence]), [['ab', false, false], ['c', true, false], ['de', true, true], ['fg', false, true], ['hij', false, false]])
  assert.deepEqual(inkPieces('abc', [], 'zzz').map((p) => p.text), ['abc'])
  assert.equal(inkPieces('abc', [mark(1, 99)]).map((p) => p.text).join(''), 'abc')
})

test('listening time is the rest of the audio plus two minutes', () => {
  assert.equal(listeningLeft([100, 200], [0, 40]), 380)
  assert.equal(listeningLeft([100, 200], [2, 0]), 120)
})
