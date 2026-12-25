type Recognition = EventTarget & {
  lang: string; continuous: boolean; interimResults: boolean
  start(): void; stop(): void; abort(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type Constructor = new () => Recognition

const find = () => {
  const w = window as unknown as { SpeechRecognition?: Constructor; webkitSpeechRecognition?: Constructor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

export const canListen = () => Boolean(find())

/**
 * Turns English speech into text until stop() is called or the browser gives up after a silence.
 * onText gets the whole transcript so far. onEnd runs once at the end, with an error code or ''.
 */
export function listen(onText: (text: string) => void, onEnd: (error: string) => void) {
  const recognition = new (find()!)()
  let error = ''
  recognition.lang = 'en-US'
  recognition.interimResults = true
  // Chrome on Android repeats earlier words in continuous mode.
  recognition.continuous = !/Android/.test(navigator.userAgent)
  recognition.onresult = (e) => onText(Array.from(e.results, (r) => r[0]!.transcript.trim()).join(' '))
  recognition.onerror = (e) => { error = e.error }
  recognition.onend = () => onEnd(error)
  recognition.start()
  return {
    stop: () => recognition.stop(),
    cancel: () => { recognition.onend = null; recognition.onresult = null; recognition.abort() },
  }
}
