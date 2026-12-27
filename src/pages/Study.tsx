import './Vocab.css'
import { use, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon.tsx'
import { Cover, LevelTag, POS_NAMES, SpeakButton, TOPIC_NAMES } from '../components/ui.tsx'
import { WordFacts } from '../components/WordFacts.tsx'
import { loadWords } from '../lib/data.ts'
import { useWords } from '../lib/notes.ts'
import { advance, blank, formsIn, isSpelled, makeOptions, planSession, type Mode, type Step } from '../lib/quiz.ts'
import { speak } from '../lib/speak.ts'
import { pickSession } from '../lib/srs.ts'
import { reviewWord, useProgress } from '../lib/store.ts'
import type { Word } from '../types.ts'

const MODES: readonly (readonly [Mode, string])[] = [['mix', 'Học kết hợp'], ['flip', 'Lật thẻ'], ['spell', 'Nghe và viết']]

export function Study() {
  const [params] = useSearchParams()
  const [round, setRound] = useState<{ n: number; only?: string[] }>({ n: 0 })
  const mode = MODES.find(([m]) => m === params.get('mode'))?.[0] ?? 'mix'
  // A new key gives a fresh queue for each round, mode or filter.
  return <Session key={`${params}-${round.n}`} mode={mode} level={params.get('level')} topic={params.get('topic')} noted={params.has('notes')} from={params.get('from')} only={round.only} onAgain={(only) => setRound({ n: round.n + 1, only })} />
}

type SessionProps = { mode: Mode; level: string | null; topic: string | null; noted: boolean; from: string | null; only?: string[]; onAgain: (only?: string[]) => void }

function Session({ mode, level, topic, noted, from, only, onAgain }: SessionProps) {
  const words = use(loadWords())
  const { cards, notes } = useProgress()
  const pool = useWords().filter((w) => (only ? only.includes(w.word) : (!level || w.level === level) && (!topic || w.topic === topic) && (!noted || notes[w.word]) && (!from || notes[w.word]?.from?.to === from)))
  const [start] = useState(() => planSession(pool, cards, mode))
  const [queue, setQueue] = useState(start)
  const [turn, setTurn] = useState(0)
  // First recall of each word, which is the one that counts.
  const [recalled, setRecalled] = useState<Record<string, boolean>>({})
  const [missed, setMissed] = useState<Word[]>([])
  const step = queue[0]

  function record(right: boolean) {
    if (!step) return
    const { word } = step
    if (!(word.word in recalled)) {
      // Saved at once, so leaving in the middle loses nothing.
      reviewWord(word.word, right)
      setRecalled({ ...recalled, [word.word]: right })
    }
    if (!right && !missed.includes(word)) setMissed([...missed, word])
  }
  function next(right: boolean) {
    setQueue(advance(queue, right))
    setTurn(turn + 1)
    window.scrollTo(0, 0)
  }

  if (!step) return <Summary total={Object.keys(recalled).length} firstTry={Object.values(recalled).filter(Boolean).length} missed={missed} more={pickSession(pool, cards, 1).length > 0} mode={mode} onAgain={onAgain} />

  const props = { step, words, onResult: record, onNext: next }
  return (
    <div className="page study vo-study">
      <h1 className="visually-hidden">Học từ vựng</h1>
      <div className="studybar">
        <Link to="/vocab" aria-label="Thoát"><Icon name="close" /></Link>
        <progress max={start.length} value={start.length - queue.length} aria-label="Tiến độ phiên học" />
        <span>Còn {new Set(queue.map((s) => s.word)).size} từ</span>
      </div>
      <Modes mode={mode} />
      {step.kind === 'intro' ? <Intro key={turn} {...props} />
        : step.kind === 'flip' ? <Flip key={turn} {...props} />
          : step.kind === 'meaning' || step.kind === 'word' ? <Choice key={turn} {...props} />
            : <Typing key={turn} {...props} />}
    </div>
  )
}

function Modes({ mode }: { mode: Mode }) {
  const [params] = useSearchParams()
  const to = (m: Mode) => {
    const p = new URLSearchParams(params)
    m === 'mix' ? p.delete('mode') : p.set('mode', m)
    return `/study?${p}`
  }
  return (
    <nav className="segments" aria-label="Cách học">
      {MODES.map(([m, label]) => <Link key={m} to={to(m)} replace aria-current={m === mode ? 'true' : undefined}>{label}</Link>)}
    </nav>
  )
}

type StepProps = { step: Step; words: Word[]; onResult: (right: boolean) => void; onNext: (right: boolean) => void }

/** Calls back for keys pressed outside text boxes, without modifiers. */
function useKeys(onKey: (key: string, e: KeyboardEvent) => void) {
  useEffect(() => {
    const listen = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || (e.target as HTMLElement).closest('input, select, textarea')) return
      onKey(e.key.toLowerCase(), e)
    }
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  })
}

