import type { Level, Word } from '../types.ts'
import { forgetFailures, loadWords } from './data.ts'
import { findLine, linesFrom, type Line } from './envi.ts'
import { baseForms, compared, findWord, searchWords } from './lookup.ts'

/** Meaning in Vietnamese, in English, or both, depending on the source. */
export type Sense = { pos: Word['pos']; vi: string; def: string; example: string }
export type Entry = { word: string; ipa: string; audio: string | null; senses: Sense[]; level?: Level | '' }

const POS = ['noun', 'verb', 'adjective', 'adverb'] as const
const PER_CLASS = 3
type Raw = {
  phonetics?: { text?: string; audio?: string }[]
  meanings?: { partOfSpeech?: string; definitions?: { definition?: string; example?: string }[] }[]
  sourceUrls?: string[]
}

/** Reads an answer of dictionaryapi.dev. Null when there is no usable definition. */
export function readEntry(word: string, raw: Raw[]): Entry | null {
  const senses = raw.flatMap((r) => r.meanings ?? []).flatMap((m) =>
    (m.definitions ?? []).filter((d) => d.definition).slice(0, PER_CLASS).map((d): Sense => ({ pos: POS.find((p) => p === m.partOfSpeech) ?? '', vi: '', def: d.definition!, example: d.example ?? '' })))
  if (!senses.length) return null
  const sounds = raw.flatMap((r) => r.phonetics ?? [])
  return {
    word, senses: senses.slice(0, 8),
    ipa: sounds.find((s) => s.text)?.text ?? '',
    audio: sounds.find((s) => s.audio?.startsWith('https://'))?.audio ?? null,
  }
}

/** The dictionary form behind an inflected one, such as "city" for "cities". Adjectives like "daunting" stand on their own. */
export function headword(token: string, raw: Raw[]): string {
  if (raw.some((r) => r.meanings?.some((m) => m.partOfSpeech === 'adjective' || m.partOfSpeech === 'adverb'))) return token
  const pages = raw.flatMap((r) => r.sourceUrls ?? []).map((u) => decodeURIComponent(u.split('/').at(-1)!)).filter((p) => p !== token)
  return baseForms(token).find((f) => pages.includes(f)) ?? pages[0] ?? token
}

async function ask(word: string): Promise<Raw[]> {
  const r = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, { signal: AbortSignal.timeout(10_000) })
  if (r.status === 404) return []
  if (!r.ok) throw new Error(`dictionary ${r.status}`)
  return r.json()
}

const cache = new Map<string, Promise<Entry | null>>()

/** Looks a word up online in Wiktionary data. Null when it is not there; rejects when the network fails. */
export function lookUpEnglish(token: string): Promise<Entry | null> {
  const key = token.toLowerCase().replaceAll('’', "'").replace(/'s?$/, '')
  let hit = cache.get(key)
  if (!hit) {
    hit = ask(key).then(async (raw) => {
      const base = headword(key, raw)
      const entry = (base !== key && readEntry(base, await ask(base))) || readEntry(key, raw)
      // "swimming" in a text is far more often the verb than the noun "a swim".
      return entry && base !== key && /(?:ing|ed)$/.test(key) ? { ...entry, senses: entry.senses.toSorted((a, b) => Number(b.pos === 'verb') - Number(a.pos === 'verb')) } : entry
    })
    hit.catch(() => cache.delete(key))
    cache.set(key, hit)
  }
  return hit
}

/** Forms to try for a word or phrase, exact first: "carried out" is under "carry out", "greenhouse gases" under "greenhouse gas". */
export function formsOf(text: string): string[] {
  const words = text.toLowerCase().replaceAll('’', "'").trim().split(/\s+/)
  if (words.length === 1) return [...baseForms(words[0]!), ...compared(words[0]!)]
  const [first, last] = [words[0]!, words.at(-1)!]
  return [...new Set([words.join(' '), ...baseForms(first).map((f) => [f, ...words.slice(1)].join(' ')), ...baseForms(last).map((f) => [...words.slice(0, -1), f].join(' '))])]
}

const toEntry = ([word, ipa, senses]: Extract<Line, { length: 3 }>): Entry => (
  { word, ipa, audio: null, senses: senses.map(([pos, vi, example]) => ({ pos: POS.find((p) => p === pos) ?? '', vi, def: '', example })) })

async function lookUpVietnamese(text: string): Promise<Entry | null> {
  for (const form of formsOf(text)) {
    let line = await findLine(form)
    if (line?.length === 2) line = await findLine(line[1])
    if (line?.length === 3) return toEntry(line)
  }
  return null
}

/**
 * Everything known about a word or phrase as it stands in a text: the site's own entry first, then the
 * English-Vietnamese dictionary, and Wiktionary only when both lack it.
 */
export async function lookUp(text: string): Promise<Entry | null> {
  const words = await loadWords().catch(() => { forgetFailures(); return [] })
  const listed = findWord(words, text)
  const open = await lookUpVietnamese(listed?.word ?? text).catch(() => { forgetFailures(); return null })
  if (!listed) return open ?? lookUpEnglish(text)
  const { word, ipa, audio, level, pos, vi, def, example } = listed
  return { word, ipa: ipa || (open?.ipa ?? ''), audio, level, senses: [{ pos, vi, def, example }, ...(open?.senses ?? [])] }
}

export type Suggestion = { word: string; vi: string }

/** Words for a search box, from English or Vietnamese input. The site's own words come first. */
export async function suggest(query: string): Promise<Suggestion[]> {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const [words, lines] = await Promise.all([
    loadWords().catch(() => []),
    // Accents mean Vietnamese input, which the English headwords cannot match.
    /^[a-z' -]+$/.test(q) ? linesFrom(q, 8).catch(() => []) : [],
  ])
  forgetFailures()
  const all = [...lines.filter((l) => l[0] === q), ...searchWords(words, q).slice(0, 5), ...lines]
    .map((o) => (Array.isArray(o) ? { word: o[0], vi: o.length === 3 ? o[2][0]![1] : `dạng khác của “${o[1]}”` } : { word: o.word, vi: o.vi }))
  return all.filter((s, i) => all.findIndex((o) => o.word === s.word) === i).slice(0, 8)
}
