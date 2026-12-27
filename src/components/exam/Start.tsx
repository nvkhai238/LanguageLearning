import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { numbersOf, parseId, partId, partMinutes } from '../../lib/exam.ts'
import { say } from '../../lib/speak.ts'
import { saveAttempt, useProgress } from '../../lib/store.ts'
import type { Exam } from '../../types.ts'
import { SkillMark } from '../ui.tsx'

/** Where the learner picks the mode. Starting with a click here is also what lets the browser play the audio by itself. */
export function Start({ exam, id }: { exam: Exam; id: string }) {
  const navigate = useNavigate()
  const { attempts } = useProgress()
  const [part, setPart] = useState(parseId(id)[1])
  const [practice, setPractice] = useState(false)
  const listening = exam.skill === 'listening'
  const target = partId(exam.id, part)
  const unfinished = attempts[target]

  function start() {
    if (!unfinished) saveAttempt(target, { answers: {}, flags: [], marks: [], secondsLeft: partMinutes(exam, part) * 60, section: 0, practice })
    navigate(`/exam/${target}`, { replace: true })
  }

  const modes = [
    [false, 'Thi thật', listening ? 'Audio phát một lần, không tua, không dừng. Hết audio có 2 phút kiểm tra. Đáp án chỉ hiện sau khi nộp.' : 'Đồng hồ đếm ngược, hết giờ tự nộp. Đáp án chỉ hiện sau khi nộp.'],
    [true, 'Luyện tập', listening ? 'Tự tua, dừng, đổi tốc độ. Xem được đáp án từng nhóm câu khi đang làm.' : 'Không giới hạn thời gian. Xem được đáp án từng nhóm câu khi đang làm.'],
  ] as const

  return (
    <div className="page ex-start">
      <header className="lessonhead">
        <Link to="/exams">Danh sách đề thi</Link>
        <div className="ex-title">
          <SkillMark skill={exam.skill} />
          <div>
            <h1 lang="en">{exam.title}</h1>
            <p className="meta"><span>{listening ? 'Listening' : exam.format === 'general' ? 'Reading, General Training' : 'Reading, Academic'}</span><span>{exam.sections.flatMap(numbersOf).length} câu</span><span>{exam.minutes} phút</span></p>
          </div>
        </div>
      </header>
      <form onSubmit={(e) => { e.preventDefault(); start() }}>
        <fieldset>
          <legend>Phạm vi</legend>
          {[0, ...exam.sections.map((_, i) => i + 1)].map((p) => (
            <label key={p}>
              <input type="radio" name="part" checked={part === p} onChange={() => setPart(p)} />
              <span>
                <b>{p ? <>Phần {p}: <span lang="en">{exam.sections[p - 1]!.title}</span></> : 'Cả đề'}</b>
                <small>{(p ? [exam.sections[p - 1]!] : exam.sections).flatMap(numbersOf).length} câu, {partMinutes(exam, p)} phút{attempts[partId(exam.id, p)] && ', đang làm dở'}</small>
              </span>
            </label>
          ))}
        </fieldset>
        {unfinished ? (
          <p>Bạn đang làm dở bài này ở chế độ {unfinished.practice ? 'luyện tập' : 'thi thật'}, đã trả lời {Object.values(unfinished.answers).filter((a) => a.trim()).length} câu.</p>
        ) : (
          <fieldset className="ex-modes">
            <legend>Chế độ</legend>
            {modes.map(([value, name, text]) => (
              <label key={name}>
                <input type="radio" name="mode" checked={practice === value} onChange={() => setPractice(value)} />
                <span><b>{name}</b><small>{text}</small></span>
              </label>
            ))}
          </fieldset>
        )}
        {listening && <p>Đeo tai nghe và chỉnh âm lượng trước. <button type="button" className="link" onClick={() => say('This is a sound check. If you can hear this clearly, you are ready to begin.')}>Thử loa</button></p>}
        <button className="btn primary">{unfinished ? 'Làm tiếp' : 'Bắt đầu làm bài'}</button>
      </form>
    </div>
  )
}
