import type { Word } from '../types.ts'

let playing: HTMLAudioElement | null = null

function hush() {
  playing?.pause()
  playing = null
  // Some in-app browsers have no speech engine.
  window.speechSynthesis?.cancel()
}

/** Reads English text aloud with the browser voice, cutting off whatever it was saying. */
export function say(text: string) {
  hush()
  if (!window.speechSynthesis) return
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'en-US'
  speechSynthesis.speak(utterance)
}

/** Plays the recorded pronunciation, or the browser voice when there is none or it cannot be reached. */
export function speak(word: Pick<Word, 'word' | 'audio'>) {
  if (!word.audio) return say(word.word)
  hush()
  const audio = new Audio(word.audio)
  playing = audio
  // A newer sound also makes play() fail; then the old word must stay silent.
  audio.play().catch(() => { if (playing === audio) say(word.word) })
}
