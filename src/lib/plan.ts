import { MAX_NEW } from './quiz.ts'
import { SKILLS, type ExamAttempt, type ExamMeta, type ExamResult, type Goal, type LessonMeta, type Skill, type TypeStats, type WritingFeedback, type WrongAnswer } from '../types.ts'
import { parseId } from './exam.ts'
import { estimateBand } from './grade.ts'
import { TYPE_NAMES } from './names.ts'
import { lessonForType, nextLesson, weakTypes } from './practice.ts'
import { dayKey, isDue, review, type Card } from './srs.ts'

/** The part of the saved progress that planning reads. */
export type Learner = {
  days: string[]
  cards: Record<string, Card>
  results: Record<string, { score: number; total: number; at: string }>
  drafts: Record<string, string>
  goal: Goal | null
  attempts: Record<string, ExamAttempt>
  exams: ExamResult[]
  wrong: WrongAnswer[]
  types: TypeStats
  activity: Record<string, { words: number; questions: number }>
  feedback: Record<string, WritingFeedback>
}

export type Step = {
  kind: 'exam-attempt' | 'draft' | 'review' | 'new' | 'lesson' | 'exam'
  title: string
  /** English lesson or exam title, kept apart so that it can carry its own lang attribute. */
  en?: string
  note: string
  to: string
  done: boolean
}

export const DEFAULT_WORDS = 20
export const DEFAULT_QUESTIONS = 8

const SKILL = { reading: 'Reading', listening: 'Listening', writing: 'Writing', speaking: 'Speaking' }

/** Results carry either a plain day or a full timestamp. */
export const dayOf = (at: string) => (at.length === 10 ? at : dayKey(new Date(at)))

/** Single sections are left out: a band needs the whole paper. */
const fullExams = (p: Learner) => p.exams.filter((e) => !parseId(e.id)[1])

export function examTitle(id: string, exams: ExamMeta[]): string {
  const [examId, part] = parseId(id)
  const title = exams.find((e) => e.id === examId)?.title ?? examId
  return part ? `${title}, phần ${part}` : title
}

/** Whole calendar days from today to a YYYY-MM-DD day; negative once it has passed. */
export function daysUntil(date: string, now = new Date()): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  // UTC on both sides, so a daylight saving change cannot lose a day.
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000)
}

/** A remembered card is due a fixed time after its review, so its due day tells whether that was today. */
const reviewedToday = (c: Card, now: Date) => c.box > 0 && c.due === review({ box: c.box - 1, due: '' }, true, now).due

/** Question types with enough answers to judge, weakest first. */
export const rankTypes = (types: TypeStats, enough = 5) =>
  Object.entries(types)
    .filter(([type, [, total]]) => type in TYPE_NAMES && total >= enough)
    .map(([type, [right, total]]) => ({ type: type as keyof typeof TYPE_NAMES, right, total, share: right / total }))
    .sort((a, b) => a.share - b.share)

export type SkillBand = { band: number; from: 'exams' | 'lessons' | 'feedback'; count: number }

/** Estimated band per skill; null until there is enough to go by. Speaking is never marked. */
export function skillBands(p: Learner, lessons: LessonMeta[]): Record<Skill, SkillBand | null> {
  const average = (list: number[]) => Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 2) / 2
  const marked = (skill: 'reading' | 'listening'): SkillBand | null => {
    const exams = fullExams(p).filter((e) => e.skill === skill).slice(0, 3)
    if (exams.length) return { band: average(exams.map((e) => e.band)), from: 'exams', count: exams.length }
    const results = lessons.filter((l) => l.skill === skill).flatMap((l) => p.results[l.id] ?? [])
    const total = results.reduce((n, r) => n + r.total, 0)
    return total < 24 ? null : { band: estimateBand(results.reduce((n, r) => n + r.score, 0), total), from: 'lessons', count: total }
  }
  const essays = Object.values(p.feedback).slice(-3)
  return {
    reading: marked('reading'),
    listening: marked('listening'),
    writing: essays.length ? { band: average(essays.map((f) => f.band)), from: 'feedback', count: essays.length } : null,
    speaking: null,
  }
}

