/** Leitner boxes: a remembered word moves up one box, a forgotten one returns to box 0. */
export type Card = { box: number; due: string }

const DAYS = [0, 1, 3, 7, 16, 35]
export const MASTERED_BOX = 4

/** Local calendar day as YYYY-MM-DD, so a study day ends at the learner's own midnight. */
export function dayKey(date = new Date(), plusDays = 0): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + plusDays)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function review(card: Card | undefined, remembered: boolean, now = new Date()): Card {
  const box = remembered ? Math.min((card?.box ?? 0) + 1, DAYS.length - 1) : 0
  return { box, due: dayKey(now, DAYS[box]) }
}

export const isDue = (card: Card, now = new Date()) => card.due <= dayKey(now)

/** Counts consecutive study days ending today, or yesterday when today has not started yet. */
export function streak(days: string[], now = new Date()): number {
  const set = new Set(days)
  let back = set.has(dayKey(now)) ? 0 : 1
  let count = 0
  while (set.has(dayKey(now, -back))) { count++; back++ }
  return count
}

/** Due words first, then new ones up to the limit. */
export function pickSession<T extends { word: string }>(words: T[], cards: Record<string, Card>, size: number, now = new Date()): T[] {
  const due = words.filter((w) => cards[w.word] && isDue(cards[w.word]!, now))
  const fresh = words.filter((w) => !cards[w.word])
  return [...due, ...fresh].slice(0, size)
}
