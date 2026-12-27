import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { isRight, numbersOf, questionsOf } from '../../lib/exam.ts'
import type { Exam, ExamQuestion, Mark, QuestionGroup } from '../../types.ts'
import { Highlighter, spotUnder, type OpenMark } from './Highlighter.tsx'
import { PaperContext, type Paper } from './paper.tsx'
import { WordLookup } from '../WordLookup.tsx'
import { Passage, type Target } from './Passage.tsx'
import { GroupView } from './Questions.tsx'

const SIZES = [1, 1.125, 1.25, 1.5]
const SIZE_KEY = 'vo-anh:exam-text'
const NONE: never[] = []

export type Jump = { n: number }

type Props = {
  exam: Exam
  section: number
  setSection: (section: number) => void
  answers: Record<number, string>
  answer?: (n: number, value: string) => void
  flags?: number[]
  toggleFlag?: (n: number) => void
  marks?: Mark[]
  /** Highlighting is off without it. */
  setMarks?: (marks: Mark[]) => void
  checked: (n: number) => boolean
  review?: boolean
  /** Question to move to; also set from outside, such as by the submit dialog. */
  jump: Jump | null
  setJump: (jump: Jump | null) => void
  onExit: () => void
  /** Clock and main button of the top bar. */
  bar: ReactNode
  /** Player and notices between the top bar and the text. */
  strip?: ReactNode
  playAt?: (seconds: number) => void
  afterGroup?: (group: QuestionGroup) => ReactNode
}

