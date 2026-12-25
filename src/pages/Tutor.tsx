import './Tutor.css'
import { use, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useSearchParams } from 'react-router'
import { Select } from '../components/ui.tsx'
import { loadLesson, loadLessons } from '../lib/data.ts'
import { canListen, listen } from '../lib/listen.ts'
import { say } from '../lib/speak.ts'
import { saveMistakes, useProgress } from '../lib/store.ts'
import { TutorError, askTutor, isReworded, markMistakes } from '../lib/tutor.ts'
import { LEVELS, type Level, type Mistake, type TutorTurn } from '../types.ts'

const TYPE_NAMES: Record<Mistake['type'], string> = {
  tense: 'Thì', 'verb form': 'Dạng động từ', agreement: 'Hòa hợp chủ ngữ, động từ', article: 'Mạo từ', plural: 'Số nhiều', preposition: 'Giới từ',
  'word order': 'Trật tự từ', 'word form': 'Từ loại', 'word choice': 'Chọn từ', 'missing word': 'Thiếu từ', 'extra word': 'Thừa từ',
}

const ERRORS: Record<string, string> = {
  busy: 'Claude đang giới hạn số lượt gọi. Đợi một phút rồi gửi lại.',
  no_server: 'Web đang chạy trên host tĩnh nên không có AI Tutor. Mở bằng npm run dev hoặc npm run preview.',
}

const MIC_ERRORS: Record<string, string> = {
  'not-allowed': 'Trình duyệt chưa được dùng micro. Cho phép micro ở thanh địa chỉ rồi thử lại.',
  'audio-capture': 'Không tìm thấy micro.',
  network: 'Không kết nối được dịch vụ nhận dạng giọng nói của trình duyệt.',
  'no-speech': 'Chưa nghe thấy gì. Thử lại và nói gần micro hơn.',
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
        {topic ? <WithLesson key={topic.id} id={topic.id} level={level} /> : <Chat key="free" topic="free conversation about daily life" opening="Hi! I'm your English tutor. How has your day been so far?" level={level} />}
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

type Message = { role: 'assistant'; text: string } | { role: 'user'; text: string; turn?: TutorTurn }

function Chat({ topic, opening, level }: { topic: string; opening: string; level: Level }) {
  const [messages, setMessages] = useState<Message[]>([{ role: 'assistant', text: opening }])
  const [text, setText] = useState('')
  const [listening, setListening] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [voice, setVoice] = useState(true)
  const [error, setError] = useState<{ code: string; text: string } | null>(null)
  const mic = useRef<ReturnType<typeof listen>>(null)
  const heard = useRef('')
  const sendWhenDone = useRef(false)
  const request = useRef<AbortController>(null)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => () => { mic.current?.cancel(); request.current?.abort(); speechSynthesis.cancel() }, [])
  useEffect(() => { if (messages.length > 1) end.current?.scrollIntoView({ block: 'nearest' }) }, [messages, waiting])

  async function send(said: string) {
    said = said.trim()
    if (!said || waiting) return
    const history: Message[] = [...messages, { role: 'user', text: said }]
    setMessages(history); setText(''); setError(null); setWaiting(true)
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
      setMessages(messages); setText(said)
      const code = e instanceof TutorError ? e.code : 'offline'
      setError({ code, text: ERRORS[code] ?? `Chưa nhận được câu trả lời${e instanceof TutorError && e.message ? ` (${e.message})` : ''}. Câu của bạn vẫn còn trong ô bên dưới, thử gửi lại.` })
    } finally {
      if (!signal.aborted) setWaiting(false)
    }
  }

  function startMic() {
    speechSynthesis.cancel()
    heard.current = ''
    sendWhenDone.current = false
    setText(''); setError(null); setListening(true)
    mic.current = listen(
      (t) => { heard.current = t; setText(t) },
      (code) => {
        setListening(false)
        if (code && !heard.current) setError({ code, text: MIC_ERRORS[code] ?? `Không nhận dạng được giọng nói (${code}).` })
        else if (sendWhenDone.current) void send(heard.current)
      },
    )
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
              ? <p className="reading" lang="en">{m.text} <button className="link" onClick={() => say(m.text)}>Nghe lại</button></p>
              : <Said message={m} />}
          </li>
        ))}
        {waiting && <li className="assistant"><p>Đang kiểm tra ngữ pháp...</p></li>}
      </ol>
      <div ref={end} />
      {error && (
        <div className="setup" role="alert">
          {error.code === 'no_credentials' ? <Setup /> : <p>{error.text}</p>}
        </div>
      )}
      <div className="compose">
        <label htmlFor="said">{listening ? 'Đang nghe, bạn nói đi' : canListen() ? 'Bấm Nói, hoặc gõ câu của bạn' : 'Trình duyệt này không nhận dạng được giọng nói. Dùng Chrome để nói, hoặc gõ ở đây'}</label>
        <textarea id="said" lang="en" rows={3} maxLength={2000} value={text} readOnly={listening} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} />
        <div className="actions">
          {listening ? (
            <>
              <button className="btn primary live" onClick={() => stopMic(true)}>Dừng và gửi</button>
              <button className="btn" onClick={() => stopMic(false)}>Dừng để sửa lời</button>
            </>
          ) : (
            <>
              {canListen() && <button className="btn primary" onClick={startMic} disabled={waiting}>Nói</button>}
              <button className="btn" onClick={() => void send(text)} disabled={waiting || !text.trim()}>Gửi</button>
            </>
          )}
          <label className="toggle"><input type="checkbox" checked={voice} onChange={(e) => { setVoice(e.target.checked); if (!e.target.checked) speechSynthesis.cancel() }} /> Đọc to câu trả lời</label>
        </div>
      </div>
      <p className="hint">Trình duyệt có thể gửi giọng nói tới máy chủ của hãng để chuyển thành chữ. Phần chữ được gửi tới Claude để sửa lỗi.</p>
    </section>
  )
}

