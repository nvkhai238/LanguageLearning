import { use, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { LevelTag, POS_NAMES, SpeakButton, TOPIC_NAMES } from '../components/ui.tsx'
import { loadWords } from '../lib/data.ts'
import { speak } from '../lib/speak.ts'
import { pickSession } from '../lib/srs.ts'
import { reviewWord, useProgress } from '../lib/store.ts'

const SIZE = 20

export function Study() {
  const [params] = useSearchParams()
  const [round, setRound] = useState(0)
  // A new key gives a fresh queue for each round or filter.
  return <Session key={`${params}-${round}`} level={params.get('level')} topic={params.get('topic')} onAgain={() => setRound(round + 1)} />
}

function Session({ level, topic, onAgain }: { level: string | null; topic: string | null; onAgain: () => void }) {
  const words = use(loadWords())
  const { cards } = useProgress()
  const [start] = useState(() => pickSession(words.filter((w) => (!level || w.level === level) && (!topic || w.topic === topic)), cards, SIZE))
  const [queue, setQueue] = useState(start)
  const [flipped, setFlipped] = useState(false)
  const [missed, setMissed] = useState<string[]>([])
  const word = queue[0]
  const left = new Set(queue).size

  function answer(remembered: boolean) {
    if (!word || !flipped) return
    reviewWord(word.word, remembered)
    if (!remembered && !missed.includes(word.word)) setMissed([...missed, word.word])
    // A forgotten word comes back at the end of this session.
    setQueue(remembered ? queue.slice(1) : [...queue.slice(1), word])
    setFlipped(false)
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!word || e.ctrlKey || e.metaKey || e.altKey) return
      const onControl = (e.target as HTMLElement).closest('button, a')
      if ((e.key === ' ' || e.key === 'Enter') && !flipped && !onControl) { e.preventDefault(); setFlipped(true) }
      else if (e.key === '1') answer(false)
      else if (e.key === '2') answer(true)
      else if (e.key.toLowerCase() === 'p') speak(word)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!word) {
    return (
      <div className="page notice">
        <h1>{start.length ? 'Xong phiên học' : 'Chưa có từ cần học'}</h1>
        <p>{start.length ? `Bạn vừa học ${start.length} từ, ${missed.length} từ cần xem lại nhiều hơn.` : 'Các từ trong nhóm này đều đã được xếp lịch ôn cho những ngày tới.'}</p>
        {missed.length > 0 && <p lang="en" className="reading">{missed.join(', ')}</p>}
        <div className="actions"><button className="btn primary" onClick={onAgain}>Học tiếp</button><Link className="btn" to="/">Về trang Hôm nay</Link></div>
      </div>
    )
  }

  return (
    <div className="page study">
      <h1 className="visually-hidden">Học từ vựng</h1>
      <div className="studybar">
        <Link to="/vocab">Thoát</Link>
        <progress max={start.length} value={start.length - left} aria-label="Tiến độ phiên học" />
        <span>Còn {left} từ</span>
      </div>
      <article className="notebook flash" aria-live="polite">
        <p className="wordline"><LevelTag level={word.level} /><span>{TOPIC_NAMES[word.topic]}</span></p>
        <h2 lang="en">{word.word}</h2>
        <p className="wordline">{word.ipa && <span className="ipa">{word.ipa}</span>}<span>{POS_NAMES[word.pos]}</span><SpeakButton word={word} /></p>
        {flipped && (
          <div className="back">
            <p className="vi">{word.vi}</p>
            <p lang="en">{word.def}</p>
            <blockquote><p lang="en" className="reading">{word.example}</p><p>{word.exampleVi}</p></blockquote>
          </div>
        )}
      </article>
      <div className="answers">
        {flipped ? (
          <>
            <button className="btn wrong" onClick={() => answer(false)}>Chưa nhớ <kbd>1</kbd></button>
            <button className="btn right" onClick={() => answer(true)}>Đã nhớ <kbd>2</kbd></button>
          </>
        ) : <button className="btn primary" onClick={() => setFlipped(true)}>Xem nghĩa <kbd>Space</kbd></button>}
      </div>
    </div>
  )
}
