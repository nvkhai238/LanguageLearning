import { useEffect, useRef, useState } from 'react'
import { clock, useSeconds } from '../components/ui.tsx'
import { estimateBand, isCorrect, score, type Answers } from '../lib/grade.ts'
import { saveResult } from '../lib/store.ts'
import type { Question, TextLesson } from '../types.ts'

const GUIDE: Record<Question['type'], string> = {
  mcq: 'Chọn một đáp án đúng.',
  tfng: 'TRUE nếu bài nói đúng như vậy, FALSE nếu bài nói ngược lại, NOT GIVEN nếu bài không đề cập.',
  gap: 'Điền tối đa ba từ lấy nguyên từ bài.',
  heading: 'Chọn tiêu đề phù hợp nhất cho mỗi đoạn. Có hai tiêu đề thừa.',
}

export function TextLessonView({ lesson }: { lesson: TextLesson }) {
  const [answers, setAnswers] = useState<Answers>({})
  const [submitted, setSubmitted] = useState(false)
  // An object, so asking for the same quote again still scrolls to it.
  const [shown, setShown] = useState({ quote: '' })
  const { quote } = shown
  const [seconds, setSeconds] = useSeconds(!submitted)
  const resultRef = useRef<HTMLDivElement>(null)
  const markRef = useRef<HTMLElement>(null)
  const { questions } = lesson
  const answered = questions.filter((_, i) => answers[i]?.trim()).length
  const right = score(questions, answers)
  const listening = lesson.skill === 'listening'
  const showText = !listening || submitted

  useEffect(() => { if (submitted) resultRef.current?.focus() }, [submitted])
  useEffect(() => { if (quote) markRef.current?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, [shown, quote])

  function submit() {
    if (answered < questions.length && !confirm(`Còn ${questions.length - answered} câu chưa trả lời. Vẫn nộp bài?`)) return
    saveResult(lesson.id, right, questions.length)
    setSubmitted(true)
  }

  function retry() {
    setAnswers({}); setSubmitted(false); setShown({ quote: '' }); setSeconds(0)
    window.scrollTo(0, 0)
  }

  return (
    <>
      {listening && lesson.audio && (
        <div className="player">
          <audio controls preload="none" src={lesson.audio}>Trình duyệt không phát được audio.</audio>
          <p>{submitted ? 'Nghe lại và đối chiếu với lời thoại.' : 'Đọc lướt câu hỏi trước khi bấm nghe. Lời thoại hiện ra sau khi nộp bài.'}</p>
        </div>
      )}
      <div className={showText ? 'split' : 'single'}>
        {showText && (
          <article className="passage reading" lang="en" tabIndex={0} aria-label={listening ? 'Lời thoại' : 'Bài đọc'}>
            {lesson.paragraphs.map((p, i) => {
              const at = quote ? p.indexOf(quote) : -1
              return (
                <p key={i}>
                  {!listening && <b className="letter">{String.fromCharCode(65 + i)}</b>}
                  {at < 0 ? p : <>{p.slice(0, at)}<mark ref={markRef}>{quote}</mark>{p.slice(at + quote.length)}</>}
                </p>
              )
            })}
            <footer lang="vi">
              {listening ? 'Nguồn: ' : 'Phỏng theo '}<a href={lesson.source.url} target="_blank" rel="noreferrer">{lesson.source.title}</a>, {lesson.source.name}. {lesson.source.license}.
            </footer>
          </article>
        )}

        <form className="questions" onSubmit={(e) => { e.preventDefault(); submit() }}>
          {submitted && (
            <div className="scorecard" ref={resultRef} tabIndex={-1} role="status">
              <p className="big">{right}/{questions.length}</p>
              <p>Tương đương band <strong>{estimateBand(right, questions.length).toFixed(1)}</strong> (ước lượng), trong {clock(seconds)}.</p>
              <button type="button" className="btn" onClick={retry}>Làm lại</button>
            </div>
          )}
          {questions.map((q, i) => (
            <div key={i}>
              {questions[i - 1]?.type !== q.type && <p className="guide">{GUIDE[q.type]}</p>}
              <QuestionView
                q={q} n={i + 1} value={answers[i] ?? ''} submitted={submitted} hasText={showText}
                onChange={(v) => setAnswers((a) => ({ ...a, [i]: v }))} onQuote={() => setShown({ quote: q.evidence })}
              />
            </div>
          ))}
          <div className="submitbar">
            <ol aria-label="Các câu hỏi">
              {questions.map((q, i) => {
                const state = submitted ? (isCorrect(q, answers[i]) ? 'right' : 'wrong') : answers[i]?.trim() ? 'filled' : ''
                const text = { right: 'đúng', wrong: 'sai', filled: 'đã trả lời', '': 'chưa trả lời' }[state]
                return <li key={i}><button type="button" className={state} aria-label={`Câu ${i + 1}, ${text}`} onClick={() => document.getElementById(`q${i + 1}`)?.scrollIntoView({ block: 'center' })}>{i + 1}</button></li>
              })}
            </ol>
            <span className={seconds > lesson.minutes * 60 ? 'time over' : 'time'}>{clock(seconds)} / {lesson.minutes}:00</span>
            {!submitted && <button className="btn primary">Nộp bài</button>}
          </div>
        </form>
      </div>
    </>
  )
}

type ViewProps = { q: Question; n: number; value: string; submitted: boolean; hasText: boolean; onChange: (v: string) => void; onQuote: () => void }

function QuestionView({ q, n, value, submitted, hasText, onChange, onQuote }: ViewProps) {
  const ok = isCorrect(q, value)
  const [before, after] = q.prompt.split('____')
  return (
    <fieldset id={`q${n}`} className={submitted ? (ok ? 'question right' : 'question wrong') : 'question'}>
      <legend className="visually-hidden">Câu {n}</legend>
      <div className="prompt" lang="en">
        <b aria-hidden="true">{n}</b>
        {q.type === 'gap' ? (
          <p>{before}<input value={value} onChange={(e) => onChange(e.target.value)} readOnly={submitted} aria-label={`Đáp án câu ${n}`} autoComplete="off" autoCapitalize="off" spellCheck={false} />{after}</p>
        ) : q.type === 'heading' ? (
          <label>{q.prompt}
            <select value={value} onChange={(e) => onChange(e.target.value)} disabled={submitted}>
              <option value="">Chọn tiêu đề</option>
              {q.options.map((o) => <option key={o}>{o}</option>)}
            </select>
          </label>
        ) : <p>{q.prompt}</p>}
      </div>
      {(q.type === 'mcq' || q.type === 'tfng') && (
        <div className={`options ${q.type}`} lang="en">
          {q.options.map((o) => (
            <label key={o} className={submitted && q.answer[0] === o ? 'key' : ''}>
              <input type="radio" name={`q${n}`} value={o} checked={value === o} onChange={() => onChange(o)} disabled={submitted} />
              <span>{o}</span>
            </label>
          ))}
        </div>
      )}
      {submitted && (
        <div className="correction">
          <p><strong>{ok ? 'Đúng' : value.trim() ? 'Sai' : 'Chưa trả lời'}.</strong> Đáp án: <span lang="en" className="answer">{q.answer[0]}</span></p>
          <p>{q.explanation}</p>
          {q.evidence && hasText && <button type="button" className="link" onClick={onQuote}>Xem trong bài</button>}
        </div>
      )}
    </fieldset>
  )
}
