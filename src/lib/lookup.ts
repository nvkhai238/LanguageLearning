import { LEVELS, type Level, type Word } from '../types.ts'
import type { Card } from './srs.ts'

const undouble = (stem: string) => (/([b-df-hj-np-tv-z])\1$/.test(stem) ? [stem.slice(0, -1)] : [])
const clean = (token: string) => token.toLowerCase().replaceAll('’', "'").replace(/'s?$/, '')

/** A related word without its note, as in "loss (n.)". */
export const bare = (related: string) => related.replace(/\s*\(.*$/, '')

// Base word first, then its irregular forms.
const IRREGULAR = new Map(`be am is are was were been|have has had|do does did done|go goes went gone|become became|begin began begun|bend bent|bind bound|bite bit bitten|bleed bled|blow blew blown|break broke broken|breed bred
bring brought|build built|burn burnt|buy bought|catch caught|choose chose chosen|come came|creep crept|deal dealt|dig dug|draw drew drawn|dream dreamt|drink drank drunk|drive drove driven|eat ate eaten|fall fell fallen|feed fed
feel felt|fight fought|find found|flee fled|fly flew flown|forbid forbade forbidden|forget forgot forgotten|forgive forgave forgiven|freeze froze frozen|get got gotten|give gave given|grind ground|grow grew grown|hang hung
hear heard|hide hid hidden|hold held|keep kept|know knew known|lay laid|lead led|lean leant|learn learnt|leave left|lend lent|lie lay lain|light lit|lose lost|make made|mean meant|meet met|mistake mistook mistaken|overcome overcame
pay paid|ride rode ridden|ring rang rung|rise rose risen|run ran|say said|see saw seen|seek sought|sell sold|send sent|sew sewn|shake shook shaken|shine shone|shoot shot|show shown|shrink shrank shrunk|sing sang sung|sink sank sunk
sit sat|sleep slept|slide slid|speak spoke spoken|speed sped|spend spent|spin spun|spring sprang sprung|stand stood|steal stole stolen|stick stuck|strike struck stricken|strive strove striven|swear swore sworn|sweep swept|swell swollen
swim swam swum|swing swung|take took taken|teach taught|tear tore torn|tell told|think thought|throw threw thrown|undergo underwent undergone|understand understood|undertake undertook undertaken|wake woke woken|wear wore worn|weave wove woven
win won|withdraw withdrew withdrawn|withstand withstood|write wrote written|child children|man men|woman women|foot feet|tooth teeth|goose geese|mouse mice|person people|criterion criteria|phenomenon phenomena|bacterium bacteria
analysis analyses|crisis crises|hypothesis hypotheses|basis bases|thesis theses|good better best|bad worse worst|far further furthest farther`
  .split(/[|\n]/).flatMap((line) => { const [base, ...forms] = line.split(' '); return forms.map((f) => [f, base!] as const) }))

/** Dictionary forms an inflected word may come from, the word itself first. Guesses: check them against the word list. */
export function baseForms(token: string): string[] {
  const t = clean(token)
  const forms = [t]
  const base = IRREGULAR.get(t)
  if (base) forms.push(base)
  if (t.endsWith('ies')) forms.push(`${t.slice(0, -3)}y`, t.slice(0, -1))
  else if (t.endsWith('ves')) forms.push(t.slice(0, -1), `${t.slice(0, -3)}f`, `${t.slice(0, -3)}fe`)
  else if (/[^su]s$/.test(t)) forms.push(t.slice(0, -1), ...(t.endsWith('es') ? [t.slice(0, -2)] : []))
  const stem = t.match(/^(.*[aeiouy].*)(?:ed|ing)$/)?.[1]
  if (t.endsWith('ied')) forms.push(`${t.slice(0, -3)}y`, t.slice(0, -1))
  else if (stem) forms.push(stem, `${stem}e`, ...undouble(stem))
  if (/^[^aeiou]+ying$/.test(t)) forms.push(`${t.slice(0, -4)}ie`)
  return [...new Set(forms)]
}

/** Adjectives a comparative or superlative may come from. */
export function compared(token: string): string[] {
  const stem = clean(token).match(/^(.{2,})(?:er|est)$/)?.[1]
  // The only common word that looks like a comparative of another entry.
  if (!stem || stem === 'numb') return []
  return stem.endsWith('i') ? [`${stem.slice(0, -1)}y`] : [stem, `${stem}e`, ...undouble(stem)]
}

const canCompare = (w: Word) => w.pos === 'adjective' || w.pos === 'adverb'

export const isFormOf = (token: string, w: Word) => baseForms(token).includes(w.word) || (canCompare(w) && compared(token).includes(w.word))

/** The entry for a word as it stands in a text. */
export function findWord(words: Word[], token: string): Word | undefined {
  for (const form of baseForms(token)) {
    const hit = words.find((w) => w.word === form)
    if (hit) return hit
  }
  const forms = compared(token)
  return words.find((w) => canCompare(w) && forms.includes(w.word))
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')

/** Matching words, best first. Vietnamese typed without accents matches too. */
export function searchWords(words: Word[], query: string): Word[] {
  const q = query.trim().toLowerCase().normalize('NFC')
  if (!q) return words
  const plain = fold(q) === q
  const forms = baseForms(q)
  const rank = (w: Word) => {
    if (w.word === q) return 0
    if (forms.includes(w.word)) return 1
    const vi = plain ? fold(w.vi.toLowerCase()) : w.vi.toLowerCase().normalize('NFC')
    const senses = vi.split(/\s*[,;/]\s*/)
    if (senses.includes(q)) return 2
    if (w.word.startsWith(q)) return 3
    if (senses.some((s) => s.startsWith(q))) return 4
    if (` ${vi}`.includes(` ${q}`)) return 5
    if (w.word.includes(q)) return 6
    return vi.includes(q) ? 7 : 8
  }
  return words.map((w) => [rank(w), w] as const).filter(([r]) => r < 8).sort((a, b) => a[0] - b[0]).map(([, w]) => w)
}

/** The sentence around a position in a text. */
export function sentenceAt(text: string, at: number): string {
  const parts = [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)]
  return (parts.findLast((p) => p.index <= at)?.segment ?? text).trim()
}

/** Listed words in a text that are worth learning: from the given level up, not studied yet, hardest first. */
export function wordsIn(texts: string[], words: Word[], cards: Record<string, Card>, from: Level): { word: Word; context: string }[] {
  const byWord = new Map(words.map((w) => [w.word, w]))
  const found = new Map<Word, string>()
  for (const text of texts) {
    for (const { 0: token, index } of text.matchAll(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)) {
      const word = baseForms(token).map((f) => byWord.get(f)).find(Boolean)
      if (word?.level && !found.has(word) && !cards[word.word] && LEVELS.indexOf(word.level) >= LEVELS.indexOf(from)) found.set(word, sentenceAt(text, index))
    }
  }
  return [...found].map(([word, context]) => ({ word, context })).sort((a, b) => b.word.level.localeCompare(a.word.level))
}

/** The first sentence that has the word, in any form, or the phrase as written. Empty when there is none. */
export function contextIn(texts: string[], term: string): string {
  const wanted = term.toLowerCase()
  const phrase = wanted.includes(' ')
  for (const text of texts) {
    const at = phrase ? text.toLowerCase().indexOf(wanted) : [...text.matchAll(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)].find((m) => baseForms(m[0]).includes(wanted))?.index ?? -1
    if (at >= 0) return sentenceAt(text, at)
  }
  return ''
}
