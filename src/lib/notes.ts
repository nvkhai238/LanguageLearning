import { use } from 'react'
import type { Note, Word } from '../types.ts'
import { loadWords } from './data.ts'
import { useProgress } from './store.ts'

/** Noted words that the site's own list lacks, in the shape the study pages use. */
export function ownWords(notes: Record<string, Note>, words: Word[]): Word[] {
  const listed = new Set(words.map((w) => w.word))
  return Object.values(notes).filter((n) => !listed.has(n.word)).map((n) => (
    { word: n.word, pos: n.pos, level: '', topic: 'General', ipa: n.ipa, audio: n.audio, def: n.def, vi: n.vi, example: n.example, exampleVi: '' }))
}

/** The entry with what the learner noted, which may be another sense than the site's. */
export function withNote(w: Word, n: Note | undefined): Word {
  if (!n) return w
  const noted = { ...w, pos: n.pos || w.pos, vi: n.vi, def: n.def, example: n.example, exampleVi: n.example === w.example ? w.exampleVi : '' }
  if (n.def === w.def) return noted
  // The picture and the collocations belong to the site's sense.
  const { image: _, collocations: __, ...rest } = noted
  return rest
}

/** The site's list with the learner's own words in front and the noted senses in place. */
export function useWords(): Word[] {
  const words = use(loadWords())
  const { notes } = useProgress()
  return [...ownWords(notes, words), ...words.map((w) => withNote(w, Object.hasOwn(notes, w.word) ? notes[w.word] : undefined))]
}
