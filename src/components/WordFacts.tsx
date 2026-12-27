import '../pages/Vocab.css'
import { useState } from 'react'
import { Link } from 'react-router'
import { useProgress } from '../lib/store.ts'
import type { Note, Word } from '../types.ts'

/** What there is to know about a word, below its heading: picture, meaning, example, collocations. */
export function WordFacts({ word }: { word: Word }) {
  const note = useProgress().notes[word.word]
  const [broken, setBroken] = useState<string>()
  return (
    <div className="vo-facts">
      {word.image && word.image !== broken && (
        <img className="vo-picture" src={`${import.meta.env.BASE_URL}media/words/${encodeURIComponent(word.image)}`} alt={`Hình minh họa: ${word.vi}`} loading="lazy" onError={() => setBroken(word.image)} />
      )}
      <div>
        {word.vi && <p className="vi">{word.vi}</p>}
        {word.def && <p lang="en" className="vo-def">{word.def}</p>}
      </div>
      {word.example && <blockquote><p lang="en" className="reading">{word.example}</p>{word.exampleVi && <p>{word.exampleVi}</p>}</blockquote>}
      {note && <NoteFacts note={note} word={word} />}
      {!!word.collocations?.length && (
        <section>
          <h3>Cụm từ hay gặp</h3>
          <ul className="vo-chunks" lang="en">{word.collocations.map((c) => <li key={c}>{c}</li>)}</ul>
        </section>
      )}
    </div>
  )
}

/** The learner's own notes, without repeating what the entry above already says. */
function NoteFacts({ note, word }: { note: Note; word: Word }) {
  return (
    <section className="vo-note">
      <h3>Ghi chú của bạn</h3>
      {note.vi && note.vi !== word.vi && <p><strong>{note.vi}</strong></p>}
      {note.def && note.def !== word.def && <p lang="en">{note.def}</p>}
      {note.example && note.example !== word.example && <p lang="en" className="reading">{note.example}</p>}
      {note.note && <p className="vo-own">{note.note}</p>}
      {note.context && note.context !== word.example && <p>Gặp trong câu: <span lang="en" className="reading">{note.context}</span></p>}
      {note.from && <p>Ghi từ bài <Link to={note.from.to} lang="en">{note.from.title}</Link></p>}
    </section>
  )
}
