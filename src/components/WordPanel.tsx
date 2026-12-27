import './WordLookup.css'
import { use, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { loadWords } from '../lib/data.ts'
import { wordsIn } from '../lib/lookup.ts'
import { dayKey } from '../lib/srs.ts'
import { saveNote, useProgress } from '../lib/store.ts'
import type { Level, Note, Word } from '../types.ts'
import { NoteEditor } from './NoteEditor.tsx'
import { WordCard } from './WordCard.tsx'
import { WordSearch } from './WordSearch.tsx'
import { LevelTag, SpeakButton } from './ui.tsx'

const SHOWN = 6

/** Vocabulary work after a text is done: search, words worth learning from it, and the ones already noted. */
export function WordPanel({ texts, level, from }: { texts: string[]; level: Level; from: NonNullable<Note['from']> }) {
  const words = use(loadWords())
  const { notes, cards } = useProgress()
  const [size, setSize] = useState(SHOWN)
  const [open, setOpen] = useState('')
  const [editing, setEditing] = useState<Note | null>(null)
  const all = useMemo(() => wordsIn(texts, words, {}, level), [from.to, words, level])
  // The open one stays after saving, so that its meaning can still be changed.
  const fresh = all.filter(({ word }) => !cards[word.word] || word.word === open)
  const mine = Object.values(notes).filter((n) => n.from?.to === from.to)

  const keep = ({ word: w, context }: { word: Word; context: string }) =>
    saveNote({ word: w.word, pos: w.pos, ipa: w.ipa, audio: w.audio, vi: w.vi, def: w.def, example: w.example, note: '', context, from, at: dayKey() })

  return (
    <section className="card nw-panel" aria-labelledby="nw-panel">
      <h2 id="nw-panel">Từ vựng trong bài</h2>
      <WordSearch from={from} texts={texts} />
      {mine.length > 0 && (
        <div>
          <h3>Bạn đã ghi {mine.length} từ</h3>
          <ul>{mine.map((n) => (
            <li key={n.word}><p><strong lang="en">{n.word}</strong> <span>{n.vi || n.def}</span></p><button type="button" className="link" aria-label={`Sửa ghi chú ${n.word}`} onClick={() => setEditing(n)}>Sửa</button></li>
          ))}</ul>
          <Link className="btn primary" to={`/study?from=${encodeURIComponent(from.to)}`}>Ôn các từ của bài này</Link>
        </div>
      )}
      {fresh.length > 0 && (
        <div>
          <h3>Từ đáng học trong bài</h3>
          <p className="hint">Một từ có thể mang nghĩa khác trong bài. Bấm vào từ để xem câu gốc và chọn nghĩa.</p>
          <ul>{fresh.slice(0, size).map((f) => (
            <li key={f.word.word}>
              <SpeakButton word={f.word} />
              <p><button type="button" className="link" lang="en" aria-expanded={open === f.word.word} onClick={() => setOpen(open === f.word.word ? '' : f.word.word)}>{f.word.word}</button> <LevelTag level={f.word.level} /> <span>{f.word.vi}</span></p>
              {!cards[f.word.word] && <button type="button" className="btn" aria-label={`Lưu ${f.word.word}`} onClick={() => keep(f)}>Lưu</button>}
              {open === f.word.word && <WordCard text={f.word.word} context={f.context} from={from} onEdit={setEditing} />}
            </li>
          ))}</ul>
          {fresh.length > size && <button type="button" className="link" onClick={() => setSize(size + SHOWN)}>Xem thêm {Math.min(SHOWN, fresh.length - size)} từ</button>}
        </div>
      )}
      {editing && <NoteEditor start={editing} onClose={() => setEditing(null)} />}
    </section>
  )
}
