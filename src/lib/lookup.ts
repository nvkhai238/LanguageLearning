import type { Word } from '../types.ts'

const undouble = (stem: string) => (/([b-df-hj-np-tv-z])\1$/.test(stem) ? [stem.slice(0, -1)] : [])
const clean = (token: string) => token.toLowerCase().replaceAll('’', "'").replace(/'s?$/, '')

/** A related word without its note, as in "loss (n.)". */
export const bare = (related: string) => related.replace(/\s*\(.*$/, '')

/** Dictionary forms an inflected word may come from, the word itself first. Guesses: check them against the word list. */
export function baseForms(token: string): string[] {
  const t = clean(token)
  const forms = [t]
  if (t.endsWith('ies')) forms.push(`${t.slice(0, -3)}y`, t.slice(0, -1))
  else if (t.endsWith('ves')) forms.push(t.slice(0, -1), `${t.slice(0, -3)}f`, `${t.slice(0, -3)}fe`)
  else if (/[^su]s$/.test(t)) forms.push(t.slice(0, -1), ...(t.endsWith('es') ? [t.slice(0, -2)] : []))
  const stem = t.match(/^(.*[aeiouy].*)(?:ed|ing)$/)?.[1]
  if (t.endsWith('ied')) forms.push(`${t.slice(0, -3)}y`, t.slice(0, -1))
  else if (stem) forms.push(stem, `${stem}e`, ...undouble(stem))
  if (/^[^aeiou]+ying$/.test(t)) forms.push(`${t.slice(0, -4)}ie`)
  return [...new Set(forms)]
}

function compared(token: string): string[] {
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
