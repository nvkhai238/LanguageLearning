import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Phrases, clock, useSeconds } from '../components/ui.tsx'
import { saveResult } from '../lib/store.ts'
import type { SpeakingLesson } from '../types.ts'

const PREP = 60
const TALK = 120

export function SpeakingView({ lesson }: { lesson: SpeakingLesson }) {
  return (
    <div className="speaking">
      <p><Link className="btn" to={`/tutor?lesson=${lesson.id}`}>Nói chuyện với AI Tutor về chủ đề này</Link></p>
      <section><h2>Part 1: Câu hỏi ngắn</h2><ol className="reading" lang="en">{lesson.part1.map((q) => <li key={q}>{q}</li>)}</ol></section>
      <section className="notebook cue">
        <h2>Part 2: Nói 2 phút</h2>
        <p className="reading cuetitle" lang="en">{lesson.cue}</p>
        <p lang="en">You should say:</p>
        <ul className="reading" lang="en">{lesson.cuePoints.map((p) => <li key={p}>{p}</li>)}</ul>
        <Recorder onDone={() => saveResult(lesson.id, 0, 0)} />
      </section>
      <section><h2>Part 3: Thảo luận</h2><ol className="reading" lang="en">{lesson.part3.map((q) => <li key={q}>{q}</li>)}</ol></section>
      <section><h2>Cụm từ nên dùng</h2><Phrases phrases={lesson.phrases} /></section>
      <details className="sample"><summary>Bài nói mẫu {lesson.level} cho Part 2</summary><div className="reading" lang="en">{lesson.sample.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}</div></details>
    </div>
  )
}

function Recorder({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<'idle' | 'prep' | 'asking' | 'talk' | 'done'>('idle')
  const [seconds, setSeconds] = useSeconds(phase === 'prep' || phase === 'talk')
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const recorder = useRef<MediaRecorder>(null)
  const mounted = useRef(true)

  function release() {
    recorder.current?.stream.getTracks().forEach((t) => t.stop())
    recorder.current = null
  }
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; release() }
  }, [])
  useEffect(() => () => URL.revokeObjectURL(url), [url])

  async function talk() {
    // Leaving "prep" at once stops the clock and prevents a second microphone request while the first is pending.
    setPhase('asking')
    setSeconds(0)
    setError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!mounted.current) return stream.getTracks().forEach((t) => t.stop())
      const rec = new MediaRecorder(stream)
      const chunks: Blob[] = []
      rec.ondataavailable = (e) => chunks.push(e.data)
      rec.onstop = () => setUrl(URL.createObjectURL(new Blob(chunks, { type: rec.mimeType })))
      rec.start()
      recorder.current = rec
    } catch {
      setError('Không dùng được micro, nên phần này chỉ tính giờ. Cho phép micro trong trình duyệt để ghi âm.')
    }
    setPhase('talk')
  }

  function finish() {
    if (recorder.current?.state === 'recording') recorder.current.stop()
    release()
    setPhase('done')
    onDone()
  }

  useEffect(() => {
    if (phase === 'prep' && seconds >= PREP) void talk()
    if (phase === 'talk' && seconds >= TALK) finish()
  })

  return (
    <div className="recorder">
      {phase === 'idle' && <button className="btn primary" onClick={() => { setSeconds(0); setPhase('prep') }}>Bắt đầu 1 phút chuẩn bị</button>}
      {phase === 'prep' && <><span className="timer">{clock(Math.max(0, PREP - seconds))}</span><button className="btn primary" onClick={() => void talk()}>Nói luôn</button></>}
      {phase === 'asking' && <p role="status">Đang mở micro. Nếu trình duyệt hỏi, hãy cho phép.</p>}
      {phase === 'talk' && <><span className="timer live">{clock(Math.max(0, TALK - seconds))}</span><button className="btn primary" onClick={finish}>Dừng</button></>}
      {phase === 'done' && <><button className="btn primary" onClick={() => { setSeconds(0); setUrl(''); setPhase('prep') }}>Nói lại</button>{url && <audio controls src={url} aria-label="Bản ghi của bạn" />}</>}
      {error && <p role="alert">{error}</p>}
      {phase === 'done' && url && <p>Bản ghi chỉ nằm trong tab này và mất khi bạn rời trang.</p>}
    </div>
  )
}
