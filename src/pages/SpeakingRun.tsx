import { use, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Phrases, clock, useSeconds } from '../components/ui.tsx'
import { loadLessons } from '../lib/data.ts'
import { nextLesson } from '../lib/practice.ts'
import { useRecorder } from '../lib/record.ts'
import { lessonKey, useSaved } from '../lib/saved.ts'
import { saveResult, useProgress } from '../lib/store.ts'
import type { SpeakingLesson } from '../types.ts'
import { Cue, Sample } from './SpeakingView.tsx'

const PREP = 60
const TALK = 120
const HINT: Record<number, string> = { 1: 'Trả lời 2 đến 3 câu, khoảng 20 giây.', 2: 'Nói liền 1 đến 2 phút. Hết 2 phút phần ghi âm tự dừng.', 3: 'Nêu ý kiến, lý do và ví dụ, khoảng 40 giây.' }

/** Reads a question aloud, then calls onEnd. Browsers without a voice never report the end, so a timer does. Returns a cancel function. */
function ask(text: string, onEnd: () => void) {
  let open = true
  const finish = () => { if (open) { open = false; clearTimeout(timer); onEnd() } }
  const timer = setTimeout(finish, 2500 + text.length * 90)
  const voice = window.speechSynthesis as SpeechSynthesis | undefined
  if (voice) {
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'en-GB'
    utterance.onend = finish
    voice.cancel()
    voice.speak(utterance)
  }
  return () => { open = false; clearTimeout(timer); voice?.cancel() }
}

