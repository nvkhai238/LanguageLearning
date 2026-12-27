// Merges data/raw and data/generated into the static files the app serves from public/data.
// Usage: node scripts/data/build.mjs [--partial]   (--partial skips the minimum counts while content is still being generated)
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { examMeta, printedQuote, withCallouts } from './exams.mjs'
import { atlas, extrasInput, newWords, openExams, openSpeaking, openWriting, speakingLesson, writingLesson } from './open.mjs'
import { LEVELS, LISTENING_MIX, READING_MIX, checkExam, checkExtras, checkQuestions, checkSpeaking, checkSvg, checkWords, checkWriting } from './validate.mjs'

const MINIMUM = { words: 3900, lessons: 340 }
const MAX_THUMBS = 45e6
const GENERATED = 'data/generated'
const OPEN = 'data/open'
const OUT = 'public/data'
const MEDIA = 'public/media'
// The app reads public/data while this runs, so the new folder is built aside and swapped in.
const NEXT = 'data/cache/public-data'
const ATLAS = 'designfuchen/word-atlas/707b475535483e45dacb65643fb7a13e445ac693/public/atlas'
const ATLAS_AUDIO = `https://raw.githubusercontent.com/${ATLAS}/audio/us`
const THUMBS = 'data/cache/open/word-atlas/public/atlas/thumb'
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
const curated = read('data/raw/vocab.json')
const added = newWords(new Set(curated.map((w) => w.word)))
if (!partial && !added.length) errors.push('new words are not picked yet')
const raw = [...curated, ...added].filter((w) => !partial || cards.has(w.word))
report('vocab', checkWords([...cards.values()], raw))
const extras = new Map(generated('extras').flatMap(([, r]) => r.items).map((e) => [e.word, e]))
const offered = extrasInput(cards, raw).filter((w) => !partial || extras.has(w.word))
report('extras', checkExtras(offered.map((w) => extras.get(w.word) ?? { word: `missing ${w.word}`, collocations: [], family: [], synonyms: [] }), offered))
const source = atlas()
const isNew = new Set(added.map((w) => w.word))
const words = raw.filter((w) => cards.has(w.word)).map(({ word, pos, level, ipa, audio }) => {
  const { topic, def, vi, example, exampleVi } = cards.get(word)
  const { image, ...more } = extras.get(word) ?? {}
  return {
    word, pos, level, topic, ipa, audio: isNew.has(word) ? `${ATLAS_AUDIO}/${source.get(word).id}.mp3` : audio, def, vi, example, exampleVi,
    ...Object.fromEntries(['collocations', 'family', 'synonyms'].filter((k) => more[k]?.length).map((k) => [k, more[k]])),
    ...(image ? { image: `${source.get(word).id}.webp` } : {}),
  }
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
const made = (prefix) => new Map(generated(prefix).flatMap(([, r]) => r.items).map((i) => [i.id, i]))
for (const [prefix, sources, toLesson, check] of [['open-writing', openWriting(), writingLesson, checkWriting], ['open-speaking', openSpeaking(), speakingLesson, checkSpeaking]]) {
  const items = made(prefix)
  for (const item of sources) {
    if (!items.has(item.id)) { if (!partial) errors.push(`${prefix}: nothing generated for ${item.id}`); continue }
    const lesson = toLesson(item, items.get(item.id))
    report(lesson.id, check(lesson))
    lessons.push(lesson)
  }
}
for (const [file, r] of generated('trending')) for (const l of r.items) {
  report(file, checkSpeaking(l))
  lessons.push({ id: `speaking-now-${slug(l.title)}`, skill: 'speaking', minutes: 15, questionCount: 0, trending: true, ...l })
}
lessons.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))

