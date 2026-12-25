// Merges data/raw and data/generated into the static files the app serves from public/data.
// Usage: node scripts/data/build.mjs [--partial]   (--partial skips the minimum counts while content is still being generated)
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { LEVELS, LISTENING_MIX, READING_MIX, checkQuestions, checkSpeaking, checkWords, checkWriting } from './validate.mjs'

const MINIMUM = { words: 2000, lessons: 100 }
const GENERATED = 'data/generated'
const OUT = 'public/data'
const partial = process.argv.includes('--partial')
const errors = []

const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const generated = (prefix) => readdirSync(GENERATED).filter((f) => f.startsWith(`${prefix}-`) && f.endsWith('.json')).sort().map((f) => [f.slice(0, -5), read(join(GENERATED, f))])
const rawArticles = existsSync('data/raw/articles.json') ? read('data/raw/articles.json') : []
const articles = new Map(rawArticles.map((a) => [a.id, a]))
const report = (id, found) => errors.push(...found.map((e) => `${id}: ${e}`))
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)

/** Stable pseudo-random order, so the correct option is not always in the position the model favours. */
const shuffled = (items, seed) => {
  const key = (s) => createHash('sha1').update(seed + s).digest('hex')
  return [...items].sort((a, b) => key(a).localeCompare(key(b)))
}

/** Returns the quote exactly as printed in the text, because the app highlights it by exact match. */
function printedQuote(paragraphs, quote) {
  if (!quote.trim()) return ''
  const pattern = quote.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['‘’]/g, "['‘’]").replace(/["“”]/g, '["“”]').replace(/[-–—]/g, '[-–—]').replace(/\s+/g, '\\s+')
  const regex = new RegExp(pattern, 'i')
  return paragraphs.map((p) => regex.exec(p)?.[0]).find(Boolean) ?? ''
}

function textLesson(id, skill, article, level, topic, title, paragraphs, questions) {
  const minutes = skill === 'listening' ? 12 : { B1: 12, B2: 15, C1: 20, C2: 20 }[level]
  return {
    id, skill, level, title, topic, minutes, questionCount: questions.length, paragraphs,
    audio: article.audioUrl ?? null,
    source: { name: article.sourceName, title: article.title, url: article.sourceUrl, license: article.license },
    questions: questions.map((q) => {
      const evidence = printedQuote(paragraphs, q.evidence)
      if (q.evidence.trim() && !evidence) errors.push(`${id}: cannot locate evidence "${q.evidence.slice(0, 60)}"`)
      const options = q.type === 'mcq' || q.type === 'heading' ? shuffled(q.options, id) : q.options
      return { type: q.type, prompt: q.prompt, options, answer: q.answer, evidence, explanation: q.explanation }
    }),
  }
}

const cards = new Map(generated('vocab').flatMap(([, r]) => r.items).map((c) => [c.word, c]))
const raw = read('data/raw/vocab.json').filter((w) => !partial || cards.has(w.word))
report('vocab', checkWords([...cards.values()], raw))
const words = raw.filter((w) => cards.has(w.word)).map(({ word, pos, level, ipa, audio }) => {
  const { topic, def, vi, example, exampleVi } = cards.get(word)
  return { word, pos, level, topic, ipa, audio, def, vi, example, exampleVi }
})

const lessons = []
for (const [id, r] of generated('reading')) {
  const article = articles.get(id.slice('reading-'.length))
  if (!article) { errors.push(`${id}: no raw article`); continue }
  report(id, checkQuestions(r.paragraphs, r.questions, READING_MIX[r.level]))
  lessons.push(textLesson(id, 'reading', article, r.level, r.topic, r.title, r.paragraphs, r.questions))
}
for (const [id, r] of generated('listening')) {
  const article = articles.get(id.slice('listening-'.length))
  if (!article) { errors.push(`${id}: no raw article`); continue }
  const paragraphs = article.text.split(/\n+/).map((p) => p.trim()).filter(Boolean)
  report(id, checkQuestions(paragraphs, r.questions, LISTENING_MIX))
  lessons.push(textLesson(id, 'listening', article, r.level, r.topic, article.title, paragraphs, r.questions))
}
for (const [file, r] of generated('writing')) for (const l of r.items) {
  report(file, checkWriting(l))
  lessons.push({ id: `writing-${slug(l.title)}`, skill: 'writing', minutes: l.task === 'Task 1' ? 20 : 40, questionCount: 0, ...l })
}
for (const [file, r] of generated('speaking')) for (const l of r.items) {
  report(file, checkSpeaking(l))
  lessons.push({ id: `speaking-${slug(l.title)}`, skill: 'speaking', minutes: 15, questionCount: 0, ...l })
}
lessons.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))

if (new Set(lessons.map((l) => l.id)).size !== lessons.length) errors.push('duplicate lesson ids')
if (!partial && words.length < MINIMUM.words) errors.push(`only ${words.length} words, need ${MINIMUM.words}`)
if (!partial && lessons.length < MINIMUM.lessons) errors.push(`only ${lessons.length} lessons, need ${MINIMUM.lessons}`)
if (errors.length) { console.error(errors.join('\n')); console.error(`${errors.length} problems, nothing written`); process.exit(1) }

// public/data holds only files this script writes.
rmSync(OUT, { recursive: true, force: true })
mkdirSync(join(OUT, 'lessons'), { recursive: true })
writeFileSync(join(OUT, 'vocab.json'), JSON.stringify(words))
writeFileSync(join(OUT, 'lessons.json'), JSON.stringify(lessons.map(({ id, skill, level, title, topic, minutes, questionCount }) => ({ id, skill, level, title, topic, minutes, questionCount }))))
for (const l of lessons) writeFileSync(join(OUT, 'lessons', `${l.id}.json`), JSON.stringify(l))
const count = (key, items) => Object.entries(Object.groupBy(items, (i) => i[key])).map(([k, v]) => `${k} ${v.length}`).join(', ')
console.log(`${words.length} words (${count('level', words)})\n${lessons.length} lessons (${count('skill', lessons)}; ${count('level', lessons)})`)
