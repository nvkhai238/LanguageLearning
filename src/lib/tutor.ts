import type { Mistake, TutorRequest, TutorTurn } from '../types.ts'

/** Splits the learner's sentence into plain parts and the parts that belong to a mistake. */
export function markMistakes(text: string, mistakes: Mistake[]): { text: string; wrong: boolean }[] {
  const parts: { text: string; wrong: boolean }[] = []
  const lower = text.toLowerCase()
  let from = 0
  // Mistakes come in sentence order, so searching onwards finds the right one of several equal words.
  for (const { wrong } of mistakes) {
    const at = wrong.trim() ? lower.indexOf(wrong.trim().toLowerCase(), from) : -1
    if (at < 0) continue
    if (at > from) parts.push({ text: text.slice(from, at), wrong: false })
    from = at + wrong.trim().length
    parts.push({ text: text.slice(at, from), wrong: true })
  }
  if (from < text.length) parts.push({ text: text.slice(from), wrong: false })
  return parts
}

const words = (s: string) => s.toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim()

/** True when the wording differs, ignoring capitals and punctuation, which a speech transcript does not carry. */
export const isReworded = (said: string, other: string) => other.trim() !== '' && words(said) !== words(other)

export class TutorError extends Error {
  code: string
  constructor(code: string, detail = '') { super(detail); this.code = code }
}

export async function askTutor(request: TutorRequest, signal: AbortSignal): Promise<TutorTurn> {
  const response = await fetch('api/tutor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request), signal })
  // A static host answers with its own page instead of JSON.
  const body = await response.json().catch(() => ({ error: 'no_server' }))
  if (!response.ok || body.error) throw new TutorError(body.error ?? 'failed', body.detail)
  return body
}