function Said({ message: { text, turn } }: { message: Extract<Message, { role: 'user' }> }) {
  if (!turn) return <p className="reading" lang="en">{text}</p>
  const reworded = isReworded(text, turn.corrected)
  return (
    <>
      <p className="reading" lang="en">{markMistakes(text, turn.mistakes).map((p, i) => (p.wrong ? <mark key={i}>{p.text}</mark> : p.text))}</p>
      {turn.mistakes.length === 0 && !reworded ? <p className="fine">Đúng ngữ pháp.</p> : (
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
  return <><span lang="en"><del>{m.wrong}</del> <ins>{m.right}</ins></span> <span className="type">{TYPE_NAMES[m.type]}</span><span className="why">{m.why}</span></>
}

function Setup() {
  return (
    <>
      <p><strong>AI Tutor chưa có tài khoản Claude API.</strong> Câu của bạn vẫn còn trong ô bên dưới.</p>
      <p>Đăng nhập một lần bằng <code>ant auth login</code> (<a href="https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart" target="_blank" rel="noreferrer">cách cài lệnh ant</a>), hoặc tạo file <code>.env</code> ở thư mục dự án với dòng <code>ANTHROPIC_API_KEY=...</code>, rồi chạy lại web.</p>
    </>
  )
}

function MistakeBook() {
  const { mistakes } = useProgress()
  const counts = Object.entries(Object.groupBy(mistakes, (m) => m.type)).map(([type, list]) => [type as Mistake['type'], list.length] as const).sort((a, b) => b[1] - a[1])
  return (
    <aside className="book" aria-labelledby="book">
      <h2 id="book">Sổ lỗi của bạn</h2>
      {mistakes.length === 0 ? <p>Lỗi bạn mắc khi nói sẽ được ghi lại ở đây để xem lại.</p> : (
        <>
          <ul className="counts">{counts.map(([type, n]) => <li key={type}><span>{TYPE_NAMES[type]}</span><b>{n}</b></li>)}</ul>
          <ul>{mistakes.slice(0, 15).map((m, i) => <li key={i}><Fix mistake={m} /></li>)}</ul>
        </>
      )}
    </aside>
  )
}