export function Workspace(props: Props) {
  const { exam, section, setSection, answers, flags = NONE, marks = NONE, setMarks, checked, review = false, jump, setJump, playAt } = props
  const [tab, setTab] = useState<'text' | 'questions'>('text')
  const [left, setLeft] = useState(50)
  const [size, setSize] = useState(() => Number(localStorage.getItem(SIZE_KEY)) || 0)
  const [focused, setFocused] = useState(0)
  const [target, setTarget] = useState<Target | null>(null)
  const [open, setOpen] = useState<OpenMark | null>(null)
  const panes = useRef<HTMLDivElement>(null)
  const questions = useRef<HTMLDivElement>(null)
  const row = useRef<HTMLOListElement>(null)

  const listening = exam.skill === 'listening'
  const split = !listening || review
  const part = exam.sections[section]!
  const numbers = numbersOf(part)
  const current = numbers.includes(focused) ? focused : numbers[0]!
  const all = exam.sections.flatMap(numbersOf)
  const byNumber = new Map(exam.sections.flatMap(questionsOf).map((q) => [q.n, q]))
  const wrong = (n: number) => !isRight(byNumber.get(n)!, answers[n])
  // A review steps through the mistakes only, unless there are none.
  const stops = review && all.some(wrong) ? all.filter(wrong) : all
  const previous = stops.findLast((n) => n < current)
  const next = stops.find((n) => n > current)

  useEffect(() => {
    if (!jump) return
    const home = exam.sections.findIndex((s) => numbersOf(s).includes(jump.n))
    if (home < 0) return setJump(null)
    if (home !== section) return setSection(home)
    const box = questions.current!.querySelector<HTMLElement>(`[data-q="${jump.n}"]`)
    box?.scrollIntoView({ block: 'center' })
    const control = box?.querySelector<HTMLElement>('input:checked') ?? box?.querySelector<HTMLElement>('input, select')
    setTab('questions'); setFocused(jump.n); setJump(null)
    // The questions tab may still be hidden on phones, and hidden fields cannot take the focus.
    requestAnimationFrame(() => control?.focus({ preventScroll: true }))
  }, [jump, section])

  // Moves the row of numbers only; scrollIntoView could also move the page.
  useEffect(() => {
    const now = row.current?.querySelector<HTMLElement>('[aria-current]')
    if (now) row.current!.scrollLeft = now.parentElement!.offsetLeft - row.current!.clientWidth / 2 + now.offsetWidth / 2
  }, [current])
  useEffect(() => { setTarget(null); setOpen(null) }, [section])
  useEffect(() => { localStorage.setItem(SIZE_KEY, String(size)) }, [size])

  function show(q: ExamQuestion) {
    const at = part.paragraphs.findIndex((p) => p.text.includes(q.evidence))
    setTarget({ q, at })
    if (split) setTab('text')
    const start = part.paragraphs[at]?.at
    if (start !== undefined) playAt?.(start)
  }

  const paper: Paper = {
    marks: marks.filter((m) => m.section === section), openMark: (mark, el) => setOpen({ mark, spot: spotUnder(el.getBoundingClientRect()) }),
    answers, answer: props.answer ?? (() => {}), checked, show, listening,
  }

  function drag(e: React.PointerEvent) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const box = panes.current!.getBoundingClientRect()
    setLeft(Math.round(Math.min(75, Math.max(25, ((e.clientX - box.left) / box.width) * 100))))
  }
  function nudge(e: React.KeyboardEvent) {
    const to = { ArrowLeft: left - 5, ArrowRight: left + 5, Home: 25, End: 75 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    setLeft(Math.min(75, Math.max(25, to)))
  }

  const stateOf = (n: number) => {
    if (review) return wrong(n) ? 'wrong' : 'right'
    return answers[n]?.trim() ? 'filled' : ''
  }
  const STATE = { right: 'đúng', wrong: 'sai', filled: 'đã trả lời', '': 'chưa trả lời' }

  const passage = <Passage section={part} target={target} onPlay={listening ? playAt : undefined} />

  return (
    <PaperContext value={paper}>
      <div className="ex-room" style={{ '--ex-size': SIZES[size], '--ex-left': `${left}%` } as CSSProperties}>
        <header className="ex-top">
          <button type="button" className="btn" onClick={props.onExit}>Thoát</button>
          <h1 lang="en">{exam.title}</h1>
          <div className="ex-size" role="group" aria-label="Cỡ chữ">
            <button type="button" aria-label="Chữ nhỏ hơn" disabled={size === 0} onClick={() => setSize(size - 1)}>A-</button>
            <button type="button" aria-label="Chữ to hơn" disabled={size === SIZES.length - 1} onClick={() => setSize(size + 1)}>A+</button>
          </div>
          {props.bar}
        </header>
        <div className="ex-strip">{props.strip}</div>
        {split && (
          <div className="ex-tabs" role="group" aria-label="Phần hiển thị">
            <button type="button" aria-pressed={tab === 'text'} onClick={() => setTab('text')}>{listening ? 'Lời thoại' : 'Bài đọc'}</button>
            <button type="button" aria-pressed={tab === 'questions'} onClick={() => setTab('questions')}>Câu hỏi {numbers[0]}–{numbers.at(-1)}</button>
          </div>
        )}
        <div className={split ? 'ex-panes two' : 'ex-panes'} data-tab={tab} ref={panes}>
          {split && (
            <>
              <div className="ex-pane text" key={`t${section}`} tabIndex={0} role="region" aria-label={listening ? 'Lời thoại' : 'Bài đọc'}>
                {review ? (
                  <WordLookup from={{ to: `/exam/${exam.id}`, title: exam.title }}>
                    <p className="hint">Bấm đúp vào một từ, hoặc bôi đen một cụm, để tra và ghi lại. Trên điện thoại, nhấn giữ.</p>
                    {passage}
                  </WordLookup>
                ) : passage}
              </div>
              <div
                className="ex-divider" role="separator" tabIndex={0} aria-orientation="vertical" aria-label="Độ rộng bài đọc" aria-valuenow={left} aria-valuemin={25} aria-valuemax={75}
                onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={drag} onKeyDown={nudge}
              ><i /></div>
            </>
          )}
          <div
            className="ex-pane questions" key={`q${section}`} ref={questions} role="region" aria-label="Câu hỏi"
            onFocusCapture={(e) => { const n = (e.target as HTMLElement).closest<HTMLElement>('[data-q]')?.dataset.q; if (n) setFocused(Number(n)) }}
          >
            {!split && <h2 className="ex-parttitle" lang="en">{part.title}</h2>}
            {part.groups.map((group, g) => <GroupView key={g} group={group} g={g}>{props.afterGroup?.(group)}</GroupView>)}
          </div>
        </div>
        <nav className="ex-bottom" aria-label="Câu hỏi">
          <div className="ex-parts">
            {exam.sections.map((s, i) => {
              const own = numbersOf(s)
              const done = review ? own.filter((n) => !wrong(n)).length : own.filter((n) => answers[n]?.trim()).length
              const name = exam.sections.length > 1 ? `Phần ${i + 1}` : 'Phần này'
              return (
                <button key={i} type="button" aria-current={i === section ? 'true' : undefined} aria-label={`${name}, ${review ? 'đúng' : 'đã trả lời'} ${done} trên ${own.length} câu`} onClick={() => setSection(i)}>
                  {name} <span>{done}/{own.length}</span>
                </button>
              )
            })}
          </div>
          <ol className="ex-numbers" ref={row}>
            {numbers.map((n) => {
              const flagged = flags.includes(n)
              return (
                <li key={n}>
                  <button
                    type="button" className={`${stateOf(n)}${flagged ? ' flagged' : ''}`} aria-current={n === current ? 'true' : undefined}
                    aria-label={`Câu ${n}, ${STATE[stateOf(n)]}${flagged ? ', đã đánh dấu xem lại' : ''}`} onClick={() => setJump({ n })}
                  >{n}</button>
                </li>
              )
            })}
          </ol>
          <div className="ex-moves">
            {props.toggleFlag && <button type="button" className="btn" aria-pressed={flags.includes(current)} onClick={() => props.toggleFlag!(current)}>{flags.includes(current) ? 'Bỏ dấu' : 'Đánh dấu'} câu {current}</button>}
            <button type="button" className="btn" disabled={previous === undefined} onClick={() => setJump({ n: previous! })}>{stops === all ? 'Câu trước' : 'Lỗi trước'}</button>
            <button type="button" className="btn" disabled={next === undefined} onClick={() => setJump({ n: next! })}>{stops === all ? 'Câu sau' : 'Lỗi sau'}</button>
          </div>
        </nav>
        {setMarks && <Highlighter root={panes} section={section} marks={marks} onChange={setMarks} open={open} setOpen={setOpen} />}
      </div>
    </PaperContext>
  )
}