/** The weakest question type decides, but not on two study days in a row while another skill is neglected. */
function chooseLesson(p: Learner, lessons: LessonMeta[], bands: Record<Skill, SkillBand | null>, now: Date): { lesson: LessonMeta; why: string } {
  const today = dayKey(now)
  const of = (skill: Skill) => lessons.filter((l) => l.skill === skill)
  const present = SKILLS.filter((s) => of(s).length)
  const open = present.filter((s) => of(s).some((l) => !p.results[l.id]))
  const skills = open.length ? open : present
  // Today's own work is left out, so finishing a lesson does not change the plan behind it.
  const last = Object.fromEntries(skills.map((s) => [s, of(s).map((l) => p.results[l.id]?.at ?? '').filter((at) => at < today).sort().at(-1) ?? ''])) as Record<Skill, string>
  const byAge = [...skills].sort((a, b) => last[a].localeCompare(last[b]))
  const latest = last[byAge.at(-1)!] ? byAge.at(-1) : undefined
  const neglected = byAge.find((s) => s !== latest && last[s] < dayKey(now, -7))

  const weak = weakTypes(p.types)[0]
  const drill = weak && lessonForType(lessons, p.results, weak.type, weak.total)
  if (drill && !(latest === drill.skill && neglected)) return { lesson: drill, why: `Dạng bạn hay sai: ${TYPE_NAMES[weak.type]}, đúng ${weak.right}/${weak.total} câu` }

  const next = (skill: Skill, why: string) => ({ lesson: nextLesson(of(skill), p.results, p.goal?.band)!, why })
  if (neglected) return next(neglected, last[neglected] ? `Hơn một tuần bạn chưa luyện ${SKILL[neglected]}` : `Bạn chưa làm bài ${SKILL[neglected]} nào`)
  const lowest = skills.filter((s) => bands[s] && s !== latest).sort((a, b) => bands[a]!.band - bands[b]!.band)[0]
  return lowest ? next(lowest, `Kỹ năng yếu hơn của bạn, khoảng band ${bands[lowest]!.band.toFixed(1)}`) : next(byAge[0]!, 'Đổi kỹ năng để luyện đều cả bốn')
}