/** Moves the reading position to a new step; the button used for the last one is gone. */
function useFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => { ref.current?.focus({ preventScroll: true }) }, [])
  return ref
}

function WordHead({ word }: { word: Word }) {
  return (
    <>
      <h2 lang="en">{word.word}</h2>
      <p className="wordline">{word.ipa && <span className="ipa">{word.ipa}</span>}<span>{POS_NAMES[word.pos]}</span><SpeakButton word={word} /></p>
    </>
  )
}

function Intro({ step: { word }, onNext }: StepProps) {
  const card = useFocus<HTMLElement>()
  useEffect(() => speak(word), [word])
  useKeys((key, e) => {
    if (key === 'p') speak(word)
    else if ((key === ' ' || key === 'enter') && !(e.target as HTMLElement).closest('button, a')) { e.preventDefault(); onNext(true) }
  })
  return (
    <>
      <article className="card flash" ref={card} tabIndex={-1}>
        <p className="wordline"><strong className="vo-ask">Từ mới</strong><LevelTag level={word.level} /><span>{TOPIC_NAMES[word.topic] ?? word.topic}</span></p>
        <WordHead word={word} />
        <WordFacts word={word} />
      </article>
      <div className="answers"><button className="btn primary" onClick={() => onNext(true)}>Tiếp tục <kbd>Enter</kbd></button></div>
    </>
  )
}

function Flip({ step: { word }, onResult, onNext }: StepProps) {
  const card = useFocus<HTMLElement>()
  const [flipped, setFlipped] = useState(false)
  function answer(remembered: boolean) {
    if (!flipped) return
    onResult(remembered)
    onNext(remembered)
  }
  useKeys((key, e) => {
    const onControl = (e.target as HTMLElement).closest('button, a')
    if ((key === ' ' || key === 'enter') && !flipped && !onControl) { e.preventDefault(); setFlipped(true) }
    else if (key === '1') answer(false)
    else if (key === '2') answer(true)
    else if (key === 'p') speak(word)
  })
  return (
    <>
      <article className="card flash" aria-live="polite" ref={card} tabIndex={-1}>
        <p className="wordline"><LevelTag level={word.level} /><span>{TOPIC_NAMES[word.topic] ?? word.topic}</span></p>
        <WordHead word={word} />
        {flipped && <div className="back"><WordFacts word={word} /></div>}
      </article>
      <div className="answers">
        {flipped ? (
          <>
            <button className="btn wrong" onClick={() => answer(false)}>Chưa nhớ <kbd>1</kbd></button>
            <button className="btn right" onClick={() => answer(true)}>Đã nhớ <kbd>2</kbd></button>
          </>
        ) : <button className="btn primary" onClick={() => setFlipped(true)}>Xem nghĩa <kbd>Space</kbd></button>}
      </div>
    </>
  )
}

