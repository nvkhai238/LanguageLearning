import type { ReactNode } from 'react'
import { answerText, choicesOf, isPlain, isRight, parseGaps } from '../../lib/exam.ts'
import type { ExamQuestion, Layout, Option, QuestionGroup } from '../../types.ts'
import { Text, blockId, usePaper } from './paper.tsx'

/** All questions that share one instruction. */
export function GroupView({ group, g, children }: { group: QuestionGroup; g: number; children?: ReactNode }) {
  const { checked } = usePaper()
  const { layout, options, questions } = group
  const numbers = questions.map((q) => q.n)
  const [first, last] = [Math.min(...numbers), Math.max(...numbers)]
  const placed = new Set(layout ? textsOf(layout).flatMap((t) => parseGaps(t)).filter((p) => typeof p === 'number') : [])
  const loose = questions.filter((q) => !placed.has(q.n))
  const fixed = questions.filter((q) => placed.has(q.n) && checked(q.n))
  const list = options && !options.every(isPlain) && !questions.every((q) => q.options) ? options : null
  return (
    <section className="ex-group" lang="en" aria-labelledby={`g${first}`}>
      <h2 id={`g${first}`}>{first === last ? `Question ${first}` : `Questions ${first}–${last}`}</h2>
      <p className="ex-instruction"><Text id={blockId(g, 0)}>{group.instruction}</Text></p>
      {list && (
        <ul className="ex-list">
          {list.map((o, i) => <li key={o.key}><b>{o.key}</b><Text id={blockId(g, 900, i)}>{o.text}</Text></li>)}
        </ul>
      )}
      {group.image && <img className="ex-image" src={group.image.src} alt={group.image.alt} />}
      {layout && <LayoutView layout={layout} group={group} g={g} />}
      {loose.map((q) => <QuestionView key={q.n} q={q} group={group} g={g} i={questions.indexOf(q)} />)}
      {fixed.length > 0 && <div className="ex-fixes">{fixed.map((q) => <Correction key={q.n} q={q} group={group} numbered />)}</div>}
      {children}
    </section>
  )
}

const textsOf = (layout: Layout) => (layout.kind === 'table' ? [...layout.columns, ...layout.rows.flat()] : layout.lines)

