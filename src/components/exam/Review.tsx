import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { isRight, questionsOf, weakestType } from '../../lib/exam.ts'
import { TYPE_NAMES } from '../../lib/names.ts'
import type { Exam, ExamResult, ExamType } from '../../types.ts'
import { Bar, SkillMark, clock } from '../ui.tsx'
import { WordPanel } from '../WordPanel.tsx'
import { LookupButton } from '../WordSearch.tsx'
import { Player } from './Player.tsx'
import { Workspace, type Jump } from './Workspace.tsx'

const typeName = (type: string) => TYPE_NAMES[type as ExamType]

export function Review({ exam, result }: { exam: Exam; result: ExamResult }) {
  const navigate = useNavigate()
  const timeUp = useLocation().state?.timeUp === true
  const [summary, setSummary] = useState(true)
  const [section, setSection] = useState(0)
  const [jump, setJump] = useState<Jump | null>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (summary) heading.current?.focus() }, [summary])

  const { answers, types } = result
  const weakest = weakestType(types)
  const rows = Object.entries(types).sort(([, a], [, b]) => a[0] / a[1] - b[0] / b[1])
  const firstWrong = exam.sections.flatMap(questionsOf).sort((a, b) => a.n - b.n).find((q) => !isRight(q, answers[q.n]))
  const listening = exam.skill === 'listening'

  const from = { to: `/exam/${exam.id}`, title: exam.title }
  const texts = exam.sections.flatMap((s) => s.paragraphs.map((p) => p.text))

  if (!summary) {
    return (
      <Workspace
        exam={exam} section={section} setSection={setSection} answers={answers} checked={() => true} review jump={jump} setJump={setJump}
        onExit={() => navigate('/exams')}
        playAt={listening ? (at) => { audio.current!.currentTime = at; audio.current!.play().catch(() => {}) } : undefined}
        bar={<><LookupButton from={from} texts={texts} /><button type="button" className="btn primary" onClick={() => setSummary(true)}>Kết quả</button></>}
        strip={listening && <Player audio={audio} src={exam.sections[section]!.audio} strict={false} start={0} label={exam.sections.length > 1 ? `phần ${section + 1}` : 'phần này'} />}
      />
    )
  }

  return (
    <div className="page ex-result">
      <header className="lessonhead">
        <Link to="/exams">Danh sách đề thi</Link>
        <div className="ex-title"><SkillMark skill={exam.skill} /><h1 ref={heading} tabIndex={-1}>Kết quả: <span lang="en">{exam.title}</span></h1></div>
        {timeUp && <p role="status">Đã hết giờ nên bài tự nộp.</p>}
      </header>
      <section className="card ex-summary">
        <dl className="ex-score">
          <div className="band"><dt>Band{result.total < 40 && ' ước lượng'}</dt><dd>{result.band.toFixed(1)}</dd></div>
          <div><dt>Số câu đúng</dt><dd>{result.score}/{result.total}</dd></div>
          <div><dt>Thời gian</dt><dd>{clock(result.seconds)}</dd></div>
        </dl>
        <p>
          {!weakest ? 'Đúng tất cả. Thử một đề khác hoặc làm ở chế độ thi thật.' : <>Dạng yếu nhất: <strong>{typeName(weakest)}</strong>, đúng {types[weakest]![0]}/{types[weakest]![1]} câu. Xem lại các câu sai trước khi làm đề mới.</>}
        </p>
        <div className="actions">
          <button type="button" className="btn primary" onClick={() => { setSummary(false); if (firstWrong) setJump({ n: firstWrong.n }) }}>{firstWrong ? 'Xem lại câu sai' : 'Xem lại từng câu'}</button>
          <Link className="btn" to={`/exam/${result.id}`} replace>Làm lại đề này</Link>
        </div>
      </section>
      <h2>Kết quả theo dạng câu hỏi</h2>
      <div className="card ex-types"><table>
        <thead><tr><th scope="col">Dạng</th><th scope="col">Đúng</th><th scope="col">Tỷ lệ</th></tr></thead>
        <tbody>
          {rows.map(([type, [right, total]]) => (
            <tr key={type}>
              <th scope="row">{typeName(type)}{type === weakest && <em>Yếu nhất</em>}</th>
              <td>{right}/{total}</td>
              <td><div><Bar value={right / total} />{Math.round((right / total) * 100)}%</div></td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <WordPanel texts={texts} level="B2" from={from} />
    </div>
  )
}