function Choice({ step: { word, kind }, words, onResult, onNext }: StepProps) {
  const card = useFocus<HTMLElement>()
  const [options] = useState(() => makeOptions(word, words))
  const [chosen, setChosen] = useState<Word | 'unknown' | null>(null)
  const byMeaning = kind === 'meaning'
  const right = chosen === word

  function choose(option: Word | 'unknown') {
    if (chosen) return
    setChosen(option)
    onResult(option === word)
  }
  useKeys((key) => {
    const option = options[Number(key) - 1]
    if (option) choose(option)
    else if (key === 'p' && (byMeaning || chosen)) speak(word)
  })

  return (
    <>
      <article className="card flash vo-quiz" ref={card} tabIndex={-1}>
        <p className="vo-ask">{byMeaning ? 'Chọn nghĩa đúng' : 'Chọn từ khớp với định nghĩa'}</p>
        {byMeaning ? <WordHead word={word} /> : <><p lang="en" className="vo-question">{blank(word.def, word)}</p><p className="wordline">{POS_NAMES[word.pos]}</p></>}
        <ol className="vo-options">
          {options.map((o, i) => {
            const mark = !chosen ? '' : o === word ? 'right' : o === chosen ? 'wrong' : 'other'
            return (
              <li key={o.word}>
                <button className={mark} onClick={() => choose(o)} aria-disabled={!!chosen} lang={byMeaning ? undefined : 'en'}>
                  <b aria-hidden="true">{i + 1}</b><span>{byMeaning ? o.vi : o.word}</span>
                  {(mark === 'right' || mark === 'wrong') && <em lang="vi">{mark === 'right' ? 'Đáp án' : 'Bạn chọn'}</em>}
                </button>
              </li>
            )
          })}
        </ol>
        {chosen && (
          <Feedback word={word} right={right}>
            {chosen !== 'unknown' && !right && (byMeaning
              ? <p>“{chosen.vi}” là nghĩa của <strong lang="en">{chosen.word}</strong>.</p>
              : <p><strong lang="en">{chosen.word}</strong> nghĩa là “{chosen.vi}”.</p>)}
          </Feedback>
        )}
      </article>
      <div className="answers">
        {chosen ? <Continue right={right} onClick={() => onNext(right)} /> : <button className="btn" onClick={() => choose('unknown')}>Chưa nhớ, xem đáp án</button>}
      </div>
    </>
  )
}

function Typing({ step: { word, kind }, onResult, onNext }: StepProps) {
  const input = useFocus<HTMLInputElement>()
  const [typed, setTyped] = useState('')
  const [done, setDone] = useState<{ right: boolean } | null>(null)
  const listening = kind === 'spell'
  const forms = listening ? [] : formsIn(word.example, word)
  useEffect(() => { if (listening) speak(word) }, [listening, word])
  useKeys((key) => { if (key === 'p' && (listening || done)) speak(word) })

  function check(giveUp: boolean) {
    if (done || (!giveUp && !typed.trim())) return
    const right = !giveUp && isSpelled(typed, [...forms, word.word])
    setDone({ right })
    onResult(right)
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); check(false) }}>
      <article className="card flash vo-quiz">
        <p className="vo-ask" id="ask">{listening ? 'Nghe rồi viết lại từ' : 'Điền từ còn thiếu'}</p>
        {listening ? (
          <>
            <button type="button" className="btn vo-replay" onClick={() => { speak(word); input.current?.focus() }}>Nghe lại <kbd>Space</kbd></button>
            <p id="hint" className="vo-hint">{word.vi ? <strong>{word.vi}</strong> : <span lang="en">{blank(word.def, word)}</span>} {word.pos && <span>({POS_NAMES[word.pos]})</span>}</p>
          </>
        ) : (
          <>
            <p lang="en" className="vo-question">{blank(word.example, word)}</p>
            <p id="hint" className="vo-hint">{word.exampleVi || word.vi}</p>
          </>
        )}
        {done ? !done.right && typed.trim() && <p>Bạn viết: <del lang="en">{typed}</del></p> : (
          <input ref={input} className="vo-input" lang="en" value={typed} onChange={(e) => setTyped(e.target.value)} aria-labelledby="ask" aria-describedby="hint" placeholder={listening ? 'Viết từ bạn nghe được' : 'Viết cả từ'}
            autoCapitalize="none" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done"
            onKeyDown={(e) => { if (listening && e.key === ' ' && !word.word.includes(' ')) { e.preventDefault(); speak(word) } }} />
        )}
        {done && <Feedback word={word} right={done.right} />}
      </article>
      <div className="answers">
        {done ? <Continue right={done.right} onClick={() => onNext(done.right)} /> : (
          <>
            <button type="button" className="btn" onClick={() => check(true)}>Chưa nhớ</button>
            <button className="btn primary" disabled={!typed.trim()}>Kiểm tra <kbd>Enter</kbd></button>
          </>
        )}
      </div>
    </form>
  )
}

