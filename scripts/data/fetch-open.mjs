import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const cache = new URL('../../data/cache/open/', import.meta.url)
const output = new URL('../../data/open/', import.meta.url)
const ielts = 'Luxshan2000/ielts-prep/b0987410f4510d67447daf81fad18f8d31e13c08'
const atlas = 'designfuchen/word-atlas/707b475535483e45dacb65643fb7a13e445ac693'
let downloaded = 0

async function download(repo, path) {
  const file = new URL(repo.split('/')[1] + '/' + path, cache)
  if (existsSync(file)) return file
  const url = `https://raw.githubusercontent.com/${repo}/${path}`
  await mkdir(new URL('.', file), { recursive: true })
  let data
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': 'language-learning-data/1.0' },
        redirect: 'manual', signal: AbortSignal.timeout(30000),
      })
      if (response.status !== 200) {
        await response.body?.cancel()
        throw new Error(`HTTP ${response.status}`)
      }
      data = await response.bytes()
      break
    } catch (error) {
      if (attempt >= 3) throw new Error(`${url}: ${error.message}`, { cause: error })
      await sleep(1000 * 2 ** attempt)
    }
  }
  const tmp = new URL(file.href + '.tmp')
  await writeFile(tmp, data)
  await rename(tmp, file)
  downloaded++
  return file
}

async function records(name) {
  const file = await download(ielts, `content/core-en/data/${name}.jsonl`)
  return (await readFile(file, 'utf8')).trim().split('\n').map(JSON.parse)
}

function lookup(kind, rows) {
  const index = new Map(rows.map(row => [row.id, row]))
  return id => {
    assert(index.has(id), `Missing ${kind} ${id}`)
    return index.get(id)
  }
}

const [readingTests, passages, listeningTests, scripts, prompts, cards, sets, dictionary] = await Promise.all([
  records('reading_tests'), records('reading_passages'), records('listening_tests'), records('listening_scripts'),
  records('writing_prompts'), records('speaking_cards'), records('card_sets'), download(atlas, 'data/word-atlas.json'),
])
const passage = lookup('passage', passages)
const script = lookup('script', scripts)
const card = lookup('card', cards)
const images = new Set()

function readingPassage(id) {
  const { title, topic, texts, question_groups } = passage(id).passage_json
  return {
    id, title, topic, texts,
    question_groups: question_groups.map(({ id, type, instructions_extra, word_limit, allow_reuse, options, layout, questions }) => {
      if (layout?.image) images.add(layout.image)
      return {
        id, type, instructions_extra, word_limit, allow_reuse, options, layout,
        questions: questions.map(({ number, prompt, options, answers, evidence_quote, explanation, trap_note, teaching }) => ({
          number, prompt, options, answers, evidence_quote, explanation, trap_note,
          distractors: teaching.distractors?.map(({ key, why_wrong }) => ({ key, why_wrong })) ?? null,
        })),
      }
    }),
  }
}

function listeningScript(id) {
  const { title, scenario, speakers, lines, groups, questions } = script(id).script_json
  return {
    id, title, scenario,
    speakers: speakers.map(({ id, name }) => ({ id, name })),
    lines: lines.map(({ speaker, text }) => ({ speaker, text })),
    groups: groups.map(({ type, instruction, questions }) => ({ type, instruction, questions })),
    questions: questions.map(({ n, prompt, options, answers, cue_line_index, asset, explanation, teaching }) => {
      if (asset) images.add(asset.src)
      const { answer_quote, distraction, option_diagnosis } = teaching
      return { n, prompt, options, answers, cue_line_index, asset, explanation, answer_quote, distraction, option_diagnosis }
    }),
  }
}

const reading = readingTests.map(({ id, format, title, p1_id, p2_id, p3_id }) => ({
  id, format, title, passages: [p1_id, p2_id, p3_id].map(readingPassage),
}))
const listening = listeningTests.map(({ id, title, p1_id, p2_id, p3_id, p4_id }) => ({
  id, title, scripts: [p1_id, p2_id, p3_id, p4_id].map(listeningScript),
}))

const writing = prompts.map(({ id, task_type, genre, topic_id, difficulty, prompt_text, chart_spec, letter_bullets, teaching_json }) => {
  const { plan, collocations, overview_brief, essay_brief, letter_brief, model_answers } = teaching_json
  return {
    id, task_type, genre, topic_id, difficulty, prompt_text, chart_spec, letter_bullets,
    plan: plan.lines, collocations: collocations.map(c => c.chunk),
    brief: overview_brief ?? essay_brief ?? letter_brief,
    model_answers: model_answers.map(({ band_target, text }) => ({ band_target, text })),
  }
})

const speaking = sets.map(({ id, title, topic_id, payload_json }) => {
  const { difficulty, part1_card_ids, part2_card_id, part3_card_id, vocabulary } = payload_json
  const { cue_card, teaching } = card(part2_card_id).payload_json
  const { part3_themes } = card(part3_card_id).payload_json
  return {
    id, title, topic_id, difficulty,
    part1: part1_card_ids.map(id => {
      const { topic, questions } = card(id).payload_json
      return { topic, questions }
    }),
    cue_card, part3: part3_themes.flatMap(theme => theme.questions),
    vocabulary: vocabulary.map(({ item, meaning }) => ({ item, meaning })),
    model_answers: teaching.model_answers.map(({ band_target, transcript }) => ({ band_target, transcript })),
  }
})

const vocab = JSON.parse(await readFile(new URL('../raw/vocab.json', output), 'utf8'))
const known = new Set(vocab.map(row => row.word.toLowerCase()))
const words = JSON.parse(await readFile(dictionary, 'utf8'))
  .filter(({ w, cefr }) => /^[a-z][a-z-]*$/i.test(w) && (known.has(w.toLowerCase()) || ['B1', 'B2', 'C1', 'C2'].includes(cefr)))
  .map(({ w, id, us, cefr, topic, senses, col, fam, syn }) => ({
    w, id, ipa: us, cefr, topic, senses: senses.map(({ pos, en }) => ({ pos, en })),
    col: col.map(value => value.split('｜')[0].trim()), fam, syn,
  }))

await mkdir(new URL('svg/', output), { recursive: true })
await Promise.all([...images].map(async path => {
  assert(/^media\/[\w/-]+\.svg$/.test(path), `Missing or invalid SVG path: ${path}`)
  const file = await download(ielts, 'content/core-en/' + path)
  await copyFile(file, new URL('svg/' + basename(path), output))
}))

let next = 0
async function worker() {
  while (next < words.length) {
    const { id } = words[next++]
    await download(atlas, `public/atlas/thumb/${id}.webp`)
  }
}
await Promise.all(Array.from({ length: 16 }, worker))

const array = rows => '[\n' + rows.map(row => JSON.stringify(row)).join(',\n') + '\n]'
await writeFile(new URL('exams.json', output), `{"reading":${array(reading)},"listening":${array(listening)}}\n`)
for (const [name, rows] of Object.entries({ writing, speaking, words })) {
  await writeFile(new URL(name + '.json', output), array(rows) + '\n')
}
console.log('Downloaded', downloaded)
console.log('exams.json', reading.length, 'reading', listening.length, 'listening')
console.log('writing.json', writing.length)
console.log('speaking.json', speaking.length)
console.log('words.json', words.length)
console.log('svg', images.size)
