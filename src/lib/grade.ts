import type { ExamMeta, Question } from '../types.ts'

export type Answers = Record<number, string>

const normalize = (s: string) =>
  s.normalize('NFKC').toLowerCase().replace(/[‘’]/g, "'").replace(/[-–—]/g, ' ').replace(/\.(?!\d)|[,;:!?"“”]/g, '').replace(/\s+/g, ' ').trim()

export function matches(accepted: string[], answer = ''): boolean {
  const given = normalize(answer)
  return given !== '' && accepted.some((a) => normalize(a) === given)
}

export const isCorrect = (q: Question, answer?: string) => matches(q.answer, answer)

export const score = (questions: Question[], answers: Answers) => questions.filter((q, i) => isCorrect(q, answers[i])).length

/**
 * Rough IELTS band from the share of correct answers, using the usual 40-question Reading/Listening thresholds.
 * For short lessons only; exams use examBand.
 */
export function estimateBand(correct: number, total: number): number {
  const of40 = (correct / total) * 40
  const table: [number, number][] = [[39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6], [19, 5.5], [15, 5], [13, 4.5], [10, 4]]
  return table.find(([min]) => of40 >= min)?.[1] ?? 3.5
}

/** Lowest number of right answers out of 40 for each band, from the averages IELTS publishes. */
const BANDS: Record<'listening' | 'academic' | 'general', [number, number][]> = {
  listening: [[39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7], [26, 6.5], [23, 6], [18, 5.5], [16, 5], [13, 4.5], [11, 4], [8, 3.5], [6, 3], [4, 2.5], [2, 2], [1, 1]],
  academic: [[39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6], [19, 5.5], [15, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5], [2, 2], [1, 1]],
  general: [[40, 9], [39, 8.5], [37, 8], [36, 7.5], [34, 7], [32, 6.5], [30, 6], [27, 5.5], [23, 5], [19, 4.5], [15, 4], [12, 3.5], [9, 3], [6, 2.5], [3, 2], [1, 1]],
}

/** Shorter papers are scaled to 40 questions, which makes them an estimate. */
export function examBand({ skill, format }: Pick<ExamMeta, 'skill' | 'format'>, correct: number, total: number): number {
  const of40 = (correct / total) * 40
  return BANDS[skill === 'listening' ? 'listening' : format].find(([min]) => of40 >= min)?.[1] ?? 0
}
