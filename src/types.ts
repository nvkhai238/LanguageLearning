export const LEVELS = ['B1', 'B2', 'C1', 'C2'] as const
export type Level = (typeof LEVELS)[number]

export const SKILLS = ['reading', 'listening', 'writing', 'speaking'] as const
export type Skill = (typeof SKILLS)[number]

export type Word = {
  word: string
  pos: 'noun' | 'verb' | 'adjective' | 'adverb'
  level: Level
  topic: string
  ipa: string
  audio: string | null
  def: string
  vi: string
  example: string
  exampleVi: string
}

export type Question = {
  type: 'mcq' | 'tfng' | 'gap' | 'heading'
  prompt: string
  /** Empty for gap questions. */
  options: string[]
  /** Accepted answers; the first one is shown as the solution. */
  answer: string[]
  /** Exact quote from the text; empty when the answer is NOT GIVEN. */
  evidence: string
  explanation: string
}

export type LessonMeta = {
  id: string
  skill: Skill
  level: Level
  title: string
  topic: string
  minutes: number
  /** 0 for writing and speaking, which have no automatic marking. */
  questionCount: number
}

export type Phrase = { en: string; vi: string }

export type TextLesson = LessonMeta & {
  skill: 'reading' | 'listening'
  paragraphs: string[]
  questions: Question[]
  audio: string | null
  source: { name: string; title: string; url: string; license: string }
}

export type WritingLesson = LessonMeta & {
  skill: 'writing'
  task: 'Task 1' | 'Task 2'
  prompt: string
  table: { caption: string; headers: string[]; rows: string[][] }
  minWords: number
  outline: string[]
  phrases: Phrase[]
  sample: string
}

export type SpeakingLesson = LessonMeta & {
  skill: 'speaking'
  part1: string[]
  cue: string
  cuePoints: string[]
  part3: string[]
  phrases: Phrase[]
  sample: string
}

export type Lesson = TextLesson | WritingLesson | SpeakingLesson

export const MISTAKE_TYPES = ['tense', 'verb form', 'agreement', 'article', 'plural', 'preposition', 'word order', 'word form', 'word choice', 'missing word', 'extra word'] as const

export type Mistake = {
  type: (typeof MISTAKE_TYPES)[number]
  /** Words copied from the learner's sentence. */
  wrong: string
  right: string
  /** The rule, in Vietnamese. */
  why: string
}

export type TutorRequest = {
  level: Level
  topic: string
  /** Oldest first; the last one is what the learner just said. */
  turns: { role: 'user' | 'assistant'; text: string }[]
}

export type TutorTurn = {
  mistakes: Mistake[]
  corrected: string
  /** A more natural way to say it; empty when there is nothing to add. */
  natural: string
  reply: string
}
