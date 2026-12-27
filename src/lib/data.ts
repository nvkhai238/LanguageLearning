import type { Exam, ExamMeta, Lesson, LessonMeta, Word } from '../types.ts'

const cache = new Map<string, Promise<unknown>>()
const failed = new Set<string>()

/** Returns one shared promise per file, which React's use() needs to stay stable between renders. */
export function load<T>(path: string): Promise<T> {
  let hit = cache.get(path)
  if (!hit) {
    hit = fetch(`${import.meta.env.BASE_URL}${path}`).then((r) => {
      if (!r.ok) throw new Error(`Không tải được ${path} (${r.status})`)
      return r.json()
    })
    hit.catch(() => failed.add(path))
    cache.set(path, hit)
  }
  return hit as Promise<T>
}

/** Lets the next load try the network again. Not automatic: use() would then refetch in an endless loop. */
export function forgetFailures() {
  failed.forEach((path) => cache.delete(path))
  failed.clear()
}

export const loadWords = () => load<Word[]>('data/vocab.json')
export const loadLessons = () => load<LessonMeta[]>('data/lessons.json')
export const loadLesson = (id: string) => load<Lesson>(`data/lessons/${encodeURIComponent(id)}.json`)
export const loadExams = () => load<ExamMeta[]>('data/exams.json')
export const loadExam = (id: string) => load<Exam>(`data/exams/${encodeURIComponent(id)}.json`)
