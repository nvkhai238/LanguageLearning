import './Tutor.css'
import { use, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { AiError } from '../components/AiError.tsx'
import { Icon } from '../components/Icon.tsx'
import { Cover, LevelTag, Select } from '../components/ui.tsx'
import { loadLesson, loadLessons } from '../lib/data.ts'
import { canListen, listen, type Phase } from '../lib/listen.ts'
import { useSaved } from '../lib/saved.ts'
import { say } from '../lib/speak.ts'
import { saveMistakes, useProgress } from '../lib/store.ts'
import { MISTAKE_NAMES, askTutor, isReworded, markMistakes } from '../lib/tutor.ts'
import { LEVELS, type LessonMeta, type Level, type Mistake, type TutorTurn } from '../types.ts'

const MIC_ERRORS: Record<string, string> = {
  'not-allowed': 'Trình duyệt chưa được dùng micro. Cho phép micro ở thanh địa chỉ rồi thử lại.',
  'audio-capture': 'Không tìm thấy micro.',
  model: 'Chưa tải được bộ nhận dạng giọng nói. Kiểm tra mạng rồi thử lại, hoặc gõ câu của bạn.',
  'no-speech': 'Chưa nghe thấy gì. Thử lại và nói gần micro hơn.',
}

const PHASES: Record<Phase['name'], string> = {
  live: 'Đang nghe, bạn nói đi',
  record: 'Đang nghe, bạn nói đi. Chữ hiện ra khi bạn dừng',
  loading: 'Đang tải bộ nhận dạng giọng nói, khoảng 70 MB, chỉ lần đầu',
  writing: 'Đang chuyển giọng nói thành chữ',
}

// The server accepts 40 turns; older ones matter little for one short reply.
const HISTORY = 20

export function Tutor() {
  const [params, setParams] = useSearchParams()
  const topics = use(loadLessons()).filter((l) => l.skill === 'speaking')
  const topic = topics.find((l) => l.id === params.get('lesson'))
  const level = LEVELS.find((l) => l === params.get('level')) ?? topic?.level ?? 'B1'
  const set = (k: string, v: string) => setParams((p) => { v ? p.set(k, v) : p.delete(k); return p }, { replace: true })

  return (
    <div className="page tutor">
      <header className="pagehead">
        <div><h1>AI Tutor</h1><p>Nói tiếng Anh tự do. Câu nào sai ngữ pháp được sửa ngay, kèm lý do.</p></div>
      </header>
      <div className="filters">
        <Select label="Chủ đề" value={topic?.id ?? ''} onChange={(v) => set('lesson', v)} options={[['', 'Nói chuyện tự do'], ...topics.map((l) => [l.id, l.title] as const)]} />
        <Select label="Trình độ của bạn" value={level} onChange={(v) => set('level', v)} options={LEVELS.map((l) => [l, l] as const)} />
      </div>
      <div className="tutorcols">
        {topic ? <WithLesson key={topic.id} id={topic.id} level={level} /> : (
          <Chat key="free" topic="free conversation about daily life" opening="Hi! I'm your English tutor. How has your day been so far?" level={level}>
            <Suggestions topics={topics} level={level} onPick={(id) => set('lesson', id)} />
          </Chat>
        )}
        <MistakeBook />
      </div>
    </div>
  )
}

function WithLesson({ id, level }: { id: string; level: Level }) {
  const lesson = use(loadLesson(id))
  if (lesson.skill !== 'speaking') return null
  return <Chat topic={lesson.title} opening={`Hi! Today let's talk about this topic: ${lesson.title}. ${lesson.part1[0]}`} level={level} />
}

/** Shown until the learner's first sentence: how it works, and topics to start from. */
function Suggestions({ topics, level, onPick }: { topics: LessonMeta[]; level: Level; onPick: (id: string) => void }) {
  const { results } = useProgress()
  const away = (l: LessonMeta) => Math.abs(LEVELS.indexOf(l.level) - LEVELS.indexOf(level)) * 4 + (results[l.id] ? 2 : 0) + (l.trending ? 0 : 1)
  return (
    <div className="le-intro">
      <ol>
        <li>Nói hoặc gõ một câu tiếng Anh, trả lời câu hỏi của tutor.</li>
        <li>Câu của bạn được sửa ngữ pháp, mỗi lỗi có một lý do ngắn.</li>
        <li>Tutor hỏi tiếp để bạn nói thêm. Lỗi được ghi vào sổ để xem lại.</li>
      </ol>
      <h2>Hoặc chọn một chủ đề</h2>
      <ul>
        {topics.toSorted((a, b) => away(a) - away(b)).slice(0, 6).map((l) => (
          <li key={l.id}><button className="card" onClick={() => onPick(l.id)}><Cover topic={l.topic} id={l.id} /><span lang="en">{l.title}</span><span className="meta">{l.trending && <span className="chip now">Đề đang ra</span>}<LevelTag level={l.level} /></span></button></li>
        ))}
      </ul>
    </div>
  )
}

type Message = { role: 'assistant'; text: string } | { role: 'user'; text: string; turn?: TutorTurn }

function Chat({ topic, opening, level, children }: { topic: string; opening: string; level: Level; children?: ReactNode }) {
  const [messages, setMessages] = useSaved<Message[]>(`vo-anh:chat:${topic}`, [{ role: 'assistant', text: opening }])
  // Kept apart from the saved messages, so a reload while waiting leaves no sentence without an answer.
  const [pending, setPending] = useState('')
  const [text, setText] = useState('')
  // What the microphone is doing; null while it is off.
  const [phase, setPhase] = useState<Phase | null>(null)
  const listening = phase !== null
  const waiting = pending !== ''
  const [voice, setVoice] = useState(true)
  const [error, setError] = useState<ReactNode>(null)
  const mic = useRef<ReturnType<typeof listen>>(null)
  const heard = useRef('')
  const sendWhenDone = useRef(false)
  const request = useRef<AbortController>(null)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => () => { mic.current?.cancel(); request.current?.abort(); window.speechSynthesis?.cancel() }, [])
  useEffect(() => { if (messages.length > 1) end.current?.scrollIntoView({ block: 'nearest' }) }, [messages, waiting])

  async function send(said: string) {
    said = said.trim()
    if (!said || waiting) return
    const history: Message[] = [...messages, { role: 'user', text: said }]
    setPending(said); setText(''); setError(null)
    request.current = new AbortController()
    const { signal } = request.current
    try {
      const turn = await askTutor({ level, topic, turns: history.slice(-HISTORY).map((m) => ({ role: m.role, text: m.text })) }, signal)
      setMessages([...messages, { role: 'user', text: said, turn }, { role: 'assistant', text: turn.reply }])
      saveMistakes(said, turn.mistakes)
      if (voice) say(turn.mistakes.length ? `You can say: ${turn.corrected} ... ${turn.reply}` : turn.reply)
    } catch (e) {
      if (signal.aborted) return
      // Give the sentence back so the learner does not have to say it again.
      setText(said)
      setError(<AiError error={e} kept="Câu của bạn vẫn còn trong ô bên dưới." />)
    } finally {
      if (!signal.aborted) setPending('')
    }
  }

  function startMic() {
    window.speechSynthesis?.cancel()
    heard.current = ''
    sendWhenDone.current = false
    setText(''); setError(null)
    mic.current = listen({
      onText: (t) => { heard.current = t; setText(t) },
      onPhase: setPhase,
      onEnd: (code) => {
        setPhase(null)
        if (code && !heard.current) setError(<p className="le-micerror" role="alert">{MIC_ERRORS[code] ?? `Không nhận dạng được giọng nói (${code}).`}</p>)
        else if (sendWhenDone.current) void send(heard.current)
      },
    })
  }

  function stopMic(andSend: boolean) {
    sendWhenDone.current = andSend
    mic.current?.stop()
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(text) }
  }

  return (
    <section className="chat" aria-label="Hội thoại">
      <ol aria-live="polite">
        {messages.map((m, i) => (
          <li key={i} className={m.role}>
            {m.role === 'assistant'
              ? <Bubble><p className="reading" lang="en">{m.text}</p><button className="link" onClick={() => say(m.text)}>Nghe lại</button></Bubble>
              : <Said message={m} />}
          </li>
        ))}
        {waiting && <li className="user"><Said message={{ role: 'user', text: pending }} /></li>}
        {waiting && <li className="assistant"><Bubble><p>Đang kiểm tra ngữ pháp...</p></Bubble></li>}
      </ol>
      <div ref={end} className="chatend" />
      {error}
      <div className={messages.length > 1 ? 'card compose docked' : 'card compose'}>
        <label htmlFor="said">{phase ? PHASES[phase.name] : canListen() ? 'Bấm Nói, hoặc gõ câu của bạn' : 'Trình duyệt này không dùng được micro. Gõ câu của bạn ở đây'}</label>
        {phase?.name === 'loading' && <progress value={phase.progress} aria-label="Tải bộ nhận dạng giọng nói" />}
        <textarea id="said" lang="en" rows={2} maxLength={2000} value={text} readOnly={listening} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} />
        <div className="actions">
          {phase?.name === 'loading' || phase?.name === 'writing' ? <button className="btn" onClick={() => { mic.current?.cancel(); setPhase(null) }}>Hủy</button> : listening ? (
            <>
              <button className="btn primary talk live" onClick={() => stopMic(true)}><Icon name="speaking" size={24} />Dừng và gửi</button>
              <button className="btn" onClick={() => stopMic(false)}>Dừng để sửa lời</button>
            </>
          ) : (
            <>
              {canListen() && <button className="btn primary talk" onClick={startMic} disabled={waiting}><Icon name="speaking" size={24} />Nói</button>}
              <button className="btn" onClick={() => void send(text)} disabled={waiting || !text.trim()}>Gửi<Icon name="arrow" size={18} /></button>
            </>
          )}
          <label className="toggle"><input type="checkbox" checked={voice} onChange={(e) => { setVoice(e.target.checked); if (!e.target.checked) window.speechSynthesis?.cancel() }} /> Đọc to câu trả lời</label>
          {messages.length > 1 && !waiting && <button className="link" onClick={() => { window.speechSynthesis?.cancel(); setMessages([{ role: 'assistant', text: opening }]) }}>Bắt đầu lại</button>}
        </div>
      </div>
      <p className="hint">Trên Chrome, Edge và Safari, trình duyệt có thể gửi giọng nói tới máy chủ của hãng để chuyển thành chữ. Trên Brave và Firefox, việc này làm ngay trên máy bạn. Phần chữ được gửi tới Claude để sửa lỗi.</p>
      {messages.length === 1 && !waiting && !error && children}
    </section>
  )
}

