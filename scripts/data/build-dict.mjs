// Turns the open English-Vietnamese dictionary into small sorted files that the browser can search.
// Usage: npm run data:dict (downloads 49 MB into data/cache the first time)
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

const COMMIT = '7134a5617ec58561de8dc3f71baaa79d3a5c50cb'
const DB = 'data/cache/dictionary_en_vi.db'
// Not in public/data, which data:build replaces as a whole.
const OUT = 'public/dict'
const CHUNK = 80_000
const SENSES = 8

if (!existsSync(DB)) {
  const r = await fetch(`https://github.com/skypediacode/english-vietnamese-dictionary/raw/${COMMIT}/dictionary_en_vi.db`)
  if (!r.ok) throw new Error(`Download failed: ${r.status}`)
  mkdirSync('data/cache', { recursive: true })
  writeFileSync(DB, Buffer.from(await r.arrayBuffer()))
}

const POS = { N: 'noun', noun: 'noun', V: 'verb', verb: 'verb', A: 'adjective', adj: 'adjective', D: 'adverb', adv: 'adverb' }
// "Past of take" says nothing about the meaning; such an entry only points to its base word.
const FORM = /^(?:dạng|số nhiều|(?:thì |động từ )?quá khứ|phân từ|động tính từ|cấp so sánh|cấp hơn|ngôi thứ ba)[^;,]* của ([a-z-]+)\.?$/i

const db = new DatabaseSync(DB, { readOnly: true })
const rows = db.prepare(`SELECT w.word, d.pos, d.definition AS vi, wd.example, (SELECT ipa FROM pronunciations p WHERE p.word_id = w.id ORDER BY p.id LIMIT 1) AS ipa
  FROM words w JOIN word_definitions wd ON wd.word_id = w.id JOIN definitions d ON d.id = wd.definition_id ORDER BY w.id, wd.id`).all()

const entries = new Map()
const bases = new Map()
for (const { word, pos, vi, example, ipa } of rows) {
  const key = word.toLowerCase().trim()
  const form = vi.trim().match(FORM)
  if (form) { if (form[1].toLowerCase() !== key && !bases.has(key)) bases.set(key, form[1].toLowerCase()); continue }
  const entry = entries.get(key) ?? [key, ipa ?? '', []]
  if (entry[2].length < SENSES) entry[2].push([POS[pos] ?? '', vi.trim().replace(/\.$/, ''), example?.trim() ?? ''])
  entries.set(key, entry)
}
for (const [key, base] of bases) if (!entries.has(key) && entries.has(base)) entries.set(key, [key, base])

// Plain code-unit order, the one that < uses in the browser.
const sorted = [...entries.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1))
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
const index = []
let lines = []
let size = 0
const flush = () => {
  if (!lines.length) return
  writeFileSync(`${OUT}/${index.length}.json`, `[${lines.map((l) => l.text).join(',\n')}]\n`)
  index.push(lines[0].key)
  lines = []; size = 0
}
for (const entry of sorted) {
  const text = JSON.stringify(entry)
  if (size + text.length > CHUNK) flush()
  lines.push({ key: entry[0], text }); size += text.length
}
flush()
writeFileSync(`${OUT}/index.json`, `${JSON.stringify(index)}\n`)
writeFileSync(`${OUT}/LICENSE.txt`, `English-Vietnamese dictionary, https://github.com/skypediacode/english-vietnamese-dictionary, commit ${COMMIT}
Licence: CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/. The files in this folder are under the same licence.
Credit: Skypedia (skypediacode); minhqnd/dictionary; Wiktionary; vntk/dictionary; Ho Ngoc Duc's Vietnamese Dictionary Project; WikDict; open-dict-data.
Changes: split into sorted JSON files, at most ${SENSES} senses for each word, entries that only name an inflected form point to the base word.
`)
console.log(`${sorted.length} entries in ${index.length} files`)