function Feedback({ word, right, children }: { word: Word; right: boolean; children?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest' }) }, [])
  return (
    <div ref={box} className="vo-feedback" role="status">
      {children}
      <p className="wordline vo-answer"><strong lang="en">{word.word}</strong>{word.ipa && <span className="ipa">{word.ipa}</span>}<SpeakButton word={word} /></p>
      {right ? <><p>{word.vi || word.def}</p><p lang="en" className="reading">{word.example}</p></> : <WordFacts word={word} />}
    </div>
  )
}

/** The verdict and the way on. Focus goes to the button, which reads the verdict out as its description. */
function Continue({ right, onClick }: { right: boolean; onClick: () => void }) {
  const button = useFocus<HTMLButtonElement>()
  return (
    <>
      <p id="result" className={right ? 'vo-verdict' : 'vo-verdict wrong'}><Icon name={right ? 'check' : 'close'} /><span><strong>{right ? 'Đúng rồi.' : 'Chưa đúng.'}</strong> {!right && 'Từ này sẽ quay lại sau vài câu.'}</span></p>
      <button ref={button} type="button" aria-describedby="result" className="btn primary" onClick={onClick}>Tiếp tục <kbd>Enter</kbd></button>
    </>
  )
}

type SummaryProps = { total: number; firstTry: number; missed: Word[]; more: boolean; mode: Mode; onAgain: (only?: string[]) => void }

function Summary({ total, firstTry, missed, more, mode, onAgain }: SummaryProps) {
  const heading = useFocus<HTMLHeadingElement>()
  if (!total) {
    return (
      <div className="page notice">
        <h1>Chưa có từ cần học</h1>
        <p>Các từ trong nhóm này đều đã được xếp lịch ôn cho những ngày tới.</p>
        <div className="actions"><Link className="btn primary" to="/vocab">Chọn chủ đề khác</Link><Link className="btn" to="/">Về trang Hôm nay</Link></div>
      </div>
    )
  }
  return (
    <div className="page vo-summary">
      <header className="hero">
        <div>
          <h1 ref={heading} tabIndex={-1}>Xong phiên học</h1>
          <p>{firstTry > 0 ? 'Từ nào nhớ đúng ngay lần đầu đã được xếp lịch ôn vào các ngày tới.' : 'Ôn lại ngay bây giờ thì lần sau sẽ dễ hơn.'}</p>
          <dl>
            <div><dt>từ đã học</dt><dd>{total}</dd></div>
            <div><dt>nhớ ngay lần đầu</dt><dd>{firstTry}</dd></div>
            <div><dt>tỷ lệ nhớ</dt><dd>{Math.round((firstTry / total) * 100)}%</dd></div>
          </dl>
        </div>
        <Cover topic="Emotions" />
      </header>
      {missed.length > 0 && (
        <section className="card">
          <h2>{missed.length} từ cần xem lại</h2>
          <ul>{missed.map((w) => <li key={w.word}><SpeakButton word={w} /><div><strong lang="en">{w.word}</strong><p>{w.vi || w.def}</p></div></li>)}</ul>
        </section>
      )}
      <div className="actions">
        {missed.length > 0 ? <button className="btn primary" onClick={() => onAgain(missed.map((w) => w.word))}>Ôn lại {missed.length} từ này</button>
          : more ? <button className="btn primary" onClick={() => onAgain()}>Học tiếp</button>
            : <Link className="btn primary" to="/practice">Sang luyện tập</Link>}
        <Link className="btn" to="/">Về trang Hôm nay</Link>
      </div>
      {mode === 'flip' && <p className="hint">Muốn nhớ lâu hơn, hãy thử <Link to="/study">Học kết hợp</Link>.</p>}
    </div>
  )
}
