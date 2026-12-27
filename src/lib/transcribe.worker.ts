import { pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers'
import { RATE, pieces, tidy } from './sound.ts'

/**
 * English only, about 70 MB with its runtime; the browser keeps it after the first download. Chosen over Whisper because it
 * writes down grammar mistakes as they were said, which the tutor needs, and runs about five times faster.
 */
const MODEL = 'onnx-community/moonshine-base-ONNX'

let model: Promise<AutomaticSpeechRecognitionPipeline> | undefined

function load() {
  if (model) return model
  const files: Record<string, { loaded: number; total: number }> = {}
  const loading = pipeline('automatic-speech-recognition', MODEL, {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (p) => {
      if (p.status !== 'progress') return
      files[p.file] = p
      const all = Object.values(files)
      postMessage({ progress: all.reduce((n, f) => n + f.loaded, 0) / all.reduce((n, f) => n + f.total, 0) })
    },
  })
  // A failed download may be tried again.
  loading.catch(() => { model = undefined })
  return (model = loading)
}

/** A message without sound only loads the model. Every message with sound gets one answer, in order. */
let queue = Promise.resolve()
onmessage = ({ data }: MessageEvent<{ id: number; sound?: Float32Array }>) => {
  queue = queue.then(async () => {
    try {
      const run = await load()
      if (!data.sound) return
      const texts: string[] = []
      for (const piece of pieces(data.sound)) {
        // The library's own limit, six tokens for each full second, cuts off fast or short sentences.
        const out = await run(piece, { max_new_tokens: Math.ceil((piece.length / RATE) * 8) + 8 })
        texts.push(tidy((Array.isArray(out) ? out[0]! : out).text))
      }
      postMessage({ id: data.id, text: texts.filter(Boolean).join(' ') })
    } catch (e) {
      console.warn(e)
      postMessage({ id: data.id, failed: true })
    }
  })
}
