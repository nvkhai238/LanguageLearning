import { MISTAKE_TYPES, type Chart, type Mistake, type WritingFeedback, type WritingRequest } from '../types.ts'
import { callApi } from './tutor.ts'

/** The tutor's grammar types plus those that only matter in writing. */
export const EDIT_TYPES = [...MISTAKE_TYPES, 'spelling', 'punctuation', 'linking', 'style', 'wrong data'] as const

export const countWords = (text: string) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
export const countParagraphs = (text: string) => text.split(/\n\s*/).filter((p) => p.trim()).length

/** Rounds to the nearest half; a quarter goes up, as IELTS does. */
export const halfBand = (n: number) => Math.round(n * 2) / 2

export const requestFeedback = (request: WritingRequest, signal: AbortSignal) => callApi<WritingFeedback>('api/writing', request, signal)

type Edit = WritingFeedback['edits'][number]
const isMistake = (edit: Edit): edit is Mistake => (MISTAKE_TYPES as readonly string[]).includes(edit.type)

/** The grammar mistakes of a marked essay, each with the sentence it stands in, leaving out those already filed after an earlier marking. */
export function grammarMistakes(essay: string, edits: Edit[], earlier: Edit[] = []): { said: string; mistake: Mistake }[] {
  const sentences = essay.match(/[^.!?\n]+[.!?]*/g) ?? []
  return edits.filter(isMistake)
    .filter((e) => !earlier.some((old) => old.wrong === e.wrong && old.right === e.right))
    .map((mistake) => ({ said: sentences.find((s) => s.includes(mistake.wrong))?.trim() ?? mistake.wrong, mistake }))
}

/** Rounded axis steps from the smallest to the largest value, about five of them. */
export function ticks(min: number, max: number): number[] {
  const rough = (max - min) / 5 || 1
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough * 0.999)!
  const first = Math.floor(min / step)
  const last = Math.ceil(max / step - 1e-9)
  // Multiplying whole steps, then trimming, avoids 0.30000000000000004.
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)))
}

/** The numbers behind a chart as rows, the first one being the header. */
export function chartRows(chart: Extract<Chart, { series: unknown }>): (string | number)[][] {
  return [
    [chart.x_axis.label, ...chart.series.map((s) => s.name)],
    ...chart.x_axis.categories.map((c, i) => [c, ...chart.series.map((s) => s.values[i] ?? '')]),
  ]
}
