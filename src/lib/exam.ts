import type { Exam, ExamMeta, ExamQuestion, ExamResult, ExamSection, Mark, Option, QuestionGroup, WrongAnswer } from '../types.ts'
import { examBand, matches } from './grade.ts'

/** Two minutes to check the answers after the last recording. */
export const CHECK_SECONDS = 120

/** One section on its own is stored as "<exam id>~<section number>", so it never mixes with the full exam. */
export function parseId(id: string): [examId: string, part: number] {
  const [, examId = id, part = '0'] = id.match(/^(.+)~(\d+)$/) ?? []
  return [examId, Number(part)]
}
export const partId = (examId: string, part: number) => (part ? `${examId}~${part}` : examId)
export const partMinutes = (exam: Pick<ExamMeta, 'minutes'> & { sections: unknown[] }, part: number) => (part ? Math.round(exam.minutes / exam.sections.length) : exam.minutes)

/** The exam cut down to one section; the whole exam for part 0, null for a section it does not have. */
export function pickPart(exam: Exam, part: number): Exam | null {
  if (!part) return exam
  const section = exam.sections[part - 1]
  return section ? { ...exam, title: `${exam.title}, phần ${part}`, minutes: partMinutes(exam, part), sections: [section] } : null
}

export const questionsOf = (section: ExamSection) => section.groups.flatMap((g) => g.questions)
export const numbersOf = (section: ExamSection) => questionsOf(section).map((q) => q.n).sort((a, b) => a - b)

/** "about {{20}} people" becomes ['about ', 20, ' people']; {{gap}} stands for the question's own number. */
export const parseGaps = (text: string, own = 0): (string | number)[] =>
  text.split(/\{\{(\w+)\}\}/).map((part, i) => (i % 2 ? Number(part) || own : part)).filter((part) => part !== '')

/** The choices of a question, or null when the answer is written in words. */
export function choicesOf(group: QuestionGroup, q: ExamQuestion): Option[] | null {
  if (group.type === 'true_false_not_given') return ['TRUE', 'FALSE', 'NOT GIVEN'].map((key) => ({ key, text: '' }))
  if (group.type === 'yes_no_not_given') return ['YES', 'NO', 'NOT GIVEN'].map((key) => ({ key, text: '' }))
  return q.options ?? group.options
}

/** True for lists like "Paragraph A", where the text adds nothing to the key. */
export const isPlain = ({ key, text }: Option) => text === '' || text === key || text === `Paragraph ${key}`
export function answerText(choices: Option[] | null, value: string) {
  const option = choices?.find((o) => o.key === value)
  return option && !isPlain(option) ? `${option.key}. ${option.text}` : value
}

// 9:30 and 9.30 are both accepted ways to write a time.
const time = (s: string) => s.replace(/(\d):(?=\d\d)/g, '$1.')
export const isRight = (q: ExamQuestion, given = '') => matches(q.answers.map(time), time(given))

export function gradeExam(exam: Exam, id: string, answers: Record<number, string>, seconds: number, now = new Date()): { result: ExamResult; wrong: WrongAnswer[] } {
  const at = now.toISOString()
  const types: ExamResult['types'] = {}
  const wrong: WrongAnswer[] = []
  let score = 0, total = 0
  for (const group of exam.sections.flatMap((s) => s.groups)) {
    for (const q of group.questions) {
      const given = answers[q.n]?.trim() ?? ''
      const ok = isRight(q, given)
      const stat = (types[group.type] ??= [0, 0])
      stat[1]++; total++
      if (ok) { stat[0]++; score++; continue }
      const choices = choicesOf(group, q)
      wrong.push({
        source: id, n: q.n, from: 'exam', skill: exam.skill, type: group.type, title: exam.title,
        prompt: q.prompt.replaceAll('{{gap}}', '____'), options: choices?.map((o) => answerText(choices, o.key)) ?? [],
        given: answerText(choices, given), answers: q.answers.map((a) => answerText(choices, a)), explanation: q.explanation, at,
      })
    }
  }
  return { result: { id, skill: exam.skill, score, total, band: examBand(exam, score, total), types, answers, seconds, at }, wrong }
}

/** The type with the lowest share of right answers; null when nothing was wrong. */
export const weakestType = (types: ExamResult['types']) =>
  Object.entries(types).filter(([, [right, total]]) => right < total).sort(([, a], [, b]) => a[0] / a[1] - b[0] / b[1] || b[1] - a[1])[0]?.[0] ?? null

export const sameSpot = (a: Mark, b: Mark) => a.section === b.section && a.paragraph === b.paragraph && a.start === b.start && a.end === b.end

/** Adds a highlight; the ones it overlaps are joined into it and keep their notes. */
export function addMark(marks: Mark[], mark: Mark): Mark[] {
  const overlaps = (m: Mark) => m.section === mark.section && m.paragraph === mark.paragraph && m.start < mark.end && mark.start < m.end
  const joined = [...marks.filter(overlaps), mark]
  return [...marks.filter((m) => !overlaps(m)), {
    ...mark, start: Math.min(...joined.map((m) => m.start)), end: Math.max(...joined.map((m) => m.end)), note: joined.map((m) => m.note).filter(Boolean).join('\n'),
  }]
}

export type Piece = { text: string; mark: Mark | undefined; evidence: boolean }

/** Cuts a text wherever a highlight or the evidence quote starts or ends. */
export function inkPieces(text: string, marks: Mark[], quote = ''): Piece[] {
  const from = quote ? text.indexOf(quote) : -1
  const to = from + quote.length
  const cuts = [...new Set([0, text.length, ...marks.flatMap((m) => [m.start, m.end]), ...(from < 0 ? [] : [from, to])])].filter((c) => c <= text.length).sort((a, b) => a - b)
  return cuts.slice(0, -1).map((start, i) => ({
    text: text.slice(start, cuts[i + 1]), mark: marks.find((m) => m.start <= start && start < m.end), evidence: from >= 0 && from <= start && start < to,
  }))
}

/** Seconds of audio still to come, plus the checking time. */
export const listeningLeft = (durations: number[], [section, at]: [number, number]) =>
  Math.ceil(durations.reduce((sum, d, i) => sum + (i < section ? 0 : i === section ? Math.max(0, d - at) : d), CHECK_SECONDS))
