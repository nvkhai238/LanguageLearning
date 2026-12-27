import './Mistakes.css'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon.tsx'
import { Cover, SKILL_NAMES, Select, SkillMark } from '../components/ui.tsx'
import { isRight } from '../lib/exam.ts'
import { TYPE_NAMES } from '../lib/names.ts'
import { clearMistake, clearWrong, useProgress, type SavedMistake } from '../lib/store.ts'
import { MISTAKE_NAMES, markMistakes } from '../lib/tutor.ts'
import { SKILLS, type ExamQuestion, type WrongAnswer } from '../types.ts'

const PAGE = 15
const typeName = (type: string) => (TYPE_NAMES as Record<string, string>)[type] ?? MISTAKE_NAMES[type] ?? type
const isAnswer = (answers: string[], value: string) => isRight({ answers } as ExamQuestion, value)
const day = (at: string) => new Date(at.length === 10 ? `${at}T00:00` : at).toLocaleDateString('vi-VN')

export function Mistakes() {
  const { wrong, mistakes } = useProgress()
  const [params, setParams] = useSearchParams()
  const skill = params.get('skill') ?? ''
  const type = params.get('type') ?? ''
  const [size, setSize] = useState(PAGE)

  const ofSkill = skill === 'grammar' ? [] : wrong.filter((w) => !skill || w.skill === skill)
  const ofGrammar = skill && skill !== 'grammar' ? [] : mistakes
  const types = [...new Set([...ofSkill, ...ofGrammar].map((m) => m.type as string))]
  const questions = ofSkill.filter((w) => !type || w.type === type)
  const grammar = ofGrammar.filter((m) => !type || m.type === type)

  function set(key: 'skill' | 'type', value: string) {
    setSize(PAGE)
    setParams((p) => {
      value ? p.set(key, value) : p.delete(key)
      // A type of one skill may not exist in another.
      if (key === 'skill') p.delete('type')
      return p
    }, { replace: true })
  }

  if (wrong.length + mistakes.length === 0) {
    return (
      <div className="page">
        <section className="hero mi-empty">
          <div>
            <h1>Sổ lỗi đang trống</h1>
            <p>Câu bạn làm sai trong bài luyện và đề thi, cùng lỗi ngữ pháp khi nói với AI Tutor, được chép vào đây để làm lại.</p>
            <div className="actions"><Link className="btn primary" to="/practice">Làm một bài luyện</Link><Link className="btn" to="/tutor">Nói với AI Tutor</Link></div>
          </div>
          <Cover topic="Psychology" id="mistakes" />
        </section>
      </div>
    )
  }

  return (
    <div className="page mi-page">
      <header className="pagehead"><div><h1>Sổ lỗi</h1><p>Làm lại từng câu trước khi xem đáp án. Câu nào đã hiểu thì xóa khỏi sổ.</p></div></header>
      <div className="filters">
        <Select label="Kỹ năng" value={skill} onChange={(v) => set('skill', v)} options={[['', 'Tất cả'], ...SKILLS.filter((s) => s === skill || wrong.some((w) => w.skill === s)).map((s) => [s, SKILL_NAMES[s]] as const), ['grammar', 'Ngữ pháp khi nói, viết']]} />
        <Select label="Dạng" value={type} onChange={(v) => set('type', v)} options={[['', 'Tất cả'], ...(type && !types.includes(type) ? [type, ...types] : types).map((t) => [t, typeName(t)] as const)]} />
        <p className="count" role="status">{questions.length + grammar.length} mục</p>
      </div>
      {questions.length + grammar.length === 0 && <p className="empty">Không có lỗi nào thuộc nhóm này. <button className="link" onClick={() => setParams({}, { replace: true })}>Bỏ bộ lọc</button></p>}

      {questions.length > 0 && (
        <section aria-labelledby="questions">
          <h2 id="questions">Câu hỏi làm sai</h2>
          <ul>{questions.slice(0, size).map((w) => <li key={`${w.source}-${w.n}-${w.at}`} className="card"><Wrong w={w} /></li>)}</ul>
        </section>
      )}
      {grammar.length > 0 && (
        <section aria-labelledby="grammar">
          <h2 id="grammar">Lỗi ngữ pháp khi nói và viết</h2>
          <ul>{grammar.slice(0, size).map((m, i) => <li key={`${m.at}-${m.said}-${m.wrong}-${i}`} className="card"><Grammar m={m} /></li>)}</ul>
        </section>
      )}
      {Math.max(questions.length, grammar.length) > size && <button className="btn more" onClick={() => setSize(size + PAGE)}>Xem thêm</button>}
    </div>
  )
}

