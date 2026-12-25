import { use, useDeferredValue, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { LevelTag, POS_NAMES, Select, SpeakButton, TOPIC_NAMES } from '../components/ui.tsx'
import { loadWords } from '../lib/data.ts'
import { MASTERED_BOX, isDue } from '../lib/srs.ts'
import { useProgress } from '../lib/store.ts'
import { LEVELS } from '../types.ts'

const PAGE = 50
const STATUS = [['', 'Tất cả'], ['new', 'Chưa học'], ['due', 'Cần ôn'], ['learned', 'Đã học']] as const

export function Vocab() {
  const words = use(loadWords())
  const { cards } = useProgress()
  const [params, setParams] = useSearchParams()
  const [shown, setShown] = useState(PAGE)
  const get = (k: string) => params.get(k) ?? ''
  const set = (k: string, v: string) => {
    setShown(PAGE)
    setParams((p) => { v ? p.set(k, v) : p.delete(k); return p }, { replace: true })
  }
  const [level, topic, status] = [get('level'), get('topic'), get('status')]
  const search = useDeferredValue(get('q').trim().toLowerCase())

  const found = words.filter((w) => {
    const card = cards[w.word]
    return (!level || w.level === level) && (!topic || w.topic === topic)
      && (!search || w.word.includes(search) || w.vi.toLowerCase().includes(search))
      && (!status || (status === 'new' ? !card : status === 'due' ? card && isDue(card) : card))
  })
  const topics = [...new Set(words.map((w) => w.topic))].sort((a, b) => TOPIC_NAMES[a]!.localeCompare(TOPIC_NAMES[b]!, 'vi'))
  const study = new URLSearchParams({ ...(level && { level }), ...(topic && { topic }) })

  return (
    <div className="page">
      <header className="pagehead">
        <h1>Từ vựng</h1>
        <Link className="btn primary" to={`/study?${study}`}>Học 20 từ {[level, topic && TOPIC_NAMES[topic]].filter(Boolean).join(', ')}</Link>
      </header>
      <div className="filters" role="search">
        <label className="field grow"><span>Tìm từ</span><input type="search" value={get('q')} onChange={(e) => set('q', e.target.value)} placeholder="Tiếng Anh hoặc tiếng Việt" /></label>
        <Select label="Cấp độ" value={level} onChange={(v) => set('level', v)} options={[['', 'Tất cả'], ...LEVELS.map((l) => [l, l] as const)]} />
        <Select label="Chủ đề" value={topic} onChange={(v) => set('topic', v)} options={[['', 'Tất cả'], ...topics.map((t) => [t, TOPIC_NAMES[t]!] as const)]} />
        <Select label="Trạng thái" value={status} onChange={(v) => set('status', v)} options={STATUS} />
      </div>
      <p className="count" role="status">{found.length} từ</p>
      {found.length === 0 && <p className="empty">Không có từ nào khớp. Thử bỏ bớt bộ lọc.</p>}
      <ul className="words">
        {found.slice(0, shown).map((w) => {
          const box = cards[w.word]?.box
          return (
            <li key={w.word}>
              <SpeakButton word={w} />
              <div>
                <h2 lang="en">{w.word}</h2>
                <p className="wordline">{w.ipa && <span className="ipa">{w.ipa}</span>}<span>{POS_NAMES[w.pos]}</span></p>
              </div>
              <div className="sense">
                <p><strong>{w.vi}</strong></p>
                <p lang="en">{w.def}</p>
                <details><summary>Ví dụ</summary><p lang="en" className="reading">{w.example}</p><p>{w.exampleVi}</p></details>
              </div>
              <div className="side"><LevelTag level={w.level} />{box !== undefined && <span className="state">{box >= MASTERED_BOX ? 'Thuộc lâu' : 'Đang học'}</span>}</div>
            </li>
          )
        })}
      </ul>
      {found.length > shown && <button className="btn more" onClick={() => setShown(shown + PAGE)}>Xem thêm {Math.min(PAGE, found.length - shown)} từ</button>}
    </div>
  )
}
