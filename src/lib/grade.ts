import type { Question } from '../types.ts'

export type Answers = Record<number, string>

const normalize = (s: string) =>
  s.normalize('NFKC').toLowerCase().replace(/[‘’]/g, "'").replace(/[-–—]/g, ' ').replace(/\.(?!\d)|[,;:!?"“”]/g, '').replace(/\s+/g, ' ').trim()

export function isCorrect(q: Question, answer = ''): boolean {
  const given = normalize(answer)
  return given !== '' && q.answer.some((a) => normalize(a) === given)
}

export const score = (questions: Question[], answers: Answers) => questions.filter((q, i) => isCorrect(q, answers[i])).length

/**
 * Rough IELTS band from the share of correct answers, using the usual 40-question Reading/Listening thresholds.
 * shortcut: one table for both skills and short lessons, replace it when full 40-question tests are added.
 */
export function estimateBand(correct: number, total: number): number {
  const of40 = (correct / total) * 40
  const table: [number, number][] = [[39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6], [19, 5.5], [15, 5], [13, 4.5], [10, 4]]
  return table.find(([min]) => of40 >= min)?.[1] ?? 3.5
}
