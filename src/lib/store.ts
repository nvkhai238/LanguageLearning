import { useSyncExternalStore } from 'react'
import type { ExamAttempt, ExamResult, Goal, Mistake, Note, TypeStats, WritingFeedback, WrongAnswer } from '../types.ts'
import { dayKey, review, type Card } from './srs.ts'

export type Result = { score: number; total: number; at: string }
export type SavedMistake = Mistake & { said: string; at: string }
type State = {
  cards: Record<string, Card>
  results: Record<string, Result>
  drafts: Record<string, string>
  days: string[]
  mistakes: SavedMistake[]
  goal: Goal | null
  /** Exams in progress, by exam id. */
  attempts: Record<string, ExamAttempt>
  /** Finished exams, newest first. */
  exams: ExamResult[]
  /** Newest first; one entry per question. */
  wrong: WrongAnswer[]
  /** Lifetime right and total per question type. */
  types: TypeStats
  /** What was done on each day, for the daily goal. */
  activity: Record<string, { words: number; questions: number }>
  feedback: Record<string, WritingFeedback>
  /** Words noted while reading, by word. */
  notes: Record<string, Note>
}

// The site's first name. Renaming the keys would lose saved progress.
const KEY = 'vo-anh:v1'
const EMPTY: State = { cards: {}, results: {}, drafts: {}, days: [], mistakes: [], goal: null, attempts: {}, exams: [], wrong: [], types: {}, activity: {}, feedback: {}, notes: {} }

function read(): State {
  const raw = localStorage.getItem(KEY)
  if (!raw) return EMPTY
  try {
    return { ...EMPTY, ...JSON.parse(raw) }
  } catch {
    // Keep the unreadable copy so the next save does not destroy it.
    localStorage.setItem(`${KEY}:broken`, raw)
    return EMPTY
  }
}

let state = read()
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

window.addEventListener('storage', (e) => {
  if (e.key === KEY || e.key === null) { state = read(); listeners.forEach((l) => l()) }
})

function update(change: (s: State) => Partial<State>) {
  // Read again first: another tab may have saved since.
  const latest = read()
  state = { ...latest, ...change(latest) }
  localStorage.setItem(KEY, JSON.stringify(state))
  listeners.forEach((l) => l())
}

const studied = (s: State, words: number, questions: number) => {
  const today = dayKey()
  const before = s.activity[today] ?? { words: 0, questions: 0 }
  return {
    days: s.days.includes(today) ? s.days : [...s.days, today],
    activity: { ...s.activity, [today]: { words: before.words + words, questions: before.questions + questions } },
  }
}

const addTypes = (all: TypeStats, more: TypeStats): TypeStats => {
  const sum = { ...all }
  for (const [type, [right, total]] of Object.entries(more)) sum[type] = [(sum[type]?.[0] ?? 0) + right, (sum[type]?.[1] ?? 0) + total]
  return sum
}

/** Puts new wrong answers first and drops older entries for the same questions, including ones now answered correctly. */
const replaceWrong = (s: State, source: string, wrong: WrongAnswer[]) => [...wrong, ...s.wrong.filter((w) => w.source !== source)].slice(0, 400)

export const useProgress = () => useSyncExternalStore(subscribe, () => state)

export const reviewWord = (word: string, remembered: boolean) =>
  update((s) => ({ cards: { ...s.cards, [word]: review(s.cards[word], remembered) }, ...studied(s, 1, 0) }))

/** Puts a word on today's list without counting it as studied. */
export const addWord = (word: string) => update((s) => (s.cards[word] ? {} : { cards: { ...s.cards, [word]: { box: 0, due: dayKey() } } }))

/** Keeps a note and puts its word on today's list. */
export const saveNote = (note: Note) =>
  update((s) => ({ notes: { ...s.notes, [note.word]: note }, ...(!s.cards[note.word] && { cards: { ...s.cards, [note.word]: { box: 0, due: dayKey() } } }) }))

