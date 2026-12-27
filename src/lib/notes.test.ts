import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import type { Word } from '../types.ts'
import { formsOf, headword, readEntry } from './dictionary.ts'
import { chunkAt, type Line } from './envi.ts'
import { contextIn, findWord, wordsIn } from './lookup.ts'
import { planSession } from './quiz.ts'

const raw = (pages: string[], ...classes: string[]) => [{
  phonetics: [{ audio: '' }, { text: '/x/', audio: 'https://a.test/x.mp3' }],
  meanings: classes.map((partOfSpeech) => ({ partOfSpeech, definitions: [{ definition: `a ${partOfSpeech}` }] })),
  sourceUrls: pages.map((p) => `https://en.wiktionary.org/wiki/${p}`),
}]

test('an inflected word leads to its dictionary form, an adjective stays', () => {
  assert.equal(headword('cities', raw(['citie', 'cities', 'city'], 'noun')), 'city')
  assert.equal(headword('went', raw(['go', 'wend', 'went'], 'verb')), 'go')
  assert.equal(headword('daunting', raw(['daunt', 'daunting'], 'verb', 'adjective')), 'daunting')
  assert.equal(headword('glacier', raw(['glacier'], 'noun')), 'glacier')
})

test('an entry keeps sound and senses, and nothing usable gives null', () => {
  assert.deepEqual(readEntry('x', raw(['x'], 'noun', 'conjunction')), {
    word: 'x', ipa: '/x/', audio: 'https://a.test/x.mp3',
    senses: [{ pos: 'noun', vi: '', def: 'a noun', example: '' }, { pos: '', vi: '', def: 'a conjunction', example: '' }],
  })
  assert.equal(readEntry('x', []), null)
})

test('a noted word is only asked about in ways its fields allow', () => {
  const bare: Word = { word: 'moraine', pos: 'noun', level: '', topic: 'General', ipa: '', audio: null, def: 'rocks left by ice', vi: '', example: '', exampleVi: '' }
  assert.deepEqual([...new Set(planSession([bare], {}, 'mix').map((s) => s.kind))], ['intro', 'word'])
  assert.ok(planSession([{ ...bare, def: '', vi: 'băng tích' }], {}, 'mix').every((s) => s.kind !== 'word' && s.kind !== 'gap'))
})

test('phrases and irregular forms lead to their entries', () => {
  assert.ok(formsOf('carried out').includes('carry out'))
  assert.ok(formsOf('Greenhouse gases').includes('greenhouse gas'))
  assert.ok(formsOf('written').includes('write'))
  assert.equal(formsOf('left')[0], 'left')
  assert.ok(formsOf('easier').includes('easy'))
  assert.equal(findWord([{ word: 'undertake' } as Word], 'undertook')?.word, 'undertake')
})

test('every dictionary entry is in the file the search opens for it', () => {
  const read = (name: string) => JSON.parse(readFileSync(new URL(`../../public/dict/${name}`, import.meta.url), 'utf8'))
  const starts: string[] = read('index.json')
  assert.equal(readdirSync(new URL('../../public/dict', import.meta.url)).filter((f) => /^\d+\.json$/.test(f)).length, starts.length)
  for (const at of starts.keys()) for (const [word] of read(`${at}.json`) as Line[]) assert.equal(chunkAt(starts, word), at, word)
  assert.equal(chunkAt(starts, ''), 0)
})

test('suggested words are new, hard enough and come with their sentence', () => {
  const word = (w: string, level: Word['level']) => ({ word: w, level, pos: 'verb' }) as Word
  const words = [word('go', 'B1'), word('thrive', 'C1'), word('adapt', 'B2'), word('decline', 'B2')]
  assert.deepEqual(wordsIn(['They go. Plants adapted fast and thrive. Sales decline.'], words, { decline: { box: 1, due: '2026-01-01' } }, 'B2').map((f) => [f.word.word, f.context]),
    [['thrive', 'Plants adapted fast and thrive.'], ['adapt', 'Plants adapted fast and thrive.']])
})

test('a searched word brings the sentence it has in the text', () => {
  const texts = ['Nothing here.', 'It rained. Cities grew fast. They carry out tests.']
  assert.equal(contextIn(texts, 'city'), 'Cities grew fast.')
  assert.equal(contextIn(texts, 'carry out'), 'They carry out tests.')
  assert.equal(contextIn(texts, 'glacier'), '')
})
