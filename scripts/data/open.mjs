// Shapes the compact files in data/open for generate.mjs (prompts) and build.mjs (lessons), so that both see the same thing.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { listeningExam, readingExam } from './exams.mjs'
import { unlistedNumbers } from './validate.mjs'

const OPEN = 'data/open'
export const NEW_WORDS = 1500
const POS = { 'n.': 'noun', 'v.': 'verb', 'adj.': 'adjective', 'adv.': 'adverb' }

const read = (name) => JSON.parse(readFileSync(join(OPEN, name), 'utf8'))
const generated = (prefix) => readdirSync('data/generated').filter((f) => f.startsWith(prefix)).sort().flatMap((f) => JSON.parse(readFileSync(join('data/generated', f), 'utf8')).items)

const timing = (id) => (existsSync(join(OPEN, 'listening-timing', `${id}.json`)) ? read(`listening-timing/${id}.json`).starts : null)

/** Questions whose source wording left the key open to doubt, or that accepted an ungrammatical answer. */
const CORRECTIONS = [
  ['had a financial incentive to bury', 'had an incentive to bury'],
  ['a course that charges the same for everyone', 'a course that says outright that nobody can get a lower price'],
  ['has to be given back the same day', 'has to be given back when you leave'],
  ['Number of parking spaces since the extension', 'Number of standard parking spaces since the extension'],
  ['an activity moved because of the noise it makes', 'an activity moved after talks with people living nearby'],
  ['online before the delivery day', 'online before the van is loaded'],
  ['[["towels","towel"]]', '[["towels"]]'],
  ['[["address","email address"]]', '[["address"]]'],
  ['[["thursday","thursdays"]]', '[["thursday"]]'],
]

function readTests() {
  let text = JSON.stringify(read('exams.json'))
  for (const [from, to] of CORRECTIONS) {
    if (!text.includes(from)) throw new Error(`Correction no longer matches the source: ${from}`)
    text = text.replaceAll(from, to)
  }
  return JSON.parse(text)
}

export function openExams() {
  const { reading, listening } = readTests()
  const count = {}
  return [
    ...reading.map((t) => readingExam(t, (count[t.format] = (count[t.format] ?? 0) + 1) - 1)),
    ...listening.map((t, i) => listeningExam(t, i, timing)),
  ]
}

/** What Codex needs to explain each section; ids match data/generated/exam-<exam id>-<section>.json. */
export function explainSections() {
  const { reading, listening } = readTests()
  const notes = new Map([...reading.flatMap((t) => t.passages.flatMap((p) => p.question_groups.flatMap((g) => g.questions.map((q) => [`${p.id} ${q.number}`, [q.trap_note, q.distractors]])))),
    ...listening.flatMap((t) => t.scripts.flatMap((s) => s.questions.map((q) => [`${s.id} ${q.n}`, [q.distraction?.note, q.option_diagnosis?.map(({ key, why_wrong }) => ({ key, why_wrong }))]])))])
  const sources = [...reading.map((t) => t.passages), ...listening.map((t) => t.scripts)]
  return openExams().flatMap((exam, e) => exam.sections.map((section, i) => ({
    id: `exam-${exam.id}-${i + 1}`, exam,
    section: {
      title: section.title,
      text: section.paragraphs.map((p) => `${p.label ?? ''}: ${p.heading ? `${p.heading}. ` : ''}${p.text}`).join('\n'),
      questions: section.groups.flatMap((g) => g.questions.map((q, k) => ({
        n: q.n, type: g.type, prompt: q.prompt, ...(q.options ? { options: q.options } : g.options && k === 0 ? { sharedOptions: g.options } : {}),
        answers: q.answers, evidence: q.evidence, note: q.explanation, more: notes.get(`${sources[e][i].id} ${q.n}`),
      }))),
    },
  })))
}

const LEVEL = { 1: 'B1', 2: 'B2', 3: 'C1' }
const BAND = { B1: 6, B2: 7, C1: 8, C2: 9 }

/** Drops the source's own fields, such as version numbers, that the app does not draw. */
function plainChart(c) {
  if (!c) return null
  const { kind, title, unit, notes, x_axis, y_axis, series, rows, steps, snapshots, panels } = c
  return JSON.parse(JSON.stringify({ kind, title, unit, notes, x_axis, y_axis, series, rows, steps, snapshots, panels: panels?.map(plainChart) }))
}