const exams = openExams()
const explained = new Map(generated('exam').map(([id, r]) => [id, new Map(r.items.map((i) => [i.n, i.explanation]))]))
let noEvidence = 0
for (const exam of exams) {
  exam.sections.forEach((section, i) => {
    const vietnamese = explained.get(`exam-${exam.id}-${i + 1}`)
    for (const q of section.groups.flatMap((g) => g.questions)) {
      q.explanation = vietnamese?.get(q.n) ?? q.explanation
      if (!q.evidence && q.answers[0] !== 'NOT GIVEN') noEvidence++
    }
    if (!partial && !existsSync(join('public', section.audio ?? ''))) errors.push(`${exam.id}: no file ${section.audio}`)
  })
  report(exam.id, checkExam(exam, !partial))
}
const pictures = new Map([...new Set(exams.flatMap((e) => e.sections.flatMap((s) => s.groups.flatMap((g) => g.image?.src.split('/').pop() ?? []))))]
  .map((name) => [name, withCallouts(name, readFileSync(join(OPEN, 'svg', name), 'utf8'))]))
for (const [name, svg] of pictures) report(name, checkSvg(svg))

if (new Set(lessons.map((l) => l.id)).size !== lessons.length) errors.push('duplicate lesson ids')
if (!partial && words.length < MINIMUM.words) errors.push(`only ${words.length} words, need ${MINIMUM.words}`)
if (!partial && lessons.length < MINIMUM.lessons) errors.push(`only ${lessons.length} lessons, need ${MINIMUM.lessons}`)
const thumbs = words.flatMap((w) => w.image ?? []).map((name) => [join(MEDIA, 'words', name), join(THUMBS, name)].find(existsSync))
if (thumbs.some((t) => !t)) errors.push('some word pictures are neither in public/media/words nor in the cache: run npm run data:fetch')
else if (thumbs.reduce((n, t) => n + statSync(t).size, 0) > MAX_THUMBS) errors.push('word pictures take more than 45 MB')
if (errors.length) { console.error(errors.join('\n')); console.error(`${errors.length} problems, nothing written`); process.exit(1) }

rmSync(NEXT, { recursive: true, force: true })
for (const dir of ['lessons', 'exams']) mkdirSync(join(NEXT, dir), { recursive: true })
const write = (name, value) => writeFileSync(join(NEXT, name), JSON.stringify(value))
write('vocab.json', words)
write('lessons.json', lessons.map(({ id, skill, level, title, topic, minutes, questionCount, questions, task, genre, trending }) =>
  ({ id, skill, level, title, topic, minutes, questionCount, types: questions && [...new Set(questions.map((q) => q.type))], task, genre, trending })))
for (const l of lessons) write(`lessons/${l.id}.json`, l)
write('exams.json', exams.map(examMeta))
for (const e of exams) write(`exams/${e.id}.json`, e)
mkdirSync(join(MEDIA, 'exams'), { recursive: true })
for (const [name, svg] of pictures) writeFileSync(join(MEDIA, 'exams', name), svg)
mkdirSync(join(MEDIA, 'words'), { recursive: true })
const images = new Set(words.flatMap((w) => w.image ?? []))
for (const name of images) if (!existsSync(join(MEDIA, 'words', name))) copyFileSync(join(THUMBS, name), join(MEDIA, 'words', name))
for (const name of readdirSync(join(MEDIA, 'words'))) if (!images.has(name)) rmSync(join(MEDIA, 'words', name))
rmSync(`${NEXT}-old`, { recursive: true, force: true })
if (existsSync(OUT)) renameSync(OUT, `${NEXT}-old`)
renameSync(NEXT, OUT)
const count = (key, items) => Object.entries(Object.groupBy(items, (i) => i[key])).map(([k, v]) => `${k} ${v.length}`).join(', ')
console.log(`${words.length} words (${count('level', words)})\n${lessons.length} lessons (${count('skill', lessons)}; ${count('level', lessons)})`)
console.log(`${words.filter((w) => w.image).length} words with a picture, ${words.filter((w) => w.collocations).length} with collocations; ${lessons.filter((l) => l.trending).length} trending topics`)
console.log(`${exams.length} exams (${count('skill', exams)}), ${noEvidence} questions without a quotable line`)