function Wrong({ w }: { w: WrongAnswer }) {
  const { exams } = useProgress()
  const reviewed = w.from === 'exam' && exams.some((e) => e.id === w.source && e.at === w.at)
  const source = w.from === 'lesson' ? `/lesson/${w.source}` : `/exam/${w.source}${reviewed ? `?result=${encodeURIComponent(w.at)}` : ''}`
  return (
    <>
      <header className="mi-head"><SkillMark skill={w.skill} /><p><strong>{typeName(w.type)}</strong><span lang="en">{SKILL_NAMES[w.skill]}</span>, <span>{day(w.at)}</span></p></header>
      <Redo
        ask={<p className="mi-ask" lang="en">{w.prompt.replace(/\{\{\w+\}\}/g, '____') || `Question ${w.n}`}</p>}
        options={w.options}
        check={(v) => isAnswer(w.answers, v)}
        answer={w.answers[0] ?? ''}
        why={<>{w.explanation}{w.given.trim() ? <> Lần trước bạn trả lời: <span lang="en">{w.given}</span>.</> : ' Lần trước bạn bỏ trống câu này.'}</>}
        onClear={() => clearWrong(w.source, w.n)}
      />
      <Link className="mi-source" to={source}><span>Xem bài gốc: câu {w.n}, <span lang="en">{w.title}</span></span></Link>
    </>
  )
}

function Grammar({ m }: { m: SavedMistake }) {
  return (
    <>
      <header className="mi-head"><span className="skillmark" data-skill="speaking"><Icon name="tutor" /></span><p><strong>{typeName(m.type)}</strong>Ngữ pháp, <span>{day(m.at)}</span></p></header>
      <Redo
        ask={<p className="mi-ask" lang="en">{markMistakes(m.said, [m]).map((p, i) => (p.wrong ? <mark key={i}>{p.text}</mark> : p.text))}</p>}
        options={[]}
        label={m.right ? 'Viết lại phần gạch cho đúng' : 'Viết lại phần gạch, để trống nếu nên bỏ hẳn'}
        check={(v) => (m.right ? isAnswer([m.right], v) : v.trim() === '')}
        answer={m.right || 'Bỏ phần này'}
        why={m.why}
        onClear={() => clearMistake(m)}
      />
    </>
  )
}

type RedoProps = { ask: ReactNode; options: string[]; label?: string; check: (value: string) => boolean; answer: string; why: ReactNode; onClear?: () => void }

/** One question to try again. The answer stays hidden until the learner gets it right or asks for it. */
function Redo({ ask, options, label = 'Câu trả lời của bạn', check, answer, why, onClear }: RedoProps) {
  const [value, setValue] = useState('')
  const [state, setState] = useState<'open' | 'wrong' | 'right' | 'shown'>('open')
  const name = useId()
  const closed = state === 'right' || state === 'shown'

  function submit(e: FormEvent) {
    e.preventDefault()
    setState(check(value) ? 'right' : 'wrong')
  }
  function change(v: string) { setValue(v); setState('open') }

  return (
    <form onSubmit={submit}>
      {ask}
      {options.length > 0 ? (
        <fieldset disabled={closed}>
          <legend className="visually-hidden">{label}</legend>
          <div className="options" lang="en">
            {options.map((o) => <label key={o}><input type="radio" name={name} checked={value === o} onChange={() => change(o)} /><span>{o}</span></label>)}
          </div>
        </fieldset>
      ) : (
        <label className="mi-text">{label}<input lang="en" value={value} readOnly={closed} onChange={(e) => change(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} /></label>
      )}
      <div role="status">
        {state === 'wrong' && <div className="mi-verdict"><p>Chưa đúng. Thử lại, hoặc xem đáp án.</p></div>}
        {closed && (
          <div className={state === 'right' ? 'mi-verdict ok' : 'mi-verdict'}>
            <p>{state === 'right' ? 'Đúng' : 'Đáp án'}: <span className="answer" lang={answer === 'Bỏ phần này' ? undefined : 'en'}>{answer}</span></p>
            <p>{why}</p>
          </div>
        )}
      </div>
      <div className="actions">
        {!closed && <button className="btn primary" disabled={options.length > 0 && !value}>Kiểm tra</button>}
        {!closed && <button type="button" className="link" onClick={() => setState('shown')}>Xem đáp án</button>}
        {state === 'right' && onClear && <button type="button" className="btn right" onClick={onClear}>Đã hiểu, xóa khỏi sổ</button>}
        {closed && <button type="button" className="btn" onClick={() => change('')}>Làm lại câu này</button>}
      </div>
    </form>
  )
}