function LayoutView({ layout, group, g }: { layout: Layout; group: QuestionGroup; g: number }) {
  const line = (text: string, part: number, offset = 0) => <GapLine text={text} group={group} id={(piece) => blockId(g, part, offset + piece)} />
  const title = layout.title && <Text id={blockId(g, 0, 1)}>{layout.title}</Text>
  if (layout.kind === 'table') {
    return (
      <div className="ex-tablewrap" tabIndex={0} role="region" aria-label={layout.title || 'Table'}>
        <table>
          {title && <caption>{title}</caption>}
          <thead><tr>{layout.columns.map((c, i) => <th key={i} scope="col">{line(c, 1, i * 20)}</th>)}</tr></thead>
          <tbody>{layout.rows.map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c}>{line(cell, 2 + r, c * 20)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    )
  }
  // Outline notes mark their points with "- "; the lines between them are headings.
  const outline = layout.lines.some((text) => text.startsWith('- '))
  const List = layout.kind === 'flow_chart' ? 'ol' : 'ul'
  return (
    <div className={layout.kind === 'flow_chart' ? 'ex-flow' : 'ex-notes'}>
      {title && <h3>{title}</h3>}
      <List>{layout.lines.map((text, i) => <li key={i} className={outline && !text.startsWith('- ') ? 'head' : undefined}>{line(text.replace(/^- /, ''), 1 + i)}</li>)}</List>
    </div>
  )
}

function GapLine({ text, group, id, own }: { text: string; group: QuestionGroup; id: (piece: number) => number; own?: number }) {
  return parseGaps(text, own).map((part, i) => (typeof part === 'number' ? <Gap key={i} n={part} group={group} /> : <Text key={i} id={id(i)}>{part}</Text>))
}

function Gap({ n, group }: { n: number; group: QuestionGroup }) {
  const { answers, answer, checked } = usePaper()
  const q = group.questions.find((x) => x.n === n)
  if (!q) return <span>[{n}]</span>
  const value = answers[n] ?? ''
  const mark = checked(n) ? (isRight(q, value) ? ' right' : ' wrong') : ''
  const choices = choicesOf(group, q)
  return (
    <span className={`ex-gap${mark}`} data-q={n}>
      <b aria-hidden="true">{n}</b>
      {choices ? (
        <select value={value} disabled={checked(n)} onChange={(e) => answer(n, e.target.value)} aria-label={`Câu ${n}`}>
          <option value="">Chọn</option>
          {choices.map((o) => <option key={o.key} value={o.key}>{answerText(choices, o.key)}</option>)}
        </select>
      ) : (
        <input value={value} placeholder=" " readOnly={checked(n)} onChange={(e) => answer(n, e.target.value)} aria-label={`Câu ${n}`} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
      )}
    </span>
  )
}

function QuestionView({ q, group, g, i }: { q: ExamQuestion; group: QuestionGroup; g: number; i: number }) {
  const { answers, checked } = usePaper()
  const choices = choicesOf(group, q)
  const inline = q.prompt.includes('{{gap}}')
  const state = checked(q.n) ? (isRight(q, answers[q.n]) ? ' right' : ' wrong') : ''
  const prompt = inline
    ? <p><GapLine text={q.prompt} own={q.n} group={group} id={(piece) => blockId(g, 500 + i, piece)} /></p>
    : <p id={`p${q.n}`}><b className="ex-n">{q.n}</b><Text id={blockId(g, 500 + i)}>{q.prompt}</Text></p>
  return (
    <div className={`ex-question${state}`} {...(inline ? {} : { 'data-q': q.n })}>
      {prompt}
      {!inline && (choices ? <Choices q={q} choices={choices} g={g} i={i} /> : <div className="ex-short"><Gap n={q.n} group={group} /></div>)}
      {checked(q.n) && <Correction q={q} group={group} />}
    </div>
  )
}

/** One click per answer: full choices for multiple choice, a row of keys when the texts are listed above. */
function Choices({ q, choices, g, i }: { q: ExamQuestion; choices: Option[]; g: number; i: number }) {
  const { answers, answer, checked } = usePaper()
  const full = q.options !== null && !choices.every(isPlain)
  return (
    <div role="radiogroup" aria-labelledby={`p${q.n}`} className={full ? 'ex-choices' : 'ex-keys'}>
      {choices.map((o, c) => (
        <label key={o.key} className={checked(q.n) && isRight(q, o.key) ? 'key' : ''}>
          <input type="radio" name={`q${q.n}`} value={o.key} checked={answers[q.n] === o.key} disabled={checked(q.n)} onChange={() => answer(q.n, o.key)} />
          <b>{o.key}</b>
          {full ? <Text id={blockId(g, 700 + i, c)}>{o.text}</Text> : !isPlain(o) && <span className="visually-hidden">{o.text}</span>}
        </label>
      ))}
    </div>
  )
}

function Correction({ q, group, numbered }: { q: ExamQuestion; group: QuestionGroup; numbered?: boolean }) {
  const { answers, show, listening } = usePaper()
  const given = answers[q.n]?.trim() ?? ''
  const ok = isRight(q, given)
  const choices = choicesOf(group, q)
  const others = q.answers.slice(1)
  return (
    <div className={ok ? 'ex-fix right' : 'ex-fix wrong'} lang="vi">
      <p>
        <strong>{numbered && `Câu ${q.n}: `}{ok ? 'Đúng' : given ? 'Sai' : 'Chưa trả lời'}.</strong>
        {!ok && given && <> Bạn trả lời: <s lang="en">{answerText(choices, given)}</s>.</>}
        {' '}Đáp án: <b lang="en">{answerText(choices, q.answers[0] ?? '')}</b>{others.length > 0 && !choices && <> (hoặc <span lang="en">{others.join(', ')}</span>)</>}
      </p>
      {q.explanation && <p>{q.explanation}</p>}
      {q.evidence && <button type="button" className="link" onClick={() => show(q)}>{listening ? 'Nghe lại đoạn này' : 'Xem trong bài'}</button>}
    </div>
  )
}
