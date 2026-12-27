import './Progress.css'
import { use, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router'
import { Icon, type IconName } from '../components/Icon.tsx'
import { Bar, LevelTag, SKILL_NAMES, SkillMark } from '../components/ui.tsx'
import { loadExams, loadLessons } from '../lib/data.ts'
import { useWords } from '../lib/notes.ts'
import { TYPE_NAMES } from '../lib/names.ts'
import { dayOf, examTitle, rankTypes, skillBands, type SkillBand } from '../lib/plan.ts'
import { lessonForType, weakTypes } from '../lib/practice.ts'
import { MASTERED_BOX, dayKey, streak } from '../lib/srs.ts'
import { exportProgress, importProgress, useProgress } from '../lib/store.ts'
import { LEVELS, SKILLS, type Skill } from '../types.ts'

const FROM: Record<SkillBand['from'], (n: number) => string> = {
  exams: (n) => `Trung bình ${n} đề thi thử gần nhất`,
  lessons: (n) => `Từ ${n} câu trong bài luyện, chưa thi thử lần nào`,
  feedback: (n) => `Trung bình ${n} bài viết được AI chấm gần nhất`,
}
const START: Record<Skill, [string, string, string]> = {
  reading: ['Chưa đủ dữ liệu.', '/exams', 'Làm một đề Reading'],
  listening: ['Chưa đủ dữ liệu.', '/exams', 'Làm một đề Listening'],
  writing: ['Chưa có bài viết nào được chấm.', '/practice/writing', 'Viết một bài'],
  speaking: ['Wordhaven không chấm band phần nói.', '/practice/speaking', 'Luyện nói'],
}

// The bars run from band 3 to band 9; lower bands are not told apart here.
const onScale = (band: number) => `${((band - 3) / 6) * 100}%`
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const shortDate = (day: string) => day.split('-').slice(1).reverse().map(Number).join('/')

export function Progress() {
  const words = useWords()
  const lessons = use(loadLessons())
  const exams = use(loadExams())
  const progress = useProgress()
  const { cards, days, activity, goal, wrong, mistakes } = progress
  const bands = skillBands(progress, lessons)
  const ranked = rankTypes(progress.types)
  const few = Object.keys(progress.types).length - ranked.length
  const weakest = ranked.find((t) => t.share < 0.8)
  // Undefined for exam types that no lesson trains; those are practised in the exams.
  const trains = weakest && weakTypes({ [weakest.type]: [weakest.right, weakest.total] })[0]
  const drill = trains && lessonForType(lessons, progress.results, trains.type, trains.total)
  const noted = wrong.length + mistakes.length

  const now = new Date()
  const sinceMonday = (now.getDay() + 6) % 7
  const weeks = Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => dayKey(now, d - sinceMonday - w * 7)))

  const today = dayKey(now)

  const numbers: [IconName, number, string][] = [
    ['flame', streak(days), 'ngày liên tiếp'],
    ['vocab', words.filter((w) => cards[w.word]).length, 'từ đã học'],
    ['check', Object.values(activity).reduce((n, a) => n + a.questions, 0), 'câu đã trả lời'],
    ['exams', progress.exams.length, 'lượt thi thử'],
  ]

  return (
    <div className="page pr-page">
      <header className="pagehead">
        <div>
          <h1>Tiến độ</h1>
          <p>{goal ? <>Mục tiêu band {goal.band.toFixed(1)}. </> : <>Chưa có mục tiêu để so sánh. </>}<Link to="/?goal=1">{goal ? 'Sửa' : 'Đặt mục tiêu'}</Link></p>
        </div>
        <Link className="btn" to="/mistakes"><Icon name="redo" size={20} />{noted ? `Sổ lỗi (${noted})` : 'Sổ lỗi'}</Link>
      </header>

      <ul className="pr-numbers" aria-label="Tổng cộng">
        {numbers.map(([icon, n, label]) => <li key={label} className="card"><Icon name={icon} size={26} /><b>{n}</b><span>{label}</span></li>)}
      </ul>

      <section aria-labelledby="bands">
        <h2 id="bands">Band ước lượng</h2>
        <ul className="pr-bands">
          {SKILLS.map((skill) => {
            const est = bands[skill]
            const [why, to, action] = START[skill]
            return (
              <li key={skill} className="card" data-skill={skill}>
                <SkillMark skill={skill} />
                <h3 lang="en">{SKILL_NAMES[skill]}</h3>
                <b className={est ? undefined : 'pr-none'}>{est ? est.band.toFixed(1) : <span aria-label="chưa có">–</span>}</b>
                <span className="pr-track" aria-hidden="true">
                  <Bar value={est ? Math.max(0, (est.band - 3) / 6) : 0} />
                  {goal && <i style={{ left: onScale(goal.band) }} />}
                </span>
                <p>{est ? `${FROM[est.from](est.count)}${goal ? (est.band >= goal.band ? '. Đã đạt mục tiêu.' : `. Còn thiếu ${(goal.band - est.band).toFixed(1)}.`) : '.'}` : why}</p>
                <Link to={est ? `/practice/${skill}` : to}>{est ? `Luyện ${SKILL_NAMES[skill]}` : action}</Link>
              </li>
            )
          })}
        </ul>
        <div className="pr-notes">
          {goal && <p className="hint">Vạch đứng là mục tiêu của bạn.</p>}
          <details>
            <summary>Band này tính thế nào?</summary>
            <p>Reading và Listening: lấy trung bình ba đề thi thử gần nhất, số câu đúng quy ra band theo bảng 40 câu thường dùng. Làm riêng từng phần thì không tính. Khi chưa thi thử cả đề, cần ít nhất 24 câu trong bài luyện để ước lượng. Writing: trung bình ba bài gần nhất được AI chấm. Đây là con số để theo dõi, không thay cho kết quả thi thật.</p>
          </details>
        </div>
      </section>

      <div className="pr-cols">
        <div>
          <section className="card" aria-labelledby="types">
            <h2 id="types">Độ chính xác theo dạng câu hỏi</h2>
            {weakest && (
              <div className="pr-weak">
                <p>Dạng yếu nhất: <strong>{TYPE_NAMES[weakest.type]}</strong>, đúng {weakest.right}/{weakest.total} câu.</p>
                <Link className="btn primary" to={drill ? `/lesson/${drill.id}?type=${trains!.type}` : '/exams'}>{drill ? 'Luyện dạng này' : 'Luyện trong đề thi'}</Link>
              </div>
            )}
            {ranked.length === 0 ? <p>Làm ít nhất 5 câu của một dạng thì dạng đó hiện ở đây. <Link to="/practice">Chọn bài luyện</Link></p> : (
              <ul className="pr-types">
                {ranked.map((t) => <li key={t.type}><span>{TYPE_NAMES[t.type]}</span><span><b>{Math.round(t.share * 100)}%</b> ({t.right}/{t.total})</span><Bar value={t.share} /></li>)}
              </ul>
            )}
            {ranked.length > 0 && few > 0 && <p className="hint">{few} dạng khác chưa đủ 5 câu để tính.</p>}
          </section>

          <section className="card" aria-labelledby="exams">
            <h2 id="exams">Các lần thi thử</h2>
            {progress.exams.length === 0 ? <p>Bạn chưa thi thử lần nào. <Link to="/exams">Chọn một đề</Link></p> : (
              <ul className="pr-exams">
                {progress.exams.map((e) => (
                  <li key={e.at + e.id}>
                    <Link to={`/exam/${e.id}?result=${encodeURIComponent(e.at)}`}>
                      <SkillMark skill={e.skill} />
                      <span><strong lang="en">{examTitle(e.id, exams)}</strong><small>{dayOf(e.at).split('-').reverse().map(Number).join('/')}, {Math.round(e.seconds / 60)} phút, đúng {e.score}/{e.total} câu</small></span>
                      <span className="pr-band">band <b>{e.band.toFixed(1)}</b></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <Backup />
        </div>

        <div>
          <section className="card" aria-labelledby="weeks">
            <h2 id="weeks">Sáu tuần gần đây</h2>
            <table className="pr-weeks">
              <caption>Ô tô màu là ngày có học. Hai cột cuối là số lượt từ và số câu hỏi cả tuần.</caption>
              <thead><tr><th scope="col">Tuần từ</th>{WEEKDAYS.map((d) => <th key={d} scope="col">{d}</th>)}<th scope="col">Từ</th><th scope="col">Câu</th></tr></thead>
              <tbody>
                {weeks.map((week, i) => (
                  <tr key={week[0]}>
                    <th scope="row">{i === 0 ? 'Tuần này' : shortDate(week[0]!)}</th>
                    {week.map((d) => <td key={d} className={days.includes(d) ? 'on' : d > today ? 'later' : undefined} aria-current={d === today ? 'date' : undefined}><i /><span className="visually-hidden">{days.includes(d) ? 'có học' : d > today ? 'chưa tới' : 'không học'}</span></td>)}
                    <td>{week.reduce((n, d) => n + (activity[d]?.words ?? 0), 0)}</td>
                    <td>{week.reduce((n, d) => n + (activity[d]?.questions ?? 0), 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="card" aria-labelledby="levels">
            <h2 id="levels">Vốn từ theo cấp độ</h2>
            <ul className="pr-levels">
              {LEVELS.map((level) => {
                const all = words.filter((w) => w.level === level)
                const learning = all.filter((w) => cards[w.word]).length
                const mastered = all.filter((w) => (cards[w.word]?.box ?? 0) >= MASTERED_BOX).length
                return (
                  <li key={level}>
                    <LevelTag level={level} />
                    <span>{learning}/{all.length} đã học, {mastered} thuộc lâu</span>
                    <Bar value={learning / (all.length || 1)} />
                  </li>
                )
              })}
            </ul>
          </section>

        </div>
      </div>
    </div>
  )
}

function Backup() {
  const [status, setStatus] = useState('')

  function save() {
    const url = URL.createObjectURL(new Blob([exportProgress()], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `wordhaven-${dayKey()}.json`
    link.click()
    // The browser reads the address after this handler returns.
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    setStatus('Đã tạo file sao lưu. Kiểm tra trong thư mục tải về.')
  }

  async function restore(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      if (!confirm(`Thay toàn bộ tiến độ trên máy này bằng nội dung của ${file.name}? Tiến độ hiện tại sẽ mất, trừ khi bạn đã lưu ra file.`)) setStatus('Chưa thay đổi gì.')
      else setStatus(importProgress(text) ? 'Đã khôi phục tiến độ từ file.' : 'File này không phải bản sao lưu của Wordhaven. Tiến độ hiện tại vẫn giữ nguyên.')
    } catch {
      setStatus('Không đọc hoặc không lưu được file này. Tiến độ hiện tại vẫn giữ nguyên.')
    }
    // Lets the same file be chosen again.
    input.value = ''
  }

  return (
    <section className="card" aria-labelledby="backup">
      <h2 id="backup">Sao lưu</h2>
      <p>Tiến độ chỉ nằm trong trình duyệt này. Lưu ra file để chuyển sang máy khác hoặc phòng khi xóa dữ liệu duyệt web.</p>
      <div className="actions">
        <button className="btn" onClick={save}>Lưu ra file</button>
        <label className="btn pr-file">Khôi phục từ file<input className="visually-hidden" type="file" accept="application/json,.json" onChange={restore} /></label>
      </div>
      <p className="pr-status" role="status">{status}</p>
    </section>
  )
}
