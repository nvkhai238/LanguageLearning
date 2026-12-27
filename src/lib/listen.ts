import { RATE } from './sound.ts'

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

export const canListen = () => Boolean(find() || navigator.mediaDevices?.getUserMedia)

/** "live": words appear while speaking. "record": the sound is turned into text here, after stop(). */
export type Phase = { name: 'live' | 'record' | 'writing' } | { name: 'loading'; progress: number }
type Handlers = {
  /** Gets the whole transcript so far. */
  onText: (text: string) => void
  onPhase: (phase: Phase) => void
  /** Runs once at the end, with an error code or ''. */
  onEnd: (error: string) => void
}
type Session = { stop: () => void; cancel: () => void }

// Brave has the speech interface of Chrome but blocks Google's service behind it, so every attempt ends in "network".
let blocked = 'brave' in navigator

/** Turns English speech into text until stop() is called. Uses the browser's service, or a model on this device when there is none. */
export function listen(handlers: Handlers): Session {
  const Service = find()
  if (!Service || blocked) return record(handlers)
  let session: Session = live(Service, {
    ...handlers,
    onEnd: (error) => {
      if (error !== 'network' && error !== 'service-not-allowed') return handlers.onEnd(error)
      blocked = true
      session = record(handlers)
    },
  })
  return { stop: () => session.stop(), cancel: () => session.cancel() }
}

function live(Service: Constructor, { onText, onPhase, onEnd }: Handlers): Session {
  const recognition = new Service()
  let error = ''
  recognition.lang = 'en-US'
  recognition.interimResults = true
  // Chrome on Android repeats earlier words in continuous mode.
  recognition.continuous = !/Android/.test(navigator.userAgent)
  recognition.onresult = (e) => onText(Array.from(e.results, (r) => r[0]!.transcript.trim()).join(' '))
  recognition.onerror = (e) => { error = e.error }
  recognition.onend = () => onEnd(error)
  onPhase({ name: 'live' })
  recognition.start()
  return {
    stop: () => recognition.stop(),
    cancel: () => { recognition.onend = null; recognition.onresult = null; recognition.abort() },
  }
}

function record({ onText, onPhase, onEnd }: Handlers): Session {
  let over = false
  let stopped = false
  let stream: MediaStream | undefined
  let recorder: MediaRecorder | undefined
  const release = () => stream?.getTracks().forEach((t) => t.stop())
  const end = (error: string) => { release(); if (!over) { over = true; onEnd(error) } }

  async function start() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (e) {
      return end((e as DOMException).name === 'NotAllowedError' ? 'not-allowed' : 'audio-capture')
    }
    // Stopped while the browser was still asking for the microphone.
    if (over || stopped) return end('no-speech')
    const chunks: Blob[] = []
    recorder = new MediaRecorder(stream)
    recorder.ondataavailable = (e) => chunks.push(e.data)
    recorder.onstop = async () => {
      release()
      if (over) return
      onPhase({ name: 'writing' })
      try {
        const context = new AudioContext({ sampleRate: RATE })
        const sound = await context.decodeAudioData(await new Blob(chunks).arrayBuffer())
        void context.close()
        const text = await transcribe(sound.getChannelData(0), (progress) => { if (!over) onPhase({ name: 'loading', progress }) }, () => { if (!over) onPhase({ name: 'writing' }) })
        if (!over && text) onText(text)
        end(text ? '' : 'no-speech')
      } catch { end('model') }
    }
    recorder.start()
  }
  onPhase({ name: 'record' })
  // Downloads while the learner speaks.
  post({ id: 0 })
  void start()
  return {
    stop: () => { stopped = true; if (recorder?.state === 'recording') recorder.stop() },
    cancel: () => { over = true; if (recorder?.state === 'recording') recorder.stop(); release() },
  }
}

type Answer = { id?: number; text?: string; failed?: boolean; progress?: number }
let worker: Worker | undefined
let last = 0

function post(message: { id: number; sound?: Float32Array }) {
  worker ??= new Worker(new URL('./transcribe.worker.ts', import.meta.url), { type: 'module' })
  worker.postMessage(message)
  return worker
}

function transcribe(sound: Float32Array, onProgress: (share: number) => void, onReady: () => void) {
  return new Promise<string>((resolve, reject) => {
    const id = ++last
    const to = post({ id, sound })
    const finish = () => { to.removeEventListener('message', onMessage); to.removeEventListener('error', onError) }
    const onError = () => { finish(); worker = undefined; reject(new Error('worker')) }
    const onMessage = ({ data }: MessageEvent<Answer>) => {
      if (data.progress !== undefined) return data.progress < 1 ? onProgress(data.progress) : onReady()
      if (data.id !== id) return
      finish()
      data.failed ? reject(new Error('model')) : resolve(data.text ?? '')
    }
    to.addEventListener('message', onMessage)
    to.addEventListener('error', onError)
  })
}
