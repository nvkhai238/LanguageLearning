import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'

const targets = { B1: 720, B2: 720, C1: 520, C2: 520 }
const parts = new Map(Object.entries({ noun: 'noun', verb: 'verb', adjective: 'adj', adverb: 'adv' }))
const cache = new URL('../../data/cache/kaikki/', import.meta.url)
const raw = new URL('../../data/raw/', import.meta.url)
const github = 'https://raw.githubusercontent.com/'
const profiles = github + 'openlanguageprofiles/olp-en-cefrj/master/'

async function download(url) {
  for (let attempt = 0; ; attempt++) {
    let response
    try {
      response = await fetch(url, {
        headers: { 'User-Agent': 'language-learning-data/1.0' },
        signal: AbortSignal.timeout(30000),
      })
      if (response.ok) return await response.text()
      await response.body?.cancel()
      if (response.status === 404) return ''
      throw new Error(`${response.status} ${url}`)
    } catch (error) {
      const status = response?.status
      if (attempt >= 5 || (status >= 400 && status < 500 && status !== 429)) throw error
      const retry = response?.headers.get('retry-after')
      const delay = Number(retry) * 1000 || Date.parse(retry) - Date.now() || 0
      await sleep(Math.max(delay, 1000 * 2 ** attempt))
    }
  }
}

const [cefr, advanced, frequency, webFrequency] = await Promise.all([
  download(profiles + 'cefrj-vocabulary-profile-1.5.csv'),
  download(profiles + 'octanove-vocabulary-profile-c1c2-1.0.csv'),
  download(github + 'hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt'),
  download('https://norvig.com/ngrams/count_1w.txt'),
])
const rankOf = (text) => new Map(text.trim().split(/\r?\n/).map((line, i) => [line.split(/\s/)[0], i + 1]))
const spoken = rankOf(frequency)
const written = rankOf(webFrequency)
assert(spoken.size > 49000 && written.size > 300000)
// Inflected forms rank high because of their verb or contraction ("haven" from "haven't"); the rest is slang.
const lowValue = new Set(`haven found trying removed means working hanging killing rolling packing marked turning leading burning naked sexy
  sexual rape darling hell moving fighting shooting expected fixed dated related remaining abandoned standing jersey pentagon adopted
  united weed guts toss bless goddess actress heroine damned crap sucker cunning beloved gorgeous stupid nasty dude buddy using used
  including based listed posted updated added given known made left lost done gone seen taken broken written driven hidden proven
  opening setting finding hearing crossing recording landing shed bothered dating bidding bout wicked corpse`.split(/\s+/))
const excluded = new Set()
const candidates = new Map()
for (const csv of [cefr, advanced]) {
  assert(csv.startsWith('headword,pos,CEFR'))
  for (const line of csv.split(/\r?\n/)) {
    const [word, pos, level] = line.split(',')
    if (level === 'A1' || level === 'A2') {
      for (const variant of word.toLowerCase().split('/')) excluded.add(variant.trim())
    }
    if (!/^[a-z]{4,}$/.test(word) || !parts.has(pos) || !Object.hasOwn(targets, level)) continue
    if (!candidates.has(word) || level < candidates.get(word).level) {
      candidates.set(word, { word, pos, level })
    }
  }
}
// Geometric mean of spoken and web rank, so neither film dialogue nor web jargon dominates.
const rank = ({ word }) => (spoken.get(word) ?? 60000) * (written.get(word) ?? 350000)
const ranked = [...candidates.values()].filter(x => !excluded.has(x.word) && !lowValue.has(x.word)).sort((a, b) => rank(a) - rank(b))

async function dictionary(word) {
  const file = new URL(word + '.jsonl', cache)
  let text
  try {
    text = await readFile(file, 'utf8')
    if (text) return text.trim().split('\n').map(JSON.parse)
  } catch (error) {
    if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error
  }
  text = await download(`https://kaikki.org/dictionary/English/meaning/${word[0]}/${word.slice(0, 2)}/${word}.jsonl`)
  if (!text) return []
  const entries = text.trim().split('\n').map(JSON.parse)
  await writeFile(file, text)
  return entries
}

