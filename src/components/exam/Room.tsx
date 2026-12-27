import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { CHECK_SECONDS, gradeExam, listeningLeft, numbersOf } from '../../lib/exam.ts'
import { saveAttempt, saveExam } from '../../lib/store.ts'
import type { Exam, ExamAttempt } from '../../types.ts'
import { clock } from '../ui.tsx'
import { Player } from './Player.tsx'
import { Workspace, type Jump } from './Workspace.tsx'

/** Lengths of the recordings, estimated from the exam's minutes until (or unless) the files answer. */
function useDurations(exam: Exam) {
  const [durations, setDurations] = useState(() => exam.sections.map(() => (exam.minutes * 60 - CHECK_SECONDS) / exam.sections.length))
  useEffect(() => {
    if (exam.skill !== 'listening') return
    const probes = exam.sections.map((s, i) => {
      const probe = new Audio()
      probe.preload = 'metadata'
      probe.onloadedmetadata = () => { if (Number.isFinite(probe.duration)) setDurations((all) => all.with(i, probe.duration)) }
      if (s.audio) probe.src = s.audio
      return probe
    })
    return () => probes.forEach((p) => { p.onloadedmetadata = null; p.removeAttribute('src') })
  }, [exam.id])
  return durations
}

export function Room({ exam, id, attempt }: { exam: Exam; id: string; attempt: ExamAttempt }) {
  const navigate = useNavigate()
  const latest = useRef(attempt)
  latest.current = attempt
  const over = useRef(false)
  const audio = useRef<HTMLAudioElement>(null)
  const submitBox = useRef<HTMLDialogElement>(null)
  const exitBox = useRef<HTMLDialogElement>(null)
  const [jump, setJump] = useState<Jump | null>(null)
  const [hidden, setHidden] = useState(false)
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const durations = useDurations(exam)

  const listening = exam.skill === 'listening'
  const { practice, answers, flags, secondsLeft } = attempt
  const section = Math.min(attempt.section, exam.sections.length - 1)
  const [playing, playedTo] = attempt.audio ?? [0, 0]
  const audioClock = listening && !practice && playing < exam.sections.length
  const limit = listening && !practice ? listeningLeft(durations, [0, 0]) : exam.minutes * 60

  // Reads the newest attempt, so two changes in one event do not undo each other.
  function patch(change: (a: ExamAttempt) => Partial<ExamAttempt>) {
    if (over.current) return
    latest.current = { ...latest.current, ...change(latest.current) }
    saveAttempt(id, latest.current)
  }

  function submit(timeUp = false) {
    if (over.current) return
    over.current = true
    const { answers, secondsLeft } = latest.current
    const { result, wrong } = gradeExam(exam, id, answers, Math.max(0, limit - secondsLeft))
    // Navigate first: saving ends the attempt, and the page would show the start screen in between.
    navigate(`/exam/${id}?result=${encodeURIComponent(result.at)}`, { replace: true, state: { timeUp } })
    saveExam(result, wrong)
  }
  const submitNow = useRef(submit)
  submitNow.current = submit

  // Real time counts, not ticks: background tabs slow their timers down.
  useEffect(() => {
    if (audioClock) return
    let last = Date.now()
    const timer = setInterval(() => {
      let passed = Math.floor((Date.now() - last) / 1000)
      if (passed < 1) return
      last += passed * 1000
      // A laptop that slept must not add hours to a practice.
      if (latest.current.practice) passed = Math.min(passed, 60)
      patch((a) => ({ secondsLeft: a.secondsLeft - passed }))
      if (!latest.current.practice && latest.current.secondsLeft <= 0) submitNow.current(true)
    }, 250)
    return () => clearInterval(timer)
  }, [audioClock])

  // While a recording plays, the time left is what is left of the audio.
  useEffect(() => {
    if (audioClock) patch((a) => ({ secondsLeft: listeningLeft(durations, a.audio ?? [0, 0]) }))
  }, [audioClock, playing, playedTo, durations])

  const nextAudio = () => patch((a) => {
    const next = (a.audio?.[0] ?? 0) + 1
    return next < exam.sections.length ? { audio: [next, 0], section: next } : { audio: [next, 0], secondsLeft: CHECK_SECONDS }
  })

  const all = exam.sections.flatMap(numbersOf)
  const empty = all.filter((n) => !answers[n]?.trim())
  const source = practice ? section : playing
  const left = Math.max(0, secondsLeft)
  const warning = !practice && !listening && ((left <= 600 && left > 590 && 'Còn 10 phút.') || (left <= 300 && left > 290 && 'Còn 5 phút.'))

  const jumpFrom = (n: number) => { submitBox.current?.close(); setJump({ n }) }
  const numberList = (numbers: number[]) => <ol className="ex-numbers">{numbers.map((n) => <li key={n}><button type="button" className={answers[n]?.trim() ? 'filled' : ''} aria-label={`Tới câu ${n}`} onClick={() => jumpFrom(n)}>{n}</button></li>)}</ol>

  return (
    <>
      <Workspace
        exam={exam} section={section} setSection={(s) => patch(() => ({ section: s }))}
        answers={answers} answer={(n, value) => patch((a) => ({ answers: { ...a.answers, [n]: value } }))}
        flags={flags} toggleFlag={(n) => patch((a) => ({ flags: a.flags.includes(n) ? a.flags.filter((f) => f !== n) : [...a.flags, n] }))}
        marks={attempt.marks} setMarks={(marks) => patch(() => ({ marks }))}
        checked={(n) => checked.has(n)} jump={jump} setJump={setJump} onExit={() => exitBox.current?.showModal()}
        playAt={practice ? (at) => { audio.current!.currentTime = at; audio.current!.play().catch(() => {}) } : undefined}
        bar={
          <>
            <button type="button" className={!practice && !listening && left <= 600 ? 'ex-clock low' : 'ex-clock'} aria-label={hidden ? 'Hiện giờ' : `${practice ? 'Đã làm' : 'Còn'} ${clock(practice ? limit - secondsLeft : left)}. Bấm để ẩn giờ`} onClick={() => setHidden(!hidden)}>
              {hidden ? 'Hiện giờ' : <><span>{practice ? 'Đã làm' : 'Còn'} </span><b>{clock(practice ? limit - secondsLeft : left)}</b></>}
            </button>
            <button type="button" className="btn primary" onClick={() => submitBox.current?.showModal()}>Nộp bài</button>
          </>
        }
        strip={
          <>
            <p className="ex-warning" role="status">{warning}</p>
            {listening && (practice || audioClock) && (
              <Player
                audio={audio} src={exam.sections[source]!.audio} strict={!practice} start={playing === source ? playedTo : 0} label={exam.sections.length > 1 ? `phần ${source + 1}` : 'phần này'}
                onTime={(at) => { if (at !== playedTo || playing !== source) patch(() => ({ audio: [source, at] })) }}
                onEnd={practice ? undefined : nextAudio} onSkip={practice ? undefined : nextAudio}
              />
            )}
            {listening && !practice && !audioClock && <p className="ex-check" role="status">Audio đã hết. Bạn có 2 phút để kiểm tra đáp án, sau đó bài tự nộp.</p>}
          </>
        }
        afterGroup={practice ? (group) => {
          const numbers = group.questions.map((q) => q.n)
          return !numbers.every((n) => checked.has(n)) && <button type="button" className="btn" onClick={() => setChecked(new Set([...checked, ...numbers]))}>Xem đáp án nhóm câu này</button>
        } : undefined}
      />

      <dialog ref={submitBox} className="ex-dialog" aria-labelledby="submit-title">
        <h2 id="submit-title">Nộp bài?</h2>
        {empty.length === 0 && flags.length === 0 && <p>Bạn đã trả lời đủ {all.length} câu. Nộp rồi thì không sửa được nữa.</p>}
        {empty.length > 0 && <div><p>Còn {empty.length} câu chưa trả lời. Bỏ trống không bị trừ điểm, nhưng đoán thì vẫn có cơ hội đúng.</p>{numberList(empty)}</div>}
        {flags.length > 0 && <div><p>{flags.length} câu bạn đánh dấu để xem lại:</p>{numberList(flags.toSorted((a, b) => a - b))}</div>}
        <div className="actions">
          <button type="button" className="btn" autoFocus onClick={() => submitBox.current?.close()}>Làm tiếp</button>
          <button type="button" className="btn primary" onClick={() => submit()}>Nộp bài</button>
        </div>
      </dialog>

      <dialog ref={exitBox} className="ex-dialog" aria-labelledby="exit-title">
        <h2 id="exit-title">Rời phòng thi?</h2>
        <p>Bài làm đã được lưu và đồng hồ dừng khi bạn rời đi. Lần sau mở lại đề này để làm tiếp.</p>
        <div className="actions">
          <button type="button" className="btn" autoFocus onClick={() => exitBox.current?.close()}>Ở lại</button>
          <button type="button" className="btn primary" onClick={() => navigate('/exams')}>Rời phòng thi</button>
        </div>
        <button type="button" className="link" onClick={() => { over.current = true; navigate('/exams'); saveAttempt(id, null) }}>Xóa bài đang làm</button>
      </dialog>
    </>
  )
}
