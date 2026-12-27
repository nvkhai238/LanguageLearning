import { LEVELS, type Word } from '../types.ts'
import { bare, baseForms, isFormOf } from './lookup.ts'
import { pickSession, type Card } from './srs.ts'

export type Mode = 'mix' | 'flip' | 'spell'
export type Kind = 'intro' | 'meaning' | 'word' | 'gap' | 'spell' | 'flip'
export type Step = { word: Word; kind: Kind }

const SIZE = 20
export const MAX_NEW = 10
const GROUP = 4
const RETRY_AFTER = 3
const TOKEN = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g

/** Every form of the word in a sentence, as written there. */
export const formsIn = (sentence: string, word: Word) => (sentence.match(TOKEN) ?? []).filter((t) => isFormOf(t, word))

/** Hides the word but keeps its first letter, so that only one answer fits. */
export const blank = (sentence: string, word: Word) =>
  sentence.replace(TOKEN, (t) => (isFormOf(t, word) ? `${t[0]}${'_'.repeat(Math.max(t.length - 1, 3))}` : t))

export const isSpelled = (typed: string, accepted: string[]) => {
  const plain = (s: string) => s.trim().toLowerCase().replaceAll('’', "'")
  return accepted.some((a) => plain(a) === plain(typed))
}

/** Box 0 holds words that were just added or forgotten: both need to be seen before they can be recalled. */
const isKnown = (w: Word, cards: Record<string, Card>) => (cards[w.word]?.box ?? 0) > 0

export function planSession(words: Word[], cards: Record<string, Card>, mode: Mode): Step[] {
  const picked = pickSession(words, cards, SIZE)
  if (mode === 'flip') return picked.map((word) => ({ word, kind: 'flip' }))

  const step = (word: Word, kind: Kind): Step => {
    if (mode === 'spell') return { word, kind: 'spell' }
    if (kind === 'gap' && !formsIn(word.example, word).length) kind = 'word'
    // The learner's own words may lack a meaning in one of the languages.
    if (kind === 'meaning' && !word.vi) kind = 'word'
    if (kind === 'word' && !word.def) kind = word.vi ? 'meaning' : 'spell'
    return { word, kind }
  }
  const recall: Kind[] = ['meaning', 'word', 'gap', 'spell']
  const steps = picked.filter((w) => isKnown(w, cards)).map((w, i) => step(w, recall[i % 4]!))

  // New words come in small groups; the second recall waits until the next group is done, to space it out.
  const fresh = picked.filter((w) => !isKnown(w, cards)).slice(0, MAX_NEW)
  let waiting: Step[] = []
  for (let at = 0; at < fresh.length; at += GROUP) {
    const group = fresh.slice(at, at + GROUP)
    steps.push(...group.map((word): Step => ({ word, kind: 'intro' })), ...group.map((w) => step(w, 'meaning')), ...waiting)
    waiting = mode === 'spell' ? [] : group.map((w, i) => step(w, (['gap', 'spell', 'word'] as const)[(at + i) % 3]!))
  }
  return [...steps, ...waiting]
}

/** Moves past the first step; a missed one comes back a little later. */
export function advance(queue: Step[], right: boolean): Step[] {
  const [step, ...rest] = queue
  if (!step || right) return rest
  const at = step.kind === 'flip' ? rest.length : RETRY_AFTER
  return [...rest.slice(0, at), step, ...rest.slice(at)]
}

export function shuffle<T>(items: T[], random = Math.random): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

const VI_COMMON = new Set('sự việc người tính một cách có được không cái con nhà làm các những và của về bị gây đầy rất hay hoặc để cho ra vào lên trong ngoài với từ ở bằng thứ vật kẻ nơi đồ hơn đi'.split(' '))
const EN_COMMON = new Set('that this with from someone something people person very more than used make makes making have having when which their them they other into about being done does because without'.split(' '))
const viWords = (w: Word) => (w.vi.toLowerCase().normalize('NFC').match(/\p{L}+/gu) ?? []).filter((s) => !VI_COMMON.has(s))
const defWords = (w: Word) => (w.def.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((s) => !EN_COMMON.has(s)).map((s) => baseForms(s).at(-1)!)
const relatives = (w: Word) => [w.word, ...(w.synonyms ?? []), ...(w.family ?? [])]
  // The source writes some entries as "loss (n.)".
  .map((s) => bare(s).toLowerCase())

/** Whether two words are close enough in meaning that a learner could defend either one as the answer. */
export function overlaps(a: Word, b: Word): boolean {
  const near = new Set(relatives(a))
  if (relatives(b).some((s) => near.has(s))) return true
  if (a.word.slice(0, 5) === b.word.slice(0, 5)) return true
  if (formsIn(a.def, b).length || formsIn(b.def, a).length) return true
  const vi = new Set(viWords(a))
  if (viWords(b).some((s) => vi.has(s))) return true
  const def = new Set(defWords(a))
  return new Set(defWords(b).filter((s) => def.has(s))).size >= 2
}

/** The answer among three wrong options of the same word class and a similar level. */
export function makeOptions(answer: Word, words: Word[], random = Math.random): Word[] {
  const levelOf = (w: Word) => LEVELS.findIndex((l) => l === w.level)
  const rank = levelOf(answer)
  const options = [answer]
  const pool = shuffle(words.filter((w) => (!answer.pos || w.pos === answer.pos) && w.word !== answer.word), random)
  // The neighbouring levels nearly always suffice; the others only fill up a small list.
  const near = (w: Word) => Math.abs(levelOf(w) - rank) <= 1
  for (const w of [...pool.filter(near), ...pool.filter((x) => !near(x))]) {
    if (options.length === 4) break
    if (!options.some((o) => overlaps(o, w))) options.push(w)
  }
  return shuffle(options, random)
}
