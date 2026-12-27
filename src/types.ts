export const LEVELS = ['B1', 'B2', 'C1', 'C2'] as const
export type Level = (typeof LEVELS)[number]

export const SKILLS = ['reading', 'listening', 'writing', 'speaking'] as const
export type Skill = (typeof SKILLS)[number]

export type Word = {
  word: string
  /** Empty for a learner's own word of another class. */
  pos: 'noun' | 'verb' | 'adjective' | 'adverb' | ''
  /** Empty for a learner's own word. */
  level: Level | ''
  topic: string
  ipa: string
  audio: string | null
  def: string
  vi: string
  example: string
  exampleVi: string
  /** Extras from Word Atlas; missing for words it does not cover. */
  collocations?: string[]
  family?: string[]
  synonyms?: string[]
  /** File name in public/media/words. */
  image?: string
}

/** What the learner wrote down about a word. The key is the dictionary form in lower case. */
export type Note = Pick<Word, 'word' | 'pos' | 'ipa' | 'audio' | 'vi' | 'def' | 'example'> & {
  note: string
  /** The sentence it was found in. */
  context: string
  from: { to: string; title: string } | null
  at: string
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
  /** Copies of lesson fields that the lists filter by: question types (reading, listening), task and genre (writing), trending (speaking). */
  types?: Question['type'][]
  task?: 'Task 1' | 'Task 2'
  genre?: string
  trending?: boolean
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
  /** Essay or chart kind, such as "opinion" or "line"; older lessons have none. */
  genre?: string
  prompt: string
  /** Set for the Task 1 lessons that show a chart, map or process; the others use the table. */
  chart?: Chart | null
  table: { caption: string; headers: string[]; rows: string[][] }
  minWords: number
  outline: string[]
  phrases: Phrase[]
  sample: string
}

type Series = { name: string; values: number[] }
type Axes = { title: string; unit?: string; notes?: string; x_axis: { label: string; categories: string[] }; y_axis?: { label: string; min: number; max: number }; series: Series[] }
export type Chart =
  | ({ kind: 'line' | 'bar' | 'grouped_bar' | 'stacked_bar' | 'pie' } & Axes)
  | { kind: 'table'; title: string; unit?: string; notes?: string; rows: (string | number)[][] }
  | { kind: 'process'; title: string; notes?: string; steps: { id: string; label: string; next: string[] }[] }
  | { kind: 'map'; title: string; notes?: string; snapshots: { label: string; features: { label: string; shape: string; x: number; y: number; w: number; h: number }[] }[] }
  | { kind: 'mixed'; title: string; notes?: string; panels: Chart[] }

export type SpeakingLesson = LessonMeta & {
  skill: 'speaking'
  /** True for a topic that recent test takers report. */
  trending?: boolean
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

export type ExamMeta = {
  id: string
  skill: 'reading' | 'listening'
  format: 'academic' | 'general'
  title: string
  minutes: number
  sections: { title: string; questionCount: number }[]
}

export type Exam = Omit<ExamMeta, 'sections'> & { sections: ExamSection[] }

export type ExamSection = {
  title: string
  /** Reading: the passage. Listening: the transcript, one line per paragraph, shown only in the review. */
  paragraphs: ExamParagraph[]
  /** Path below the site root; null for reading. */
  audio: string | null
  groups: QuestionGroup[]
}

export type ExamParagraph = {
  /** Paragraph letter (reading) or speaker name (listening). */
  label: string | null
  heading?: string
  text: string
  /** Second at which this line starts in the audio. */
  at?: number
}

export const EXAM_TYPES = [
  'true_false_not_given', 'yes_no_not_given', 'multiple_choice', 'matching_headings', 'matching_information', 'matching_features',
  'matching_sentence_endings', 'matching', 'sentence_completion', 'summary_completion', 'summary_completion_bank', 'note_completion',
  'table_completion', 'form_completion', 'flow_chart_completion', 'diagram_labelling', 'map_labelling', 'short_answer',
] as const
export type ExamType = (typeof EXAM_TYPES)[number]

export type Option = { key: string; text: string }

export type QuestionGroup = {
  type: ExamType
  /** The exam's own English instruction, including the word limit. */
  instruction: string
  /** Shared choices for matching types and the word bank. TRUE/FALSE types and multiple choice leave it null. */
  options: Option[] | null
  /** Text with gaps written as {{questionNumber}}; null when each question stands alone. */
  layout: Layout | null
  /** Path below the site root. */
  image: { src: string; alt: string } | null
  questions: ExamQuestion[]
}

export type Layout =
  | { kind: 'note' | 'flow_chart'; title: string; lines: string[] }
  | { kind: 'table'; title: string; columns: string[]; rows: string[][] }

export type ExamQuestion = {
  /** 1-40, unique in the exam. */
  n: number
  /** A gap in the prompt is written as {{gap}}. */
  prompt: string
  /** Multiple choice only. */
  options: Option[] | null
  /** Accepted answers: option keys, TRUE/FALSE/YES/NO/NOT GIVEN, or words. The first one is shown. */
  answers: string[]
  /** Exact quote from one paragraph, or empty. */
  evidence: string
  /** In Vietnamese. */
  explanation: string
}

export type Mark = { section: number; paragraph: number; start: number; end: number; note: string }

/** An exam in progress, saved after every change so a closed tab loses nothing. */
export type ExamAttempt = { answers: Record<number, string>; flags: number[]; marks: Mark[]; secondsLeft: number; section: number; practice: boolean; /** Listening: section being played and the second it reached. */ audio?: [number, number] }

/** Right and total per question type. */
export type TypeStats = Record<string, [number, number]>

export type ExamResult = { id: string; skill: 'reading' | 'listening'; score: number; total: number; band: number; types: TypeStats; answers: Record<number, string>; seconds: number; at: string }

/** A wrong answer kept for the mistake notebook; it carries its own text, so no lesson file is needed to show it. */
export type WrongAnswer = { source: string; n: number; from: 'lesson' | 'exam'; skill: Skill; type: string; title: string; prompt: string; options: string[]; given: string; answers: string[]; explanation: string; at: string }

export type Goal = { band: number; date: string; words: number; questions: number }

export const CRITERIA = ['task', 'coherence', 'vocabulary', 'grammar'] as const
export type WritingRequest = { task: 'Task 1' | 'Task 2'; prompt: string; data: string; essay: string }
export type WritingFeedback = {
  band: number
  criteria: Record<(typeof CRITERIA)[number], { band: number; comment: string }>
  /** Copied word for word from the essay, with a better version and the reason in Vietnamese. */
  edits: { type: string; wrong: string; right: string; why: string }[]
  strengths: string[]
  nextSteps: string[]
}
