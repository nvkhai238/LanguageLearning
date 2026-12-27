import './Vocab.css'
import { use, useDeferredValue, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon.tsx'
import { Bar, Cover, LevelTag, POS_NAMES, Select, SpeakButton, TOPIC_NAMES } from '../components/ui.tsx'
import { WordFacts } from '../components/WordFacts.tsx'
import { loadWords } from '../lib/data.ts'
import { bare, searchWords } from '../lib/lookup.ts'
import { MASTERED_BOX, isDue, type Card } from '../lib/srs.ts'
import { addWord, useProgress } from '../lib/store.ts'
import { LEVELS, type Word } from '../types.ts'

const PAGE = 60
const STATUS = [['', 'Tất cả'], ['new', 'Chưa học'], ['due', 'Cần ôn'], ['learned', 'Trong danh sách ôn'], ['mastered', 'Thuộc lâu']] as const
const FILTERS = ['q', 'level', 'topic', 'status', 'all'] as const
const topicName = (t: string) => TOPIC_NAMES[t] ?? t
const stateName = (card: Card | undefined) => (!card ? '' : isDue(card) ? 'Cần ôn' : card.box >= MASTERED_BOX ? 'Thuộc lâu' : 'Đang học')

export function Vocab() {
  const words = use(loadWords())
  const { cards } = useProgress()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [shown, setShown] = useState(PAGE)
  const get = (k: string) => params.get(k) ?? ''
  const set = (k: string, v: string) => {
    setShown(PAGE)
    // A change of filter also closes the word: going back would otherwise restore the old filter.
    setParams((p) => { v ? p.set(k, v) : p.delete(k); p.delete('word'); return p }, { replace: true })
  }
  const [level, topic, status] = [get('level'), get('topic'), get('status')]
  const search = useDeferredValue(get('q'))
  const browsing = FILTERS.some((k) => get(k).trim())
  const open = words.find((w) => w.word === params.get('word'))

  function show(word: string) {
    // The first word adds a history entry, so the back button closes the panel; later ones replace it.
    setParams((p) => { p.set('word', word); return p }, { replace: !!open, state: open ? location.state : { opened: true } })
  }
  function close() {
    if (location.state?.opened) navigate(-1)
    else setParams((p) => { p.delete('word'); return p }, { replace: true })
  }
  // Opened words, newest first: a related word may have no row in this list.
  const visited = useRef<string[]>([])
  useEffect(() => {
    if (open) { visited.current.unshift(open.word); return }
    if (document.activeElement === document.body) visited.current.map((w) => document.getElementById(`w-${w}`)).find(Boolean)?.focus()
    visited.current = []
  }, [open])

  const found = !browsing ? [] : searchWords(words.filter((w) => {
    const card = cards[w.word]
    return (!level || w.level === level) && (!topic || w.topic === topic)
      && (!status || (status === 'new' ? !card : status === 'due' ? card && isDue(card) : status === 'mastered' ? card && card.box >= MASTERED_BOX : card))
  }), search)
  const topics = [...new Set(words.map((w) => w.topic))].sort((a, b) => topicName(a).localeCompare(topicName(b), 'vi'))
  const study = new URLSearchParams({ ...(level && { level }), ...(topic && { topic }) })
  const scope = [level, topic && topicName(topic)].filter(Boolean).join(', ')

  return (
    <div className="page">
      <header className="pagehead">
        <h1>Từ vựng</h1>
        {browsing && <Link className="btn primary" to={`/study?${study}`}>{scope ? `Học từ ${scope}` : 'Học ngay'}</Link>}
      </header>
      <div className="filters" role="search">
        <label className="field grow vo-search"><span>Tìm từ</span><Icon name="search" /><input type="search" value={get('q')} onChange={(e) => set('q', e.target.value)} placeholder="Tiếng Anh hoặc tiếng Việt" autoCapitalize="none" /></label>
        {browsing && (
          <>
            <Select label="Cấp độ" value={level} onChange={(v) => set('level', v)} options={[['', 'Tất cả'], ...LEVELS.map((l) => [l, l] as const)]} />
            <Select label="Chủ đề" value={topic} onChange={(v) => set('topic', v)} options={[['', 'Tất cả'], ...topics.map((t) => [t, topicName(t)] as const)]} />
            <Select label="Trạng thái" value={status} onChange={(v) => set('status', v)} options={STATUS} />
          </>
        )}
      </div>

      <div className={open ? 'vo-split' : undefined}>
        {browsing ? (
          <div className="vo-list">
            <div className="vo-listhead">
              <p className="count" role="status">{found.length} từ</p>
              <Link to="/vocab">Về mục lục chủ đề</Link>
            </div>
            {found.length === 0 && <p className="empty">Không có từ nào khớp. Thử bỏ bớt bộ lọc.</p>}
            <ul className="vo-rows">
              {found.slice(0, shown).map((w) => (
                <li key={w.word}>
                  <button id={`w-${w.word}`} className="vo-row" onClick={() => show(w.word)} aria-current={w === open ? 'true' : undefined}>
                    {w.image ? <img className="vo-thumb" src={`${import.meta.env.BASE_URL}media/words/${encodeURIComponent(w.image)}`} alt="" width="256" height="256" loading="lazy" decoding="async" />
                      : <span className="vo-thumb" aria-hidden="true">{w.word[0]}</span>}
                    <strong lang="en">{w.word}</strong>
                    <span className="vo-meaning">{w.vi}</span>
                    <span className="vo-side"><LevelTag level={w.level} />{cards[w.word] && <span className={`chip ${isDue(cards[w.word]!) ? 'now' : cards[w.word]!.box >= MASTERED_BOX ? 'done' : ''}`}>{stateName(cards[w.word])}</span>}</span>
                  </button>
                  <SpeakButton word={w} />
                </li>
              ))}
            </ul>
            {found.length > shown && <button className="btn more" onClick={() => setShown(shown + PAGE)}>Xem thêm {Math.min(PAGE, found.length - shown)} từ</button>}
          </div>
        ) : <Contents words={words} cards={cards} topics={topics} />}
        {open && <Detail word={open} words={words} card={cards[open.word]} onShow={show} onClose={close} />}
      </div>
    </div>
  )
}

/** The front page: ways into the list instead of the list itself. */
function Contents({ words, cards, topics }: { words: Word[]; cards: Record<string, Card>; topics: string[] }) {
  const mine = words.filter((w) => cards[w.word])
  const due = mine.filter((w) => isDue(cards[w.word]!)).length
  const tally = (all: Word[]) => ({ total: all.length, learned: all.filter((w) => cards[w.word]).length })
  return (
    <div className="vo-contents">
      <section className="card vo-mine">
        <h2>Danh sách của bạn</h2>
        {mine.length ? (
          <ul>
            <li className="due"><Link to="/vocab?status=due"><b>{due}</b> Cần ôn hôm nay</Link></li>
            <li><Link to="/vocab?status=learned"><b>{mine.length}</b> Tất cả từ của bạn</Link></li>
            <li><Link to="/vocab?status=mastered"><b>{mine.filter((w) => cards[w.word]!.box >= MASTERED_BOX).length}</b> Thuộc lâu</Link></li>
          </ul>
        ) : <p>Chưa có từ nào. Bấm “Học ngay” để bắt đầu với vài từ mới, hoặc mở một chủ đề bên dưới.</p>}
        <Link className="btn primary" to="/study">{due ? 'Ôn ngay' : mine.length ? 'Học từ mới' : 'Học ngay'}</Link>
      </section>
      <section>
        <div className="vo-sectionhead"><h2>Theo cấp độ</h2><Link to="/vocab?all=1">Xem cả {words.length} từ</Link></div>
        <ul className="vo-levels">
          {LEVELS.map((l) => {
            const { total, learned } = tally(words.filter((w) => w.level === l))
            return (
              <li key={l}>
                <Link className="card" to={`/vocab?level=${l}`}>
                  <strong>{l}</strong>
                  <span className="vo-tally">{learned > 0 && `${learned}/`}{total} từ</span>
                  <Bar value={learned / total} />
                </Link>
              </li>
            )
          })}
        </ul>
      </section>
      <section>
        <h2>Theo chủ đề</h2>
        <ul className="vo-topics">
          {topics.map((t) => {
            const { total, learned } = tally(words.filter((w) => w.topic === t))
            return (
              <li key={t}>
                <Link className="card" to={`/vocab?topic=${encodeURIComponent(t)}`}>
                  <Cover topic={t} />
                  <strong>{topicName(t)}</strong>
                  <span className="vo-tally">{learned > 0 && `${learned}/`}{total} từ</span>
                  <Bar value={learned / total} />
                </Link>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}

const wide = matchMedia('(min-width: 1000px)')
const onWide = (listener: () => void) => { wide.addEventListener('change', listener); return () => wide.removeEventListener('change', listener) }

type DetailProps = { word: Word; words: Word[]; card: Card | undefined; onShow: (word: string) => void; onClose: () => void }

function Detail({ word, words, card, onShow, onClose }: DetailProps) {
  const isWide = useSyncExternalStore(onWide, () => wide.matches)
  const box = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    const dialog = box.current!
    // Beside the list on a wide screen; on a phone a full sheet that keeps focus inside.
    isWide ? dialog.show() : dialog.showModal()
    heading.current?.focus()
    return () => dialog.close()
  }, [isWide])
  useEffect(() => {
    box.current?.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [word])
  useEffect(() => {
    if (!isWide) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const related = (list: string[]) => list.map((text) => {
    const hit = words.find((w) => w.word === bare(text).toLowerCase() && w !== word)
    return <li key={text} lang="en">{hit ? <button className="link" onClick={() => onShow(hit.word)}>{text}</button> : text}</li>
  })

  return (
    <dialog ref={box} className="vo-detail" aria-labelledby="vo-word" onCancel={(e) => { e.preventDefault(); onClose() }}>
      <button className="vo-close" onClick={onClose} aria-label="Đóng"><Icon name="close" /></button>
      <h2 id="vo-word" ref={heading} tabIndex={-1} lang="en">{word.word}</h2>
      <p className="wordline">{word.ipa && <span className="ipa">{word.ipa}</span>}<span>{POS_NAMES[word.pos]}</span><LevelTag level={word.level} /><SpeakButton word={word} /></p>
      <div className="vo-status">
        {card
          ? <p><strong>{stateName(card)}</strong>, mức nhớ {card.box}/5{!isDue(card) && `, ôn lại ngày ${card.due.split('-').reverse().slice(0, 2).join('/')}`}</p>
          : <button className="btn primary" onClick={() => { addWord(word.word); heading.current?.focus() }}>Thêm vào danh sách ôn</button>}
      </div>
      <WordFacts word={word} />
      {!!word.family?.length && <section><h3>Họ từ</h3><ul className="vo-related">{related(word.family)}</ul></section>}
      {!!word.synonyms?.length && <section><h3>Từ gần nghĩa</h3><ul className="vo-related">{related(word.synonyms)}</ul></section>}
      <p className="hint">Chủ đề: {topicName(word.topic)}</p>
    </dialog>
  )
}
