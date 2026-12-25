import { useSyncExternalStore } from 'react'
import type { Mistake } from '../types.ts'
import { dayKey, review, type Card } from './srs.ts'

export type Result = { score: number; total: number; at: string }
export type SavedMistake = Mistake & { said: string; at: string }
type State = {
  cards: Record<string, Card>
  results: Record<string, Result>
  drafts: Record<string, string>
  days: string[]
  mistakes: SavedMistake[]
}

const KEY = 'vo-anh:v1'
const EMPTY: State = { cards: {}, results: {}, drafts: {}, days: [], mistakes: [] }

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

const studiedToday = (s: State) => (s.days.includes(dayKey()) ? s.days : [...s.days, dayKey()])

export const useProgress = () => useSyncExternalStore(subscribe, () => state)

export const reviewWord = (word: string, remembered: boolean) =>
  update((s) => ({ cards: { ...s.cards, [word]: review(s.cards[word], remembered) }, days: studiedToday(s) }))

export const saveResult = (id: string, score: number, total: number) =>
  update((s) => ({ results: { ...s.results, [id]: { score, total, at: dayKey() } }, days: studiedToday(s) }))

export const saveDraft = (id: string, text: string) => update((s) => ({ drafts: { ...s.drafts, [id]: text } }))

/** Newest first. Old ones drop off so that localStorage does not fill up. */
export const saveMistakes = (said: string, mistakes: Mistake[]) =>
  update((s) => ({ mistakes: [...mistakes.map((m) => ({ ...m, said, at: dayKey() })), ...s.mistakes].slice(0, 300), days: studiedToday(s) }))