function Bubble({ children }: { children: ReactNode }) {
  return <><span className="skillmark" data-skill="speaking"><Icon name="tutor" size={20} /></span><div className="bubble">{children}</div></>
}

function Said({ message: { text, turn } }: { message: Extract<Message, { role: 'user' }> }) {
  if (!turn) return <p className="reading bubble" lang="en">{text}</p>
  const reworded = isReworded(text, turn.corrected)
  return (
    <>
      <p className="reading bubble" lang="en">{markMistakes(text, turn.mistakes).map((p, i) => (p.wrong ? <mark key={i}>{p.text}</mark> : p.text))}</p>
      {turn.mistakes.length === 0 && !reworded ? <p className="fine"><Icon name="check" size={18} />Đúng ngữ pháp.</p> : (
        <div className="fixes">
          <p><strong>Sửa lại:</strong> <span lang="en" className="reading">{turn.corrected}</span></p>
          <ul>{turn.mistakes.map((m, i) => <li key={i}><Fix mistake={m} /></li>)}</ul>
        </div>
      )}
      {isReworded(turn.corrected, turn.natural) && <p className="natural"><strong>Tự nhiên hơn:</strong> <span lang="en" className="reading">{turn.natural}</span></p>}
    </>
  )
}

function Fix({ mistake: m }: { mistake: Mistake }) {
  return <><span lang="en"><del>{m.wrong}</del> <ins>{m.right}</ins></span> <span className="type">{MISTAKE_NAMES[m.type]}</span><span className="why">{m.why}</span></>
}

function MistakeBook() {
  const { mistakes } = useProgress()
  const counts = Object.entries(Object.groupBy(mistakes, (m) => m.type)).map(([type, list]) => [type as Mistake['type'], list.length] as const).sort((a, b) => b[1] - a[1])
  return (
    <aside className="card book" aria-labelledby="book">
      <h2 id="book">Sổ lỗi của bạn</h2>
      {mistakes.length === 0 ? <p>Lỗi bạn mắc khi nói và viết sẽ được ghi lại ở đây để xem lại.</p> : (
        <>
          <ul className="counts">{counts.map(([type, n]) => <li key={type}><span>{MISTAKE_NAMES[type]}</span><b>{n}</b></li>)}</ul>
          <ul>{mistakes.slice(0, 15).map((m, i) => <li key={i}><Fix mistake={m} /></li>)}</ul>
        </>
      )}
    </aside>
  )
}
