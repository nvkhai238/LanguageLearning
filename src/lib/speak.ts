import type { Word } from '../types.ts'

/** Reads English text aloud with the browser voice, cutting off whatever it was saying. */
export function say(text: string) {
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'en-US'
  speechSynthesis.cancel()
  speechSynthesis.speak(utterance)
}

/** Plays the recorded pronunciation, or the browser voice when there is none or it cannot be reached. */
export function speak(word: Pick<Word, 'word' | 'audio'>) {
  if (!word.audio) return say(word.word)
  new Audio(word.audio).play().catch(() => say(word.word))
}
