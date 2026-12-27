import { useEffect, useRef, useState } from 'react'
import { AiError } from '../components/AiError.tsx'
import { Chart } from '../components/Chart.tsx'
import { WordLookup } from '../components/WordLookup.tsx'
import { Phrases, clock } from '../components/ui.tsx'
import { lessonKey, useSavedSeconds } from '../lib/saved.ts'
import { saveDraft, saveFeedback, saveMistakes, saveResult, useProgress } from '../lib/store.ts'
import { MISTAKE_NAMES, markMistakes } from '../lib/tutor.ts'
import { countParagraphs, countWords, grammarMistakes, requestFeedback } from '../lib/writing.ts'
import { CRITERIA, type WritingFeedback, type WritingLesson } from '../types.ts'

const MIN_TO_MARK = 20
type Side = 'task' | 'sample' | 'feedback'

export function WritingView({ lesson }: { lesson: WritingLesson }) {
  const { drafts, feedback: allFeedback, results } = useProgress()
  const text = drafts[lesson.id] ?? ''
  const plan = drafts[`${lesson.id}:plan`] ?? ''
  // The essay as it was marked: later edits must not move the marks.
  const marked = drafts[`${lesson.id}:marked`] ?? ''
  const feedback = allFeedback[lesson.id]
  const [side, setSide] = useState<Side>('task')
  const [done, setDone] = useState(Boolean(results[lesson.id]))
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [resting, setResting] = useState(false)
  const request = useRef<AbortController>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [seconds] = useSavedSeconds(`${lessonKey(lesson.id)}:seconds`, text !== '' && !done && !waiting && !resting)
  const words = countWords(text)
  const { table } = lesson

  useEffect(() => () => request.current?.abort(), [])

  function show(which: Side) {
    setSide(which)
    // On a phone the panel is above the editor and may be off screen.
    requestAnimationFrame(() => { if (panel.current && panel.current.getBoundingClientRect().top < 0) panel.current.scrollIntoView({ block: 'start' }) })
  }

  function finish() {
    if (!results[lesson.id]) saveResult(lesson.id, 0, 0)
    setDone(true)
    show('sample')
  }

  async function mark() {
    setWaiting(true); setError(null)
    request.current = new AbortController()
    const { signal } = request.current
    try {
      const data = lesson.chart ? JSON.stringify(lesson.chart) : table.rows.length ? JSON.stringify(table) : ''
      const result = await requestFeedback({ task: lesson.task, prompt: lesson.prompt, data, essay: text }, signal)
      for (const { said, mistake } of grammarMistakes(text, result.edits, feedback?.edits)) saveMistakes(said, [mistake])
      saveDraft(`${lesson.id}:marked`, text)
      saveFeedback(lesson.id, result)
      if (!results[lesson.id]) saveResult(lesson.id, 0, 0)
      setDone(true)
      show('feedback')
    } catch (e) {
      if (!signal.aborted) setError(e)
    } finally {
      if (!signal.aborted) setWaiting(false)
    }
  }

  const sides: [Side, string][] = [['task', 'Đề bài'], ...(feedback ? [['feedback', 'Nhận xét'] as [Side, string]] : []), ...(done ? [['sample', 'Bài mẫu'] as [Side, string]] : [])]
  return (
    <div className="split writing">
      <div className="le-side" ref={panel}>
        {sides.length > 1 && <div className="le-seg" role="group" aria-label="Xem bên cạnh bài viết">{sides.map(([key, name]) => <button key={key} aria-pressed={side === key} onClick={() => setSide(key)}>{name}</button>)}</div>}
        {side === 'task' && (
          <div className="brief">
            <p className="guide">{lesson.task}, ít nhất {lesson.minWords} từ, trong {lesson.minutes} phút</p>
            <WordLookup from={{ to: `/lesson/${lesson.id}`, title: lesson.title }}>
              {lesson.prompt.split(/\n+/).map((p, i) => <p key={i} className="reading" lang="en">{p}</p>)}
            </WordLookup>
            {lesson.chart ? <Chart chart={lesson.chart} /> : table.rows.length > 0 && <Chart chart={{ kind: 'table', title: table.caption, rows: [table.headers, ...table.rows] }} />}
            {lesson.outline.length > 0 && <details><summary>Gợi ý dàn ý</summary><ul>{lesson.outline.map((o) => <li key={o}>{o}</li>)}</ul></details>}
            {lesson.phrases.length > 0 && <details><summary>Cụm từ nên dùng</summary><Phrases phrases={lesson.phrases} /></details>}
          </div>
        )}
        {side === 'sample' && (
          <section className="sample">
            <h2>Bài mẫu {lesson.level}</h2>
            <p>So từng đoạn với bài của bạn: đã trả lời đúng câu hỏi chưa, mỗi đoạn có một ý chính chưa, có dùng được cụm từ nào trong đề không.</p>
            <WordLookup from={{ to: `/lesson/${lesson.id}`, title: lesson.title }}><div className="reading" lang="en">{lesson.sample.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}</div></WordLookup>
          </section>
        )}
        {side === 'feedback' && feedback && <Feedback feedback={feedback} essay={marked} changed={marked !== text} task={lesson.task} />}
      </div>
      <div className="editor">
        <label htmlFor="plan">Dàn ý của bạn</label>
        <textarea id="plan" className="le-plan" value={plan} onChange={(e) => saveDraft(`${lesson.id}:plan`, e.target.value)} placeholder="Mỗi đoạn một dòng: ý chính, ví dụ hoặc số liệu sẽ dùng." />
        <label htmlFor="essay">Bài viết của bạn</label>
        <textarea id="essay" lang="en" value={text} readOnly={waiting} maxLength={12000} spellCheck={false} onChange={(e) => saveDraft(lesson.id, e.target.value)} rows={18} placeholder="Viết ở đây. Bài được lưu ngay trên máy này." />
        {error !== null && <AiError error={error} kept="Bài viết của bạn vẫn còn nguyên." />}
        <div className="submitbar">
          <div className="le-counts">
            <span className={words >= lesson.minWords ? 'time enough' : 'time'}>{words}/{lesson.minWords} từ</span>
            <span className="time">{countParagraphs(text)} đoạn</span>
            <span className={seconds > lesson.minutes * 60 ? 'time over' : 'time'}>{clock(seconds)} / {lesson.minutes}:00</span>
            {text !== '' && !done && !waiting && <button className="link" onClick={() => setResting(!resting)}>{resting ? 'Chạy tiếp giờ' : 'Tạm dừng giờ'}</button>}
          </div>
          {waiting ? <p role="status">Đang chấm bài. Bạn cứ để trang này mở.</p> : (
            <div className="actions">
              <button className="btn primary" onClick={() => void mark()} disabled={words < MIN_TO_MARK || (feedback !== undefined && marked === text)}>{feedback ? 'Chấm lại' : 'Chấm bài bằng AI'}</button>
              <button className="btn" onClick={finish}>Xong, xem bài mẫu</button>
            </div>
          )}
        </div>
        <p className="hint">{words < MIN_TO_MARK && `Viết từ ${MIN_TO_MARK} từ trở lên để chấm. `}Khi chấm, đề và bài viết được gửi tới Claude.</p>
      </div>
    </div>
  )
}

