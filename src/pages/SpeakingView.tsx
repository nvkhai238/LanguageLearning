import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Cover, Phrases, clock, useSeconds } from '../components/ui.tsx'
import { useRecorder } from '../lib/record.ts'
import { saveResult } from '../lib/store.ts'
import type { SpeakingLesson } from '../types.ts'
import { SpeakingRun } from './SpeakingRun.tsx'

const PREP = 60
const TALK = 120
const NO_MIC = 'Không dùng được micro, nên phần này chỉ tính giờ. Cho phép micro trong trình duyệt để ghi âm.'

export function SpeakingView({ lesson }: { lesson: SpeakingLesson }) {
  const [running, setRunning] = useState(false)
  if (running) return <SpeakingRun lesson={lesson} onExit={() => setRunning(false)} />
  return (
    <div className="speaking">
      <section className="hero">
        <div>
          <h2>Thi thử cả ba phần</h2>
          <p>Câu hỏi được đọc to, bạn ghi âm từng câu trả lời, rồi nghe lại bên cạnh bài mẫu. {lesson.part1.length + lesson.part3.length} câu hỏi ngắn và một bài nói 2 phút.</p>
          <div className="actions">
            <button className="btn primary" onClick={() => { setRunning(true); window.scrollTo(0, 0) }}>Bắt đầu thi thử</button>
            <Link className="btn" to={`/tutor?lesson=${lesson.id}`}>Nói chuyện với AI Tutor về chủ đề này</Link>
          </div>
        </div>
        <Cover topic={lesson.topic} id={lesson.id} />
      </section>
      <section className="card"><h2>Part 1: Câu hỏi ngắn</h2><ol className="reading" lang="en">{lesson.part1.map((q) => <li key={q}>{q}</li>)}</ol></section>
      <section className="card cue">
        <h2>Part 2: Nói 2 phút</h2>
        <Cue lesson={lesson} />
        <Recorder onDone={() => saveResult(lesson.id, 0, 0)} />
      </section>
      <section className="card"><h2>Part 3: Thảo luận</h2><ol className="reading" lang="en">{lesson.part3.map((q) => <li key={q}>{q}</li>)}</ol></section>
      <section className="card"><h2>Cụm từ nên dùng</h2><Phrases phrases={lesson.phrases} /></section>
      <Sample lesson={lesson} />
    </div>
  )
}

export function Cue({ lesson }: { lesson: SpeakingLesson }) {
  return (
    <>
      <p className="reading cuetitle" lang="en">{lesson.cue}</p>
      <p lang="en">You should say:</p>
      <ul className="reading" lang="en">{lesson.cuePoints.map((p) => <li key={p}>{p}</li>)}</ul>
    </>
  )
}

export function Sample({ lesson, open }: { lesson: SpeakingLesson; open?: boolean }) {
  return <details className="sample" open={open}><summary>Bài nói mẫu {lesson.level} cho Part 2</summary><div className="reading" lang="en">{lesson.sample.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}</div></details>
}

/** Part 2 on its own. */
function Recorder({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<'idle' | 'prep' | 'asking' | 'talk' | 'done'>('idle')
  const [seconds, setSeconds] = useSeconds(phase === 'prep' || phase === 'talk')
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const mic = useRecorder()

  async function talk() {
    // Leaving "prep" at once stops the clock and prevents a second microphone request while the first is pending.
    setPhase('asking')
    setSeconds(0)
    setError((await mic.open()) ? '' : NO_MIC)
    mic.start()
    setPhase('talk')
  }

  function finish() {
    void mic.stop().then(setUrl)
    mic.close()
    setPhase('done')
    onDone()
  }

  useEffect(() => {
    if (phase === 'prep' && seconds >= PREP) void talk()
    if (phase === 'talk' && seconds >= TALK) finish()
  })

  return (
    <div className="recorder">
      {phase === 'idle' && <button className="btn" onClick={() => { setSeconds(0); setPhase('prep') }}>Chỉ luyện Part 2: 1 phút chuẩn bị</button>}
      {phase === 'prep' && <><span className="timer">{clock(Math.max(0, PREP - seconds))}</span><button className="btn primary" onClick={() => void talk()}>Nói luôn</button></>}
      {phase === 'asking' && <p role="status">Đang mở micro. Nếu trình duyệt hỏi, hãy cho phép.</p>}
      {phase === 'talk' && <><span className="timer live">{clock(Math.max(0, TALK - seconds))}</span><button className="btn primary" onClick={finish}>Dừng</button></>}
      {phase === 'done' && <><button className="btn" onClick={() => { setSeconds(0); setUrl(''); setPhase('prep') }}>Nói lại</button>{url && <audio controls src={url} aria-label="Bản ghi của bạn" />}</>}
      {error && <p role="alert">{error}</p>}
      {phase === 'done' && url && <p>Bản ghi chỉ nằm trong tab này và mất khi bạn rời trang.</p>}
    </div>
  )
}
