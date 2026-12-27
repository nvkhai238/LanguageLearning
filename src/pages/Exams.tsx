import { use, useState } from 'react'
import { Link } from 'react-router'
import { Cover, SkillMark, clock } from '../components/ui.tsx'
import { loadExams } from '../lib/data.ts'
import { parseId, partId } from '../lib/exam.ts'
import { useProgress } from '../lib/store.ts'
import type { ExamMeta, Skill } from '../types.ts'
import './Exams.css'

const GROUPS: readonly (readonly [string, Skill, (e: ExamMeta) => boolean, string])[] = [
  ['Listening', 'listening', (e) => e.skill === 'listening', 'Dùng chung cho Academic và General Training.'],
  ['Academic Reading', 'reading', (e) => e.skill === 'reading' && e.format === 'academic', 'Ba bài đọc học thuật.'],
  ['General Training Reading', 'reading', (e) => e.skill === 'reading' && e.format === 'general', 'Văn bản đời sống, công việc và một bài đọc dài.'],
]

const day = (at: string) => new Date(at).toLocaleDateString('vi-VN')

export function Exams() {
  const exams = use(loadExams())
  const { attempts, exams: results } = useProgress()
  const [shown, setShown] = useState(8)

  const count = (e: ExamMeta) => e.sections.reduce((sum, s) => sum + s.questionCount, 0)
  const titleOf = (id: string) => {
    const [examId, part] = parseId(id)
    const exam = exams.find((e) => e.id === examId)
    return exam && (part ? `${exam.title}, phần ${part}` : exam.title)
  }
  // The newest attempt was saved last.
  const unfinished = Object.keys(attempts).reverse().filter(titleOf)
  const [open, ...others] = unfinished
  const state = (id: string) => {
    const a = attempts[id]!
    return `Đã trả lời ${Object.values(a.answers).filter((v) => v.trim()).length} câu, ${a.practice ? 'chế độ luyện tập' : `còn ${clock(Math.max(0, a.secondsLeft))}`}`
  }
  const fresh = exams.find((e) => !results.some((r) => r.id === e.id))
  const history = results.filter((r) => titleOf(r.id))

  return (
    <div className="page ex-exams">
      <header className="pagehead"><div><h1>Thi thử</h1><p>Phòng thi trên máy như thi IELTS thật, chấm band ngay và chỉ rõ vì sao sai.</p></div></header>

      {open ? (
        <section className="hero" aria-labelledby="ex-next">
          <div>
            <p className="kicker">Đang làm dở</p>
            <h2 id="ex-next" lang="en">{titleOf(open)}</h2>
            <p>{state(open)}</p>
            <Link className="btn primary" to={`/exam/${open}`} aria-label={`Làm tiếp ${titleOf(open)}`}>Làm tiếp</Link>
            {others.length > 0 && <ul className="ex-others">{others.map((id) => <li key={id}><Link to={`/exam/${id}`} aria-label={`Làm tiếp ${titleOf(id)}`}><span lang="en">{titleOf(id)}</span></Link> {state(id)}</li>)}</ul>}
          </div>
          <Cover topic="Education" id={open} />
        </section>
      ) : fresh && (
        <section className="hero" aria-labelledby="ex-next">
          <div>
            <p className="kicker">{results.length ? 'Đề tiếp theo' : 'Bắt đầu từ đây'}</p>
            <h2 id="ex-next" lang="en">{fresh.title}</h2>
            <p>{count(fresh)} câu, {fresh.minutes} phút. Bạn chọn thi thật hoặc luyện tập ở bước sau.</p>
            <Link className="btn primary" to={`/exam/${fresh.id}`}>Vào phòng thi</Link>
          </div>
          <Cover topic="Education" id={fresh.id} />
        </section>
      )}

      {GROUPS.map(([name, skill, belongs, about]) => {
        const own = exams.filter(belongs)
        return own.length > 0 && (
          <section key={name} data-skill={skill}>
            <header className="ex-group-head"><SkillMark skill={skill} /><div><h2 lang="en">{name}</h2><p className="hint">{about}</p></div></header>
            <ul className="ex-cards">
              {own.map((e) => {
                const tries = results.filter((r) => r.id === e.id)
                const parts = results.filter((r) => parseId(r.id)[0] === e.id && r.id !== e.id).length
                const started = [0, ...e.sections.map((_, i) => i + 1)].some((p) => attempts[partId(e.id, p)])
                return (
                  <li key={e.id}>
                    <Link className="card" to={`/exam/${e.id}`}>
                      <h3 lang="en">{e.title}</h3>
                      <ol lang="en">{e.sections.map((s, i) => <li key={i}>{s.title}</li>)}</ol>
                      <p className="ex-foot">
                        <span className="hint">{count(e)} câu, {e.minutes} phút</span>
                        {started && <span className="chip now">Đang làm dở</span>}
                        {tries.length > 0 && <span className="chip done">Band cao nhất {Math.max(...tries.map((r) => r.band)).toFixed(1)}</span>}
                        {!started && !tries.length && <span className="chip">{parts ? `Đã luyện ${parts} lượt theo phần` : 'Chưa làm'}</span>}
                      </p>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      {exams.length === 0 && <p className="empty">Chưa có đề thi nào.</p>}

      {history.length > 0 && (
        <section>
          <h2>Các lần thi của bạn</h2>
          <ul className="card ex-history">
            {history.slice(0, shown).map((r) => (
              <li key={`${r.id}${r.at}`}>
                <Link to={`/exam/${r.id}?result=${encodeURIComponent(r.at)}`}>
                  <SkillMark skill={r.skill} />
                  <span className="ex-what"><b lang="en">{titleOf(r.id)}</b><span className="hint">{day(r.at)}, đúng {r.score}/{r.total} câu, {clock(r.seconds)}</span></span>
                  <span className="ex-band">Band <b>{r.band.toFixed(1)}</b>{r.total < 40 && <small>ước lượng</small>}</span>
                </Link>
              </li>
            ))}
          </ul>
          {history.length > shown && <button className="btn more" onClick={() => setShown(shown + 20)}>Xem thêm</button>}
        </section>
      )}
    </div>
  )
}
