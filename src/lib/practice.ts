import { LEVELS, type LessonMeta, type Question, type Skill, type TextLesson, type TypeStats, type WrongAnswer } from '../types.ts'
import { isCorrect, type Answers } from './grade.ts'
import { dayKey } from './srs.ts'
import type { Result } from './store.ts'

type LessonType = Question['type']
type Results = Record<string, Result>

/** Marks the asked questions, given by index, and prepares what the store keeps. */
export function gradeLesson(lesson: TextLesson, answers: Answers, asked: number[]) {
  const types: TypeStats = {}
  const wrong: WrongAnswer[] = []
  for (const i of asked) {
    const q = lesson.questions[i]!
    const ok = isCorrect(q, answers[i])
    const [right, total] = types[q.type] ?? [0, 0]
    types[q.type] = [right + Number(ok), total + 1]
    if (!ok) wrong.push({ source: lesson.id, n: i + 1, from: 'lesson', skill: lesson.skill, type: q.type, title: lesson.title, prompt: q.prompt, options: q.options, given: answers[i]?.trim() ?? '', answers: q.answer, explanation: q.explanation, at: dayKey() })
  }
  return { right: asked.length - wrong.length, types, wrong }
}

/** Exam question types that a lesson type trains. */
const TRAINS: Record<LessonType, string[]> = {
  tfng: ['tfng', 'true_false_not_given', 'yes_no_not_given'],
  heading: ['heading', 'matching_headings'],
  mcq: ['mcq', 'multiple_choice'],
  gap: ['gap', 'sentence_completion', 'summary_completion', 'note_completion', 'table_completion', 'form_completion', 'flow_chart_completion', 'short_answer'],
}

/** Question types the learner gets wrong often, worst first. Fewer than three answers say too little. */
export function weakTypes(stats: TypeStats): { type: LessonType; right: number; total: number }[] {
  return (Object.keys(TRAINS) as LessonType[])
    .map((type) => TRAINS[type].reduce((sum, t) => ({ type, right: sum.right + (stats[t]?.[0] ?? 0), total: sum.total + (stats[t]?.[1] ?? 0) }), { type, right: 0, total: 0 }))
    .filter((t) => t.total >= 3 && t.right / t.total < 0.8)
    .sort((a, b) => a.right / a.total - b.right / b.total)
}

/** The lesson to practise one question type on. The count of answers so far moves the choice on after each round. */
export function lessonForType(lessons: LessonMeta[], results: Results, type: LessonType, answered: number): LessonMeta | undefined {
  const skills: Skill[] = type === 'tfng' || type === 'heading' ? ['reading'] : ['reading', 'listening']
  const fit = lessons.filter((l) => skills.includes(l.skill) && (l.types?.includes(type) ?? true))
  const fresh = fit.filter((l) => !results[l.id])
  const pool = fresh.length ? fresh : fit
  return pool[answered % pool.length]
}

/** The learner's level in one skill, from the latest lessons: up a level at 80% right, down below 40%. */
export function currentLevel(lessons: LessonMeta[], results: Results, goalBand = 0): number {
  // Results keep the order in which lessons were first done; the date puts repeated ones later.
  const byId = new Map(lessons.map((l) => [l.id, l]))
  const done = Object.entries(results).filter(([id]) => byId.has(id)).sort(([, a], [, b]) => a.at.localeCompare(b.at)).slice(-2)
  if (!done.length) return goalBand >= 7 ? 1 : 0
  const level = LEVELS.indexOf(byId.get(done.at(-1)![0])!.level)
  const same = done.filter(([id, r]) => r.total > 0 && LEVELS.indexOf(byId.get(id)!.level) === level).map(([, r]) => r.score / r.total)
  if (same.length < 2) return level
  const mean = (same[0]! + same[1]!) / 2
  return Math.min(LEVELS.length - 1, Math.max(0, level + (mean >= 0.8 ? 1 : mean < 0.4 ? -1 : 0)))
}

/** The next lesson of one skill: nearest to the learner's level, then topics in the news, then the topic practised least. When all are done, the one with the lowest score. */
export function nextLesson(lessons: LessonMeta[], results: Results, goalBand = 0): LessonMeta | undefined {
  const fresh = lessons.filter((l) => !results[l.id])
  if (!fresh.length) return lessons.toSorted((a, b) => share(results[a.id]) - share(results[b.id]))[0]
  const level = currentLevel(lessons, results, goalBand)
  const topics = new Map<string, number>()
  for (const l of lessons) if (results[l.id]) topics.set(l.topic, (topics.get(l.topic) ?? 0) + 1)
  const cost = (l: LessonMeta) => Math.abs(LEVELS.indexOf(l.level) - level) * 1000 + (l.trending ? 0 : 500) + (topics.get(l.topic) ?? 0)
  return fresh.toSorted((a, b) => cost(a) - cost(b))[0]
}

const share = (r?: Result) => (r?.total ? r.score / r.total : 1)

export type Group = { key: string; lessons: LessonMeta[] }

/** Splits a list by what a learner chooses by: level for texts, task and genre for writing, topic for speaking, with current exam topics first. Finished lessons come last, newest first. */
export function groupLessons(skill: Skill, lessons: LessonMeta[], results: Results): Group[] {
  const key = (l: LessonMeta) => (skill === 'writing' ? `${l.task ?? ''}/${l.genre ?? ''}` : skill === 'speaking' ? (l.trending ? 'trending' : l.topic) : l.level)
  const groups = Object.entries(Object.groupBy(lessons.filter((l) => !results[l.id]), key)).map(([key, list]) => ({ key, lessons: list! }))
  if (skill === 'writing') groups.sort((a, b) => Number(a.key.endsWith('/')) - Number(b.key.endsWith('/')) || a.key.localeCompare(b.key))
  if (skill === 'speaking') groups.sort((a, b) => Number(b.key === 'trending') - Number(a.key === 'trending') || b.lessons.length - a.lessons.length)
  const order = Object.keys(results)
  const done = lessons.filter((l) => results[l.id]).sort((a, b) => results[b.id]!.at.localeCompare(results[a.id]!.at) || order.indexOf(b.id) - order.indexOf(a.id))
  return done.length ? [...groups, { key: 'done', lessons: done }] : groups
}