export function openWriting() {
  return read('writing.json').map((w) => {
    const level = LEVEL[w.difficulty]
    const sample = w.model_answers.find((m) => m.band_target === BAND[level]).text
    const prompt = w.letter_bullets?.length ? w.prompt_text.replace(/(cover the three points below\.|In your letter,?[^\n]*)/, `$1\n\n${w.letter_bullets.map((b) => `- ${b}`).join('\n')}`) : w.prompt_text
    const chart = plainChart(w.chart_spec)
    return { id: w.id, level, task: w.task_type === 'task2' ? 'Task 2' : 'Task 1', genre: w.genre, prompt, chart, sample, plan: w.plan, collocations: w.collocations, unlistedFigures: chart ? unlistedNumbers(sample, chart) : [] }
  })
}

export function writingLesson(w, made) {
  const { title, topic, outline, phrases, fixes } = made
  return {
    id: `writing-${w.id.replace(/^wp_(core_)?/, '').replaceAll('_', '-')}`, skill: 'writing', level: w.level, title, topic, minutes: w.task === 'Task 1' ? 20 : 40, questionCount: 0,
    task: w.task, genre: w.genre, prompt: w.prompt, chart: w.chart, table: { caption: '', headers: [], rows: [] }, minWords: w.task === 'Task 1' ? 150 : 250,
    outline, phrases, sample: fixes.reduce((text, f) => text.replace(f.wrong, () => f.right), w.sample),
  }
}

export const openSpeaking = () => read('speaking.json')

export function speakingLesson(s, { topic, easier, phrases }) {
  const level = s.difficulty === 'core' ? (easier ? 'B1' : 'B2') : easier ? 'C1' : 'C2'
  const answer = s.model_answers.find((m) => m.band_target === BAND[level]) ?? s.model_answers.find((m) => m.band_target === 8)
  return {
    id: `speaking-${s.id.replace(/^set_/, '').replaceAll('_', '-')}`, skill: 'speaking', level, title: s.title, topic, minutes: 15, questionCount: 0,
    part1: s.part1.flatMap((p) => p.questions.slice(0, s.part1.length > 2 ? 3 : 4)), cue: s.cue_card.topic, cuePoints: s.cue_card.bullets, part3: s.part3, phrases, sample: answer.transcript,
  }
}

export const trendingTopics = () => read('speaking-topics.json').cueTopics

export const atlas = () => new Map(read('words.json').map((w) => [w.w.toLowerCase(), w]))

/** Word Atlas words that our list lacks and that have a usable first sense. */
export const newWordCandidates = (known) => [...atlas().values()].filter((w) => w.w === w.w.toLowerCase() && !w.w.includes('-') && !known.has(w.w) && w.cefr !== 'A1' && w.cefr !== 'A2' && POS[w.senses[0].pos])

/** The best-scored candidates in the shape of data/raw/vocab.json; empty until every candidate has a score. */
export function newWords(known) {
  const candidates = newWordCandidates(known)
  const score = new Map(generated('pick-').map((p) => [p.word, p.score]))
  if (!candidates.length || candidates.some((c) => !score.has(c.w))) return []
  const tie = (w) => createHash('sha1').update(w).digest('hex')
  return candidates.sort((a, b) => score.get(b.w) - score.get(a.w) || tie(a.w).localeCompare(tie(b.w))).slice(0, NEW_WORDS)
    .sort((a, b) => a.w.localeCompare(b.w))
    .map((c) => ({ word: c.w, pos: POS[c.senses[0].pos], level: c.cefr, ipa: c.ipa, audio: null, glosses: [c.senses[0].en], viHints: [] }))
}

/** Joins our finished cards with what Word Atlas has for them. */
export function extrasInput(cards, raw) {
  const source = atlas()
  return raw.filter((w) => cards.has(w.word) && source.has(w.word)).map(({ word, pos }) => {
    const { def, vi, example } = cards.get(word)
    const a = source.get(word)
    return { word, pos, def, vi, example, firstSense: `${a.senses[0].pos} ${a.senses[0].en}`, collocations: a.col, family: a.fam, synonyms: a.syn }
  })
}
