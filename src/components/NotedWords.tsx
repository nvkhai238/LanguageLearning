import './WordLookup.css'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { baseForms } from '../lib/lookup.ts'
import { useProgress } from '../lib/store.ts'
import type { Note } from '../types.ts'
import { NoteEditor } from './NoteEditor.tsx'

/** The words noted in this text, for the top of its article. Also underlines every noted word in the paragraphs. */
export function NotedWords({ to, quote }: { to: string; /** The evidence shown: marking it replaces text nodes. */ quote: string }) {
  const { notes } = useProgress()
  const [editing, setEditing] = useState<Note | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const here = Object.values(notes).filter((n) => n.from?.to === to)

  useEffect(() => {
    // Highlights leave the page's elements alone, so selecting and marking still work. Older browsers go without.
    if (!('highlights' in CSS)) return
    const ranges: Range[] = []
    for (const p of box.current!.parentElement!.querySelectorAll(':scope > p:not(.hint)')) {
      const texts = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
      for (let node = texts.nextNode(); node; node = texts.nextNode()) {
        for (const { 0: token, index } of node.textContent!.matchAll(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)) {
          if (!baseForms(token).some((f) => Object.hasOwn(notes, f))) continue
          const range = new Range()
          range.setStart(node, index)
          range.setEnd(node, index + token.length)
          ranges.push(range)
        }
      }
    }
    CSS.highlights.set('noted', new Highlight(...ranges))
    return () => { CSS.highlights.delete('noted') }
  }, [notes, to, quote])

  return (
    <div ref={box} lang="vi">
      {here.length > 0 && (
        <details className="nw-here">
          <summary>Từ đã ghi trong bài ({here.length})</summary>
          <ul>{here.map((n) => <li key={n.word}><strong lang="en">{n.word}</strong><span>{n.vi || n.def}</span><button type="button" className="link" aria-label={`Sửa ghi chú ${n.word}`} onClick={() => setEditing(n)}>Sửa</button></li>)}</ul>
          <p><Link to={`/study?from=${encodeURIComponent(to)}`}>Ôn các từ của bài này</Link></p>
        </details>
      )}
      {editing && <NoteEditor start={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