/** The whole speaking test: every answer is recorded, and the review comes only at the end. */
export function SpeakingRun({ lesson, onExit }: { lesson: SpeakingLesson; onExit: () => void }) {
  const steps = [
    ...lesson.part1.map((text) => ({ part: 1, text })),
    { part: 2, text: lesson.cue },
    ...lesson.part3.map((text) => ({ part: 3, text })),
  ]
  const [at, setAt] = useState(0)
  const [phase, setPhase] = useState<'mic' | 'ask' | 'prep' | 'talk' | 'saving' | 'review'>('mic')
  const [takes, setTakes] = useState<string[]>([])
  const [recording, setRecording] = useState(true)
  const [notes, setNotes] = useSaved(`${lessonKey(lesson.id)}:notes`, '')
  const mic = useRecorder()
  const heading = useRef<HTMLDivElement>(null)
  const step = steps[at]!

  useEffect(() => {
    let left = false
    void mic.open().then((ok) => { if (!left) { setRecording(ok); setPhase('ask') } })
    return () => { left = true }
  }, [])

  useEffect(() => {
    if (phase !== 'ask') return
    heading.current?.focus()
    return ask(step.text, () => (step.part === 2 ? setPhase('prep') : talk()))
  }, [phase, at])

  // The recordings live only in this tab, so closing it by accident would lose them.
  const unsaved = takes.some(Boolean)
  useEffect(() => {
    if (!unsaved) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', warn)
    return () => removeEventListener('beforeunload', warn)
  }, [unsaved])

  function talk() {
    mic.start()
    setPhase('talk')
  }

  async function finish() {
    // The clock can run out while the last answer is still being saved.
    if (phase !== 'talk') return
    setPhase('saving')
    const url = await mic.stop()
    setTakes((t) => [...t, url])
    if (at + 1 < steps.length) { setAt(at + 1); setPhase('ask'); return }
    mic.close()
    saveResult(lesson.id, 0, 0)
    setPhase('review')
    window.scrollTo(0, 0)
  }

  if (phase === 'review') return <Review lesson={lesson} steps={steps} takes={takes} onExit={onExit} />

  return (
    <div className="le-run">
      <div className="le-runbar">
        <span>Part {step.part}, câu {at + 1}/{steps.length}</span>
        <progress value={at} max={steps.length} aria-label="Tiến độ bài thi" />
        <button className="link" onClick={() => { if (!unsaved || confirm('Thoát bây giờ thì các bản ghi sẽ mất. Vẫn thoát?')) onExit() }}>Thoát</button>
      </div>
      {!recording && <p role="alert">Không dùng được micro nên bài thi chỉ tính giờ. Cho phép micro trong trình duyệt rồi bắt đầu lại nếu muốn ghi âm.</p>}
      {phase === 'mic' ? <p role="status">Đang mở micro. Nếu trình duyệt hỏi, hãy cho phép.</p> : (
        <>
          <div className="card le-question" ref={heading} tabIndex={-1}>
            {step.part === 2 ? <div className="cue"><Cue lesson={lesson} /></div> : <p className="le-ask" lang="en">{step.text}</p>}
          </div>
          {step.part === 2 && (
            <label className="field">Ghi chú (chỉ vài từ khóa)
              <textarea lang="en" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
          )}
          <p className="hint">{HINT[step.part]}</p>
          <div className="le-phase">
            {phase === 'ask' && <><span role="status">Đang đọc câu hỏi</span><button className="btn primary" onClick={() => (step.part === 2 ? setPhase('prep') : talk())}>{step.part === 2 ? 'Chuẩn bị luôn' : 'Trả lời luôn'}</button></>}
            {phase === 'prep' && <><Timer key="prep" limit={PREP} onEnd={talk} /><span role="status">Chuẩn bị</span><button className="btn primary" onClick={talk}>Bắt đầu nói</button></>}
            {(phase === 'talk' || phase === 'saving') && (
              <>
                <Timer key={at} limit={step.part === 2 ? TALK : 0} onEnd={() => void finish()} live />
                <span role="status">{recording ? 'Đang ghi âm, bạn nói đi' : 'Đang tính giờ, bạn nói đi'}</span>
                <button className="btn primary" disabled={phase === 'saving'} onClick={() => void finish()}>{at + 1 < steps.length ? 'Xong, câu tiếp theo' : 'Xong, nghe lại'}</button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}

/** Counts down from the limit, or up when there is none. */
function Timer({ limit, onEnd, live = false }: { limit: number; onEnd: () => void; live?: boolean }) {
  const [seconds] = useSeconds(true)
  const over = limit > 0 && seconds >= limit
  useEffect(() => { if (over) onEnd() }, [over])
  return <span className={live ? 'timer live' : 'timer'}>{clock(limit ? Math.max(0, limit - seconds) : seconds)}</span>
}

function Review({ lesson, steps, takes, onExit }: { lesson: SpeakingLesson; steps: { part: number; text: string }[]; takes: string[]; onExit: () => void }) {
  const { results, goal } = useProgress()
  const next = nextLesson(use(loadLessons()).filter((l) => l.skill === 'speaking' && l.id !== lesson.id), results, goal?.band)
  const top = useRef<HTMLHeadingElement>(null)
  useEffect(() => { top.current?.focus() }, [])
  return (
    <div className="le-review">
      <div>
        <h2 ref={top} tabIndex={-1}>Nghe lại bài của bạn</h2>
        <p className="hint">Khi nghe, để ý ba điều: có trả lời đúng câu hỏi không, chỗ nào ngập ngừng lâu, động từ có đúng thì không. Bản ghi chỉ nằm trong tab này và mất khi bạn rời trang.</p>
        <ol className="le-takes">
          {steps.map((s, i) => (
            <li key={i}>
              <span><span className="kicker">Part {s.part}</span> <span className="reading" lang="en">{s.text}</span></span>
              {takes[i] ? <audio controls src={takes[i]} aria-label={`Câu trả lời ${i + 1}`} /> : <span className="hint">Không có bản ghi</span>}
            </li>
          ))}
        </ol>
        <div className="actions">
          {next && <Link className="btn primary" to={`/lesson/${next.id}`}>Chủ đề tiếp theo</Link>}
          <Link className="btn" to={`/tutor?lesson=${lesson.id}`}>Luyện thêm với AI Tutor</Link>
          <button className="btn" onClick={onExit}>Về trang đề</button>
        </div>
      </div>
      <aside>
        <section className="card"><h2>Cụm từ nên dùng</h2><Phrases phrases={lesson.phrases} /></section>
        <Sample lesson={lesson} open />
      </aside>
    </div>
  )
}
