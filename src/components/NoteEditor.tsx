import './WordLookup.css'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { loadWords } from '../lib/data.ts'
import { lookUp, lookUpEnglish, type Sense } from '../lib/dictionary.ts'
import { dayKey } from '../lib/srs.ts'
import { removeNote, saveNote, useProgress } from '../lib/store.ts'
import type { Note } from '../types.ts'
import { POS_NAMES, SpeakButton } from './ui.tsx'

/** Cambridge does not let other sites copy its entries, so the learner opens the page and pastes what helps. */
export function CambridgeLinks({ word }: { word: string }) {
  const at = (set: string) => `https://dictionary.cambridge.org/dictionary/${set}/${encodeURIComponent(word)}`
  return <p className="nw-links">Cambridge: <a href={at('english-vietnamese')} target="_blank" rel="noreferrer">Anh-Việt</a> <a href={at('english')} target="_blank" rel="noreferrer">Anh-Anh</a></p>
}

/** A dialog to write a note, new or old. `start` holds what is known so far. */
export function NoteEditor({ start, onClose }: { start: Note; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  const [note, setNote] = useState(start)
  const [senses, setSenses] = useState<Sense[]>([])
  const saved = start.word in useProgress().notes
  const empty = !note.vi.trim() && !note.def.trim()

  useEffect(() => { box.current!.showModal() }, [])
  // More senses are a help, not a need: without them the form still works.
  useEffect(() => {
    void Promise.all([lookUp, lookUpEnglish].map((look) => look(start.word).then((e) => e?.senses ?? [], () => [])))
      .then(([first, english]) => setSenses([...first!, ...english!.filter((s) => !first!.some((o) => o.def === s.def))]))
  }, [start.word])

  function close() {
    if (JSON.stringify(note) === JSON.stringify(start) || confirm('Bỏ những gì vừa ghi?')) onClose()
  }
  function save() {
    if (empty) return
    saveNote({ ...note, vi: note.vi.trim(), def: note.def.trim(), example: note.example.trim(), note: note.note.trim(), at: note.at || dayKey() })
    onClose()
  }
  async function remove() {
    if (!confirm(`Xóa ghi chú của từ “${note.word}”?`)) return
    const listed = (await loadWords()).some((w) => w.word === note.word)
    removeNote(note.word, listed)
    onClose()
  }
  const field = (key: 'vi' | 'def' | 'example' | 'note', label: string, rows: number, english = false) => (
    <label className="field"><span>{label}</span><textarea rows={rows} lang={english ? 'en' : 'vi'} maxLength={1000} value={note[key]} onChange={(e) => setNote({ ...note, [key]: e.target.value })} /></label>
  )

  // Outside the lesson's form, which would otherwise be handed in by this one.
  return createPortal(
    <dialog ref={box} className="nw-editor" aria-labelledby="nw-title" onCancel={(e) => { e.preventDefault(); close() }}>
      <form onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); save() }}>
        <header><h2 id="nw-title" lang="en">{note.word}</h2><SpeakButton word={{ ...note, level: '', topic: '', exampleVi: '' }} /></header>
        <p className="wordline">{note.ipa && <span className="ipa">{note.ipa}</span>}<span>{POS_NAMES[note.pos]}</span></p>
        <CambridgeLinks word={note.word} />
        <p className="hint">Mở Cambridge, chép định nghĩa và ví dụ bạn thấy dễ hiểu rồi dán vào đây.</p>
        {field('vi', 'Nghĩa tiếng Việt', 1)}
        {field('def', 'Định nghĩa', 2, true)}
        {field('example', 'Ví dụ', 2, true)}
        {field('note', 'Ghi chú riêng: mẹo nhớ, cụm từ đi kèm', 2)}
        {senses.length > 0 && (
          <details className="nw-senses">
            <summary>Chọn nghĩa khác từ từ điển ({senses.length})</summary>
            <ul>{senses.map((s, i) => (
              <li key={i}>
                <div><span>{POS_NAMES[s.pos]}</span>{s.vi && <p>{s.vi}</p>}{s.def && <p lang="en">{s.def}</p>}{s.example && <p lang="en" className="reading">{s.example}</p>}</div>
                <button type="button" className="btn" aria-label={`Dùng nghĩa ${i + 1}`} onClick={() => setNote({ ...note, pos: s.pos, vi: s.vi || note.vi, def: s.def || note.def, example: s.example || note.example })}>Dùng</button>
              </li>
            ))}</ul>
          </details>
        )}
        {note.context && <p className="nw-context">Gặp trong câu: <span lang="en" className="reading">{note.context}</span></p>}
        <div className="actions">
          <button className="btn primary" disabled={empty}>Lưu</button>
          <button type="button" className="btn" onClick={close}>Hủy</button>
          {saved && <button type="button" className="link" onClick={() => void remove()}>Xóa ghi chú</button>}
        </div>
        {empty && <p className="hint">Cần ít nhất nghĩa tiếng Việt hoặc định nghĩa để lưu.</p>}
      </form>
    </dialog>, document.body)
}
