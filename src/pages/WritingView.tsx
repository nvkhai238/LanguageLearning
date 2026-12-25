import { useState } from 'react'
import { Phrases, clock, useSeconds } from '../components/ui.tsx'
import { saveDraft, saveResult, useProgress } from '../lib/store.ts'
import type { WritingLesson } from '../types.ts'

export function WritingView({ lesson }: { lesson: WritingLesson }) {
  const progress = useProgress()
  const text = progress.drafts[lesson.id] ?? ''
  const [done, setDone] = useState(false)
  const [seconds] = useSeconds(text !== '' && !done)
  const words = text.trim() ? text.trim().split(/\s+/).length : 0
  const { table } = lesson

  function finish() {
    saveResult(lesson.id, 0, 0)
    setDone(true)
  }

  return (
    <div className="split writing">
      <div className="brief">
        <p className="guide">{lesson.task}, ít nhất {lesson.minWords} từ</p>
        <p className="reading" lang="en">{lesson.prompt}</p>
        {table.rows.length > 0 && (
          <div className="tablewrap" tabIndex={0} role="region" aria-label="Bảng số liệu">
            <table lang="en">
              <caption>{table.caption}</caption>
              <thead><tr>{table.headers.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
              <tbody>{table.rows.map((r) => <tr key={r[0]}>{r.map((c, i) => (i === 0 ? <th key={i} scope="row">{c}</th> : <td key={i}>{c}</td>))}</tr>)}</tbody>
            </table>
          </div>
        )}
        <details><summary>Gợi ý dàn ý</summary><ul>{lesson.outline.map((o) => <li key={o}>{o}</li>)}</ul></details>
        <details><summary>Cụm từ nên dùng</summary><Phrases phrases={lesson.phrases} /></details>
      </div>
      <div className="editor">
        <label htmlFor="essay">Bài viết của bạn</label>
        <textarea id="essay" lang="en" value={text} onChange={(e) => saveDraft(lesson.id, e.target.value)} rows={18} placeholder="Viết ở đây. Bài được lưu ngay trên máy này." />
        <div className="submitbar">
          <span className={words >= lesson.minWords ? 'time enough' : 'time'}>{words}/{lesson.minWords} từ</span>
          <span className={seconds > lesson.minutes * 60 ? 'time over' : 'time'}>{clock(seconds)} / {lesson.minutes}:00</span>
          <button className="btn primary" onClick={finish} disabled={done}>Xong, xem bài mẫu</button>
        </div>
        {done && (
          <section className="sample">
            <h2>Bài mẫu {lesson.level}</h2>
            <p>So từng đoạn với bài của bạn: đã trả lời đúng câu hỏi chưa, mỗi đoạn có một ý chính chưa, có dùng được cụm từ nào ở trên không.</p>
            <div className="reading" lang="en">{lesson.sample.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}</div>
          </section>
        )}
      </div>
    </div>
  )
}
