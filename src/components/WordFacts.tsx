import '../pages/Vocab.css'
import { useState } from 'react'
import type { Word } from '../types.ts'

/** What there is to know about a word, below its heading: picture, meaning, example, collocations. */
export function WordFacts({ word }: { word: Word }) {
  const [broken, setBroken] = useState<string>()
  return (
    <div className="vo-facts">
      {word.image && word.image !== broken && (
        <img className="vo-picture" src={`${import.meta.env.BASE_URL}media/words/${encodeURIComponent(word.image)}`} alt={`Hình minh họa: ${word.vi}`} loading="lazy" onError={() => setBroken(word.image)} />
      )}
      <div>
        <p className="vi">{word.vi}</p>
        <p lang="en" className="vo-def">{word.def}</p>
      </div>
      <blockquote><p lang="en" className="reading">{word.example}</p><p>{word.exampleVi}</p></blockquote>
      {!!word.collocations?.length && (
        <section>
          <h3>Cụm từ hay gặp</h3>
          <ul className="vo-chunks" lang="en">{word.collocations.map((c) => <li key={c}>{c}</li>)}</ul>
        </section>
      )}
    </div>
  )
}