/** Removes a note. A word that exists only through its note leaves the review list as well. */
export const removeNote = (word: string, listed: boolean) =>
  update((s) => {
    const { [word]: _, ...notes } = s.notes
    const { [word]: __, ...cards } = s.cards
    return listed ? { notes } : { notes, cards }
  })

export const saveResult = (id: string, score: number, total: number, types: TypeStats = {}, wrong: WrongAnswer[] = []) =>
  update((s) => ({ results: { ...s.results, [id]: { score, total, at: dayKey() } }, types: addTypes(s.types, types), wrong: replaceWrong(s, id, wrong), ...studied(s, 0, total) }))

/** Files answers to some questions of a lesson. The lesson's own score and the notebook entries of its other questions stay. */
export const savePartial = (id: string, asked: number[], types: TypeStats, wrong: WrongAnswer[]) =>
  update((s) => ({ types: addTypes(s.types, types), wrong: [...wrong, ...s.wrong.filter((w) => w.source !== id || !asked.includes(w.n))].slice(0, 400), ...studied(s, 0, asked.length) }))

export const saveAttempt = (id: string, attempt: ExamAttempt | null) =>
  update((s) => {
    const { [id]: _, ...others } = s.attempts
    return { attempts: attempt ? { ...others, [id]: attempt } : others }
  })

/** Ends the attempt and files its result. */
export const saveExam = (result: ExamResult, wrong: WrongAnswer[]) =>
  update((s) => {
    const { [result.id]: _, ...attempts } = s.attempts
    return { attempts, exams: [result, ...s.exams].slice(0, 100), types: addTypes(s.types, result.types), wrong: replaceWrong(s, result.id, wrong), ...studied(s, 0, result.total) }
  })

/** Removes one question from the notebook once it is understood. */
export const clearWrong = (source: string, n: number) => update((s) => ({ wrong: s.wrong.filter((w) => w.source !== source || w.n !== n) }))

/** Removes one grammar mistake from the notebook once it is understood. */
export const clearMistake = (m: SavedMistake) =>
  update((s) => {
    // Compared by content: another tab may have added entries, so an index could point elsewhere.
    const at = s.mistakes.findIndex((o) => o.said === m.said && o.wrong === m.wrong && o.right === m.right && o.at === m.at)
    return { mistakes: s.mistakes.filter((_, i) => i !== at) }
  })

export const saveGoal = (goal: Goal | null) => update(() => ({ goal }))

export const saveFeedback = (id: string, feedback: WritingFeedback) => update((s) => ({ feedback: { ...s.feedback, [id]: feedback }, ...studied(s, 0, 1) }))

export const saveDraft = (id: string, text: string) => update((s) => ({ drafts: { ...s.drafts, [id]: text } }))

/** Newest first. Old ones drop off so that localStorage does not fill up. */
export const saveMistakes = (said: string, mistakes: Mistake[]) =>
  update((s) => ({ mistakes: [...mistakes.map((m) => ({ ...m, said, at: dayKey() })), ...s.mistakes].slice(0, 300), ...studied(s, 0, 0) }))

export const exportProgress = () => JSON.stringify(state)

/** Replaces all progress with a backup. Returns false and changes nothing when the text is not one. */
export function importProgress(text: string): boolean {
  let data: unknown
  try { data = JSON.parse(text) } catch { return false }
  if (typeof data !== 'object' || data === null) return false
  // Every field must have the same shape as the empty state, or pages would crash on it later.
  const given = data as Record<string, unknown>
  const known = (Object.keys(EMPTY) as (keyof State)[]).filter((k) => k in given)
  const fits = known.every((k) => (k === 'goal' ? given[k] === null || typeof given[k] === 'object' : Array.isArray(EMPTY[k]) === Array.isArray(given[k]) && typeof given[k] === 'object' && given[k] !== null))
  if (!fits || !('cards' in given) || !('days' in given)) return false
  update(() => Object.fromEntries((Object.keys(EMPTY) as (keyof State)[]).map((k) => [k, given[k] ?? EMPTY[k]])) as Partial<State>)
  return true
}