await mkdir(cache, { recursive: true })
const skipTags = new Set([
  'obsolete', 'archaic', 'rare', 'dialectal', 'form-of', 'offensive', 'slur',
  'derogatory', 'vulgar', 'ethnic-slur', 'racist', 'no-gloss',
])
const blocked = /\b(?:gypsy|idiot|damn|prick|tramp|dumb|slob|ass|jizz|twat|slut|fag|whore\w*|fuck\w*|shit\w*|bitch\w*|bastard\w*|cunt\w*|nigg\w*|faggot\w*|asshole\w*)\b/i
function unique(items, limit) {
  const cleaned = items.map(item => item?.trim()).filter(Boolean)
  return [...new Set(cleaned)].slice(0, limit)
}
const american = sound => /en-us[-_]/i.test(sound.mp3_url) ||
  sound.tags?.some(tag => ['US', 'General-American', 'California'].includes(tag))

async function lookup(candidate) {
  const { word, pos } = candidate
  if (blocked.test(word)) return
  const entries = (await dictionary(word)).filter(d =>
    d.word === word && d.lang_code === 'en' && d.pos === parts.get(pos))
  const senses = entries.flatMap(d => d.senses ?? []).filter(s => !s.tags?.some(t => skipTags.has(t)))
  const glosses = unique(senses.map(s => s.glosses?.at(-1)).filter(g => g && !blocked.test(g)), 6)
  if (!glosses.length) return

  const sounds = entries.flatMap(d => d.sounds ?? [])
  const ipa = (sounds.find(s => american(s) && /^\/.+\/$/.test(s.ipa)) ?? sounds.find(s => s.ipa))?.ipa ?? ''
  const audio = sounds.filter(s => /^https:\/\/.+\.mp3$/i.test(s.mp3_url))
  const translations = entries.flatMap(d => d.translations ?? [])
    .filter(t => t.code === 'vi' || t.lang_code === 'vi')
  const examples = senses.flatMap(s => s.examples ?? [])
    .filter(e => e.type === 'example' || /^(?:199\d|20\d\d)\b/.test(e.ref))
    .sort((a, b) => Number(b.type === 'example') - Number(a.type === 'example'))
    .map(e => e.text?.trim())
    .filter(t => t && t.length < 160 && /^[A-Z].*[.!?]["”']?$/.test(t) &&
      !/[\[\]…]|\.{3}| \/ /.test(t) && !blocked.test(t))

  return {
    ...candidate, ipa, audio: (audio.find(american) ?? audio[0])?.mp3_url ?? null,
    glosses, examples: unique(examples, 3), viHints: unique(translations.map(t => t.word), 6),
  }
}

const records = []
let processed = 0
for (const [level, target] of Object.entries(targets)) {
  const queue = ranked.filter(x => x.level === level)
  const selected = []
  while (selected.length < target && queue.length) {
    // Keep frequency order even when downloads finish out of order.
    const batch = queue.splice(0, target - selected.length)
    const results = []
    let next = 0
    async function worker() {
      while (next < batch.length) {
        const index = next++
        results[index] = await lookup(batch[index])
        if (++processed % 200 === 0) console.log(`Checked ${processed} words`)
      }
    }
    await Promise.all(Array.from({ length: 8 }, worker))
    selected.push(...results.filter(Boolean))
  }
  console.log(level, selected.length)
  assert.equal(selected.length, target, `Insufficient entries for ${level}`)
  records.push(...selected)
}

assert.equal(new Set(records.map(r => r.word)).size, records.length)
for (const r of records) {
  assert(/^[a-z]{4,}$/.test(r.word) && !excluded.has(r.word) && parts.has(r.pos))
  assert(typeof r.ipa === 'string' && (r.audio === null || new URL(r.audio).protocol === 'https:'))
  assert(r.glosses.length && r.examples.every(t => t.length < 160))
  for (const [items, max] of [[r.glosses, 6], [r.examples, 3], [r.viHints, 6]]) {
    assert(items.length <= max && items.every(t => typeof t === 'string' && t.trim()))
    assert.equal(new Set(items).size, items.length)
  }
}
await mkdir(raw, { recursive: true })
await writeFile(new URL('vocab.json', raw), JSON.stringify(records, null, 2) + '\n')
for (const key of ['audio', 'ipa', 'viHints', 'examples']) {
  console.log(key, records.filter(r => r[key]?.length).length)
}
