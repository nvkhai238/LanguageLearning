import './WordLookup.css'
import { useEffect, useState } from 'react'
import { lookUp, type Entry } from '../lib/dictionary.ts'
import { dayKey } from '../lib/srs.ts'
import { saveNote, useProgress } from '../lib/store.ts'
import type { Note } from '../types.ts'
import { CambridgeLinks } from './NoteEditor.tsx'
import { POS_NAMES, SpeakButton } from './ui.tsx'

type Props = { text: string; /** The sentence it stands in; empty for a word that was typed. */ context: string; from: Note['from']; onEdit: (note: Note) => void }

/** What the dictionaries say about a word, with buttons to keep it. Give it a new key for a new word. */
export function WordCard({ text, context, from, onEdit }: Props) {
  const { notes } = useProgress()
  const [found, setFound] = useState<Entry | null | 'loading' | 'failed'>('loading')
  const [chosen, setChosen] = useState<number | null>(null)
  useEffect(() => {
    let current = true
    lookUp(text).then((e) => { if (current) setFound(e) }, () => { if (current) setFound('failed') })
    return () => { current = false }
  }, [text])

  const entry = typeof found === 'object' ? found : null
  const word = entry?.word ?? text.toLowerCase()
  const note = Object.hasOwn(notes, word) ? notes[word] : undefined
  const saved = note && entry ? entry.senses.findIndex((s) => s.vi === note.vi && s.def === note.def) : -1
  const sense = chosen ?? Math.max(0, saved)
  const picked = entry?.senses[sense]
  /** The passage's sentence stands in for a missing example. */
  const draft: Note = {
    word, pos: picked?.pos ?? '', ipa: entry?.ipa ?? '', audio: entry?.audio ?? null,
    vi: picked?.vi ?? '', def: picked?.def ?? '', example: picked?.example || context, note: '', context, from, at: dayKey(),
  }

  return (
    <div className="nw-card">
      <header><strong lang="en">{word}</strong>{entry && <SpeakButton word={{ ...draft, level: '', topic: '', exampleVi: '' }} />}</header>
      {entry && <p className="wordline">{entry.ipa && <span className="ipa">{entry.ipa}</span>}{entry.level && <span>{entry.level}</span>}</p>}
      {context && <p className="nw-context">Trong bài: <span lang="en" className="reading">{context}</span></p>}
      {entry ? (
        <fieldset className="nw-pick">
          <legend>{entry.senses.length > 1 ? 'Chọn nghĩa hợp với câu' : 'Nghĩa'}</legend>
          {entry.senses.map((s, i) => (
            <label key={i}>
              <input type="radio" name="sense" checked={i === sense} onChange={() => setChosen(i)} />
              <span>
                <em>{POS_NAMES[s.pos]}</em> {s.vi && <b>{s.vi}</b>} {s.def && <span lang="en">{s.def}</span>}
                {i === sense && s.example && <span lang="en" className="nw-example">{s.example}</span>}
              </span>
            </label>
          ))}
        </fieldset>
      ) : <p role="status">{found === 'loading' ? 'Đang tra từ...' : found === 'failed' ? 'Chưa tra được từ này, kiểm tra kết nối mạng. Bạn vẫn có thể tự ghi nghĩa.' : 'Từ điển chưa có từ này. Bạn có thể tra Cambridge rồi tự ghi nghĩa.'}</p>}
      {note?.note && <p className="vo-own">{note.note}</p>}
      <CambridgeLinks word={word} />
      {note && <p className="vo-saved" role="status">Đã lưu, có trong lịch ôn của bạn</p>}
      <div className="nw-buttons">
        {note && picked && chosen !== null && chosen !== saved && <button type="button" className="btn primary" onClick={() => saveNote({ ...note, pos: picked.pos, vi: picked.vi, def: picked.def, example: picked.example || note.example })}>Đổi sang nghĩa này</button>}
        {!note && entry && <button type="button" className="btn primary" onClick={() => saveNote(draft)}>Lưu từ</button>}
        {found !== 'loading' && <button type="button" className="btn" onClick={() => onEdit(note ?? draft)}>{note ? 'Sửa ghi chú' : 'Ghi chú thêm'}</button>}
      </div>
    </div>
  )
}