/** What to do today, in order. Pure: the same progress and time always give the same plan. */
export function buildPlan(p: Learner, words: { word: string }[], lessons: LessonMeta[], exams: ExamMeta[], now = new Date()): Step[] {
  const today = dayKey(now)
  const steps: Step[] = []
  const bands = skillBands(p, lessons)
  const daysLeft = p.goal?.date ? daysUntil(p.goal.date, now) : -1

  const attempt = Object.keys(p.attempts).filter((id) => exams.some((e) => e.id === parseId(id)[0])).at(-1)
  if (attempt) {
    const { secondsLeft, answers, practice } = p.attempts[attempt]!
    const answered = Object.values(answers).filter((a) => a.trim()).length
    steps.push({ kind: 'exam-attempt', title: 'Làm nốt đề', en: examTitle(attempt, exams), note: `Đã trả lời ${answered} câu${practice ? '' : `, còn ${Math.ceil(secondsLeft / 60)} phút`}`, to: `/exam/${attempt}`, done: false })
  }
  const draft = lessons.filter((l) => l.skill === 'writing' && p.drafts[l.id]?.trim() && !p.results[l.id] && !p.feedback[l.id]).at(-1)
  if (draft) steps.push({ kind: 'draft', title: 'Viết tiếp bài', en: draft.title, note: `Bản nháp có ${p.drafts[draft.id]!.trim().split(/\s+/).length} từ`, to: `/lesson/${draft.id}`, done: false })

  const cards = words.flatMap((w) => p.cards[w.word] ?? [])
  const due = cards.filter((c) => isDue(c, now)).length
  const remembered = cards.filter((c) => reviewedToday(c, now))
  // A forgotten word that is relearned lands in box 1 too; it counts as new, and the day's total stays the same.
  const learnt = remembered.filter((c) => c.box === 1).length
  const reviewed = remembered.length - learnt
  const daily = p.goal?.words ?? DEFAULT_WORDS
  const toReview = Math.min(daily, reviewed + due)
  if (toReview > 0) {
    const left = Math.max(0, toReview - reviewed)
    steps.push({
      kind: 'review', title: left ? `Ôn ${left} từ đến hạn` : `Đã ôn ${reviewed} từ`, to: '/study', done: left === 0,
      note: due > left ? `Còn ${due - left} từ nữa đã đến hạn, để dành cho ngày sau cũng được` : left ? 'Ôn đúng ngày thì nhớ lâu hơn' : 'Không còn từ nào đến hạn',
    })
  }
  const toLearn = Math.min(daily - toReview, learnt + words.length - cards.length)
  if (toLearn > 0) {
    const left = Math.max(0, toLearn - learnt)
    steps.push({ kind: 'new', title: left ? `Học ${left} từ mới` : `Đã học ${learnt} từ mới`, note: `${learnt ? `Đã học ${learnt}/${toLearn} từ` : `Mục tiêu cả ngày: ${daily} từ`}${left ? `, ${left > MAX_NEW ? `chia ${Math.ceil(left / MAX_NEW)} phiên, mỗi phiên tối đa ${MAX_NEW} từ` : 'một phiên là đủ'}` : ''}`, to: '/study', done: left === 0 })
  }

  const doneToday = lessons.filter((l) => p.results[l.id]?.at === today)
  const asked = p.goal?.questions ?? DEFAULT_QUESTIONS
  const answered = p.activity[today]?.questions ?? 0
  if (answered >= asked || doneToday.some((l) => l.questionCount === 0)) {
    steps.push({ kind: 'lesson', title: doneToday.length > 1 ? `Đã luyện ${doneToday.length} bài` : 'Đã luyện', en: doneToday.length === 1 ? doneToday[0]!.title : undefined, note: answered ? `${answered} câu hỏi hôm nay` : 'Xong bài luyện hôm nay', to: '/practice', done: true })
  } else if (lessons.length) {
    const { lesson, why } = chooseLesson(p, lessons, bands, now)
    steps.push({ kind: 'lesson', title: SKILL[lesson.skill], en: lesson.title, note: answered ? `${why}. Hôm nay đã làm ${answered}/${asked} câu` : why, to: `/lesson/${lesson.id}`, done: false })
  }

  const taken = fullExams(p)
  const finished = taken.filter((e) => dayOf(e.at) === today)[0]
  if (finished) {
    steps.push({ kind: 'exam', title: `Đã thi thử ${SKILL[finished.skill]}`, note: `${finished.score}/${finished.total} câu, band khoảng ${finished.band.toFixed(1)}`, to: '/exams', done: true })
  } else if (!attempt && exams.length) {
    const since = taken[0] ? -daysUntil(dayOf(taken[0].at), now) : Infinity
    const near = daysLeft >= 0 && daysLeft <= 14
    const started = p.days.some((d) => d < today) || near
    // The last day before the exam is for light review only.
    if (started && since >= (near ? 3 : 7) && (daysLeft < 0 || daysLeft > 1)) {
      const times = (key: 'id' | 'skill', e: ExamMeta) => taken.filter((t) => t[key] === e[key]).length
      const exam = [...exams].sort((a, b) =>
        times('id', a) - times('id', b)
        || times('skill', a) - times('skill', b)
        || Number(a.format === 'general') - Number(b.format === 'general'))[0]!
      steps.push({
        kind: 'exam', title: `Thi thử ${SKILL[exam.skill]}`, en: exam.title, to: `/exam/${exam.id}`, done: false,
        note: `${exam.minutes} phút. ${near ? `Còn ${daysLeft} ngày là thi, nên tập làm bài đủ giờ` : since === Infinity ? 'Đề đầu tiên cho biết bạn đang ở band nào' : `Lần thi thử trước cách đây ${since} ngày`}`,
      })
    }
  }
  return steps
}
