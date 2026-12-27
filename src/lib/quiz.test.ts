import assert from 'node:assert/strict'
import test from 'node:test'
import type { Word } from '../types.ts'
import { findWord, searchWords } from './lookup.ts'
import { advance, blank, isSpelled, makeOptions, overlaps, planSession } from './quiz.ts'

const w = (word: string, more: Partial<Word> = {}): Word => ({ word, pos: 'noun', level: 'B1', topic: 'General', ipa: '', audio: null, def: '', vi: word, example: `A ${word} here.`, exampleVi: '', ...more })
const names = (list: Word[]) => list.map((x) => x.word)

test('inflected forms lead to their entry, and lookalikes do not', () => {
  const words = [w('study'), w('stop'), w('make'), w('die'), w('wolf'), w('box'), w('happy', { pos: 'adjective' }), w('big', { pos: 'adjective' }), w('late', { pos: 'adjective' }), w('corn'), w('discuss'), w('miss')]
  const cases = { studies: 'study', Studied: 'study', stopping: 'stop', stopped: 'stop', making: 'make', dying: 'die', died: 'die', wolves: 'wolf', boxes: 'box', happiest: 'happy', bigger: 'big', later: 'late', "wolf's": 'wolf', missed: 'miss', discuss: 'discuss' }
  for (const [token, base] of Object.entries(cases)) assert.equal(findWord(words, token)?.word, base, token)
  for (const token of ['corner', 'thing', 'red', 'bus']) assert.equal(findWord(words, token), undefined, token)
})

test('search puts the best match first and accepts Vietnamese without accents', () => {
  const words = [w('department', { vi: 'phòng ban' }), w('partly', { vi: 'một phần' }), w('part', { vi: 'phần' }), w('environment', { vi: 'môi trường' })]
  assert.deepEqual(names(searchWords(words, 'part')), ['part', 'partly', 'department'])
  assert.deepEqual(names(searchWords(words, 'phần')), ['part', 'partly'])
  assert.deepEqual(names(searchWords(words, 'moi truong')), ['environment'])
  assert.deepEqual(searchWords(words, 'zzz'), [])
})

test('the gap hides inflected forms but keeps the first letter', () => {
  assert.equal(blank('Two cells formed a cell.', w('cell')), 'Two c____ formed a c___.')
  assert.ok(isSpelled(' Cells ', ['cells', 'cell']))
  assert.ok(!isSpelled('', ['cell']))
})

test('new words are shown before they are recalled twice; known words go straight to one exercise', () => {
  const words = Array.from({ length: 30 }, (_, i) => w(`word${String.fromCharCode(97 + i)}`))
  const cards = { [words[0]!.word]: { box: 2, due: '2020-01-01' }, [words[1]!.word]: { box: 0, due: '2020-01-01' } }
  const steps = planSession(words, cards, 'mix')
  const kinds = (x: Word) => steps.filter((s) => s.word === x).map((s) => s.kind)
  assert.equal(kinds(words[0]!).length, 1)
  assert.notEqual(kinds(words[0]!)[0], 'intro')
  assert.equal(kinds(words[1]!)[0], 'intro', 'a word added from a text has never been shown')
  assert.equal(kinds(words[1]!).length, 3)
  assert.equal(steps.filter((s) => s.kind === 'intro').length, 10)
  assert.deepEqual(new Set(planSession(words, cards, 'spell').map((s) => s.kind)), new Set(['spell', 'intro']))
  assert.equal(planSession(words, cards, 'flip').length, 20)
})

test('a missed step comes back later and is never lost', () => {
  const queue = planSession(Array.from({ length: 6 }, (_, i) => w(`w${i}`)), {}, 'mix')
  const after = advance(queue, false)
  assert.equal(after.length, queue.length)
  assert.equal(after[3], queue[0])
  assert.deepEqual(advance(queue.slice(0, 1), false), queue.slice(0, 1))
  assert.equal(advance(queue, true).length, queue.length - 1)
})

test('options share the word class and never overlap in meaning', () => {
  const big = w('big', { pos: 'adjective', vi: 'to, lớn', synonyms: ['huge'] })
  const others = [
    w('huge', { pos: 'adjective', vi: 'khổng lồ' }), w('large', { pos: 'adjective', vi: 'rộng lớn' }), w('run', { pos: 'verb', vi: 'chạy' }), w('arcane', { pos: 'adjective', vi: 'bí hiểm', level: 'C2' }),
    w('red', { pos: 'adjective', vi: 'đỏ' }), w('sad', { pos: 'adjective', vi: 'buồn' }), w('wet', { pos: 'adjective', vi: 'ướt', level: 'B2' }),
  ]
  assert.ok(overlaps(big, others[0]!) && overlaps(big, others[1]!))
  for (let i = 0; i < 20; i++) assert.deepEqual(names(makeOptions(big, [big, ...others])).sort(), ['big', 'red', 'sad', 'wet'])
})