function Feedback({ feedback, essay, changed, task }: { feedback: WritingFeedback; essay: string; changed: boolean; task: WritingLesson['task'] }) {
  const names: Record<(typeof CRITERIA)[number], [string, string]> = {
    task: [task === 'Task 1' ? 'Task Achievement' : 'Task Response', 'Trả lời đề'],
    coherence: ['Coherence and Cohesion', 'Mạch lạc, liên kết'],
    vocabulary: ['Lexical Resource', 'Từ vựng'],
    grammar: ['Grammatical Range and Accuracy', 'Ngữ pháp'],
  }
  // Cut into paragraphs after marking, because an error may be searched for only once per essay.
  const lines: { text: string; wrong: boolean }[][] = [[]]
  for (const part of markMistakes(essay, feedback.edits)) {
    part.text.split(/\n+/).forEach((text, i) => { if (i) lines.push([]); lines.at(-1)!.push({ text, wrong: part.wrong }) })
  }
  return (
    <section aria-labelledby="le-band">
      <h2 id="le-band" className="le-bandhead">Band ước lượng <strong>{feedback.band.toFixed(1)}</strong></h2>
      <p className="hint">AI chấm theo bốn tiêu chí công khai của IELTS. Giám khảo thật có thể cho điểm khác.{changed && ' Bạn đã sửa bài sau lần chấm này.'}</p>
      <ul className="le-criteria">{CRITERIA.map((c) => <li key={c}><strong>{names[c][1]} <small className="hint" lang="en">{names[c][0]}</small></strong><b>{feedback.criteria[c].band.toFixed(1)}</b><p>{feedback.criteria[c].comment}</p></li>)}</ul>
      {feedback.nextSteps.length > 0 && <><h3>Lần sau nên làm</h3><ol className="le-list-plain">{feedback.nextSteps.map((s) => <li key={s}>{s}</li>)}</ol></>}
      {feedback.strengths.length > 0 && <><h3>Điểm tốt</h3><ul className="le-list-plain">{feedback.strengths.map((s) => <li key={s}>{s}</li>)}</ul></>}
      <h3>Bài đã chấm</h3>
      <div className="reading le-marked" lang="en">{lines.map((line, i) => <p key={i}>{line.map((p, j) => (p.wrong ? <mark key={j}>{p.text}</mark> : p.text))}</p>)}</div>
      <h3>Lỗi cần sửa ({feedback.edits.length})</h3>
      {feedback.edits.length === 0 ? <p>Không thấy lỗi nào đáng kể.</p> : (
        <ul className="le-edits">{feedback.edits.map((e, i) => <li key={i}><span lang="en"><del>{e.wrong}</del> <ins>{e.right}</ins></span><small>{MISTAKE_NAMES[e.type] ?? e.type}</small><span>{e.why}</span></li>)}</ul>
      )}
    </section>
  )
}
