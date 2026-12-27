import { use, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { NotedWords } from '../components/NotedWords.tsx'
import { WordPanel } from '../components/WordPanel.tsx'
import { LookupButton } from '../components/WordSearch.tsx'
import { WordLookup } from '../components/WordLookup.tsx'
import { Bar, clock } from '../components/ui.tsx'
import { loadLessons } from '../lib/data.ts'
import { estimateBand, isCorrect, type Answers } from '../lib/grade.ts'
import { TYPE_NAMES } from '../lib/names.ts'
import { gradeLesson, nextLesson } from '../lib/practice.ts'
import { lessonKey, useSaved, useSavedSeconds } from '../lib/saved.ts'
import { clearWrong, savePartial, saveResult, useProgress } from '../lib/store.ts'
import type { Question, TextLesson } from '../types.ts'

const GUIDE: Record<Question['type'], string> = {
  mcq: 'Chọn một đáp án đúng.',
  tfng: 'TRUE nếu bài nói đúng như vậy, FALSE nếu bài nói ngược lại, NOT GIVEN nếu bài không đề cập.',
  gap: 'Điền tối đa ba từ lấy nguyên từ bài.',
  heading: 'Chọn tiêu đề phù hợp nhất cho mỗi đoạn. Có hai tiêu đề thừa.',
}

const SIZES = [['Nhỏ', '1.0625rem'], ['Vừa', '1.1875rem'], ['Lớn', '1.375rem']] as const

/** One go at the lesson. `asked` holds question indexes: all, one type, or only those that were wrong. */
type Round = { answers: Answers; asked: number[]; fixing: boolean; submitted: boolean }

export function TextLessonView({ lesson, type }: { lesson: TextLesson; type: string }) {
  const { questions } = lesson
  const ofType = questions.flatMap((q, i) => (q.type === type ? i : []))
  // An address with a type this lesson does not have shows the whole lesson.
  const focused = ofType.length > 0
  const everything = focused ? ofType : questions.map((_, i) => i)
  const key = lessonKey(lesson.id, focused ? type : '')
  const [round, setRound] = useSaved<Round>(key, { answers: {}, asked: everything, fixing: false, submitted: false })
  const { answers, asked, fixing, submitted } = round
  const [seconds, resetSeconds] = useSavedSeconds(`${key}:seconds`, !submitted)
  const [size, setSize] = useSaved('vo-anh:text-size', 0, localStorage)
  // An object, so asking for the same quote again still scrolls to it.
  const [shown, setShown] = useState({ quote: '' })
  const { quote } = shown
  const lessons = use(loadLessons())
  const { results, goal } = useProgress()
  const justSubmitted = useRef(false)
  const resultRef = useRef<HTMLDivElement>(null)
  const markRef = useRef<HTMLElement>(null)
  const answered = asked.filter((i) => answers[i]?.trim()).length
  const { right, types, wrong } = gradeLesson(lesson, answers, asked)
  const listening = lesson.skill === 'listening'
  const from = { to: `/lesson/${lesson.id}`, title: lesson.title }
  const showText = !listening || submitted
  const next = submitted ? nextLesson(lessons.filter((l) => l.skill === lesson.skill && l.id !== lesson.id && (!focused || (l.types?.includes(type as Question['type']) ?? true))), results, goal?.band) : undefined

  // Not after a reload, which should not move the reader.
  useEffect(() => { if (submitted && justSubmitted.current) resultRef.current?.focus() }, [submitted])
  useEffect(() => { if (quote) markRef.current?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, [shown, quote])

  function submit() {
    if (answered < asked.length && !confirm(`Còn ${asked.length - answered} câu chưa trả lời. Vẫn nộp bài?`)) return
    // Answers given after seeing the solutions say nothing about the learner's level, so they only clear the notebook.
    if (fixing) asked.forEach((i) => { if (isCorrect(questions[i]!, answers[i])) clearWrong(lesson.id, i + 1) })
    else if (focused) savePartial(lesson.id, asked.map((i) => i + 1), types, wrong)
    else saveResult(lesson.id, right, questions.length, types, wrong)
    justSubmitted.current = true
    setRound((r) => ({ ...r, submitted: true }))
  }

  function restart(only: number[], fix: boolean) {
    setRound({ answers: {}, asked: only, fixing: fix, submitted: false })
    setShown({ quote: '' }); resetSeconds()
    window.scrollTo(0, 0)
  }

  return (
    <div className="le-text" style={{ '--le-size': (SIZES[size] ?? SIZES[0])[1] } as CSSProperties}>
      <div className="le-tools">
        {fixing ? <p className="le-focus">Bạn đang sửa {asked.length} câu đã sai. Điểm lần đầu vẫn được giữ.</p>
          : focused && <p className="le-focus">Chỉ luyện dạng <strong>{TYPE_NAMES[type as Question['type']]}</strong>, {asked.length} câu. <Link to={`/lesson/${lesson.id}`}>Làm cả bài</Link></p>}
        <LookupButton from={from} texts={showText ? lesson.paragraphs : undefined} />
        <div className="le-seg" role="group" aria-label="Cỡ chữ">
          <span aria-hidden="true">Cỡ chữ</span>
          {SIZES.map(([name], i) => <button key={name} type="button" aria-pressed={size === i} onClick={() => setSize(i)}>{name}</button>)}
        </div>
      </div>
      {listening && lesson.audio && (
        <>
          <Player src={lesson.audio} />
          <p className="le-hint">{submitted ? 'Nghe lại và đối chiếu với lời thoại.' : 'Đọc lướt câu hỏi trước khi bấm nghe. Lời thoại hiện ra sau khi nộp bài.'}</p>
        </>
      )}
      <div className={showText ? 'split' : 'single'}>
        {showText && (
          <WordLookup from={from}>
            <article className="passage reading" lang="en" tabIndex={0} aria-label={listening ? 'Lời thoại' : 'Bài đọc'}>
              <p className="hint" lang="vi">Bấm đúp vào một từ, hoặc bôi đen một cụm, để tra và ghi lại. Trên điện thoại, nhấn giữ.</p>
              <NotedWords to={from.to} quote={quote} />
              {lesson.paragraphs.map((p, i) => {
                const at = quote ? p.indexOf(quote) : -1
                return (
                  <p key={i}>
                    {!listening && <b className="letter">{String.fromCharCode(65 + i)}</b>} {/* The space keeps a double click on the first word from taking the letter too. */}
                    {at < 0 ? p : <>{p.slice(0, at)}<mark ref={markRef}>{quote}</mark>{p.slice(at + quote.length)}</>}
                  </p>
                )
              })}
              <footer lang="vi">
                {listening ? 'Nguồn: ' : 'Phỏng theo '}<a href={lesson.source.url} target="_blank" rel="noreferrer">{lesson.source.title}</a>, {lesson.source.name}. {lesson.source.license}.
              </footer>
            </article>
          </WordLookup>
        )}

        <form className="questions" onSubmit={(e) => { e.preventDefault(); submit() }}>
          {submitted && (
            <div className="scorecard le-score" ref={resultRef} tabIndex={-1}>
              <p className="big">{right}/{asked.length}</p>
              <p role="status">{fixing ? `Đã sửa đúng ${right} trên ${asked.length} câu.` : focused ? `Đúng ${right} trên ${asked.length} câu, trong ${clock(seconds)}.` : <>Tương đương band <strong>{estimateBand(right, asked.length).toFixed(1)}</strong> (ước lượng), trong {clock(seconds)}.</>}</p>
              {!focused && !fixing && (
                <ul className="le-types" aria-label="Kết quả theo dạng câu">
                  {Object.entries(types).sort(([, a], [, b]) => a[0] / a[1] - b[0] / b[1]).map(([t, [ok, total]]) => (
                    <li key={t}><span>{TYPE_NAMES[t as Question['type']]}</span><span className={ok < total ? 'le-lost' : ''}>{ok < total ? `sai ${total - ok}/${total}` : `đúng cả ${total}`}</span><Bar value={ok / total} /></li>
                  ))}
                </ul>
              )}
              <div className="le-after">
                {wrong.length > 0 && <p className="hint">Câu sai đã được ghi vào <Link to="/mistakes">sổ câu sai</Link>.</p>}
                {wrong.length === 0 && next && <p>Bài tiếp theo: <span lang="en" className="answer">{next.title}</span> ({next.level})</p>}
                <div className="actions">
                  {wrong.length > 0 && <button type="button" className="btn primary" onClick={() => restart(wrong.map((w) => w.n - 1), true)}>Sửa {wrong.length} câu sai</button>}
                  {next && <Link className={wrong.length ? 'btn' : 'btn primary'} to={`/lesson/${next.id}${focused ? `?type=${type}` : ''}`}>Bài tiếp theo</Link>}
                  <button type="button" className="link" onClick={() => restart(everything, false)}>Làm lại</button>
                </div>
              </div>
            </div>
          )}
          {submitted && <WordPanel texts={lesson.paragraphs} level={lesson.level} from={from} />}
          {asked.map((i, at) => {
            const q = questions[i]!
            return (
              <div key={i}>
                {questions[asked[at - 1]!]?.type !== q.type && <p className="guide">{GUIDE[q.type]}</p>}
                <QuestionView
                  q={q} n={i + 1} value={answers[i] ?? ''} submitted={submitted} hasText={showText}
                  onChange={(v) => setRound((r) => ({ ...r, answers: { ...r.answers, [i]: v } }))} onQuote={() => setShown({ quote: q.evidence })}
                />
              </div>
            )
          })}
          <div className="submitbar">
            <ol aria-label="Các câu hỏi">
              {asked.map((i) => {
                const state = submitted ? (isCorrect(questions[i]!, answers[i]) ? 'right' : 'wrong') : answers[i]?.trim() ? 'filled' : ''
                const text = { right: 'đúng', wrong: 'sai', filled: 'đã trả lời', '': 'chưa trả lời' }[state]
                return <li key={i}><button type="button" className={state} aria-label={`Câu ${i + 1}, ${text}`} onClick={() => document.getElementById(`q${i + 1}`)?.scrollIntoView({ block: 'center' })}>{i + 1}</button></li>
              })}
            </ol>
            <span className={!focused && !fixing && seconds > lesson.minutes * 60 ? 'time over' : 'time'}>{clock(seconds)}{!focused && !fixing && ` / ${lesson.minutes}:00`}</span>
            {!submitted && <button className="btn primary">Nộp bài</button>}
          </div>
        </form>
      </div>
    </div>
  )
}

function Player({ src }: { src: string }) {
  const audio = useRef<HTMLAudioElement>(null)
  const [speed, setSpeed] = useState('1')
  const skip = (by: number) => { if (audio.current) audio.current.currentTime = Math.max(0, audio.current.currentTime + by) }
  function change(value: string) {
    setSpeed(value)
    // Loading resets the speed to the default one, and with preload="none" that happens on the first play.
    if (audio.current) audio.current.defaultPlaybackRate = audio.current.playbackRate = Number(value)
  }
  return (
    <div className="le-player">
      <audio ref={audio} controls preload="none" src={src}>Trình duyệt không phát được audio.</audio>
      <button type="button" className="btn" onClick={() => skip(-5)}>Lùi 5 giây</button>
      <button type="button" className="btn" onClick={() => skip(5)}>Tới 5 giây</button>
      <label>Tốc độ
        <select value={speed} onChange={(e) => change(e.target.value)}>
          {['0.75', '0.9', '1', '1.25', '1.5'].map((s) => <option key={s} value={s}>{s}x</option>)}
        </select>
      </label>
    </div>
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
