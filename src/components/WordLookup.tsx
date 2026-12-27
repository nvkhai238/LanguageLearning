import './WordLookup.css'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { sentenceAt } from '../lib/lookup.ts'
import type { Note } from '../types.ts'
import { NoteEditor } from './NoteEditor.tsx'
import { WordCard } from './WordCard.tsx'

const CONTROLS = 'a, button, input, textarea, select, label, [contenteditable]'
const HEIGHT = 380
/** One word, or a phrase of up to five. */
const TERM = /^[A-Za-z]+(?:['’-][A-Za-z]+)*(?: [A-Za-z]+(?:['’-][A-Za-z]+)*){0,4}$/
type Found = { text: string; context: string; style: CSSProperties }

/** The sentence a selection starts in, without the letter in front of a paragraph. */
function sentenceOf(range: Range, at: Element): string {
  const block = at.closest('p') ?? at
  const before = new Range()
  before.selectNodeContents(block)
  before.setEnd(range.startContainer, range.startOffset)
  const label = block.querySelector('.letter, .ex-label')?.textContent.length ?? 0
  return sentenceAt(block.textContent.slice(label), before.toString().length - label)
}

/**
 * Lets the learner look up a word by double-clicking it, or a word or short phrase by selecting it, and note it down.
 * Only text marked lang="en" reacts. The wrapper takes no part in the layout.
 */
export function WordLookup({ children, from }: { children: ReactNode; from: Note['from'] }) {
  const area = useRef<HTMLDivElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const touch = useRef(false)
  const [found, setFound] = useState<Found | null>(null)
  const [editing, setEditing] = useState<Note | null>(null)

  function look() {
    const selection = getSelection()
    const text = selection?.toString().trim() ?? ''
    if (!selection?.rangeCount || !TERM.test(text)) return
    const range = selection.getRangeAt(0)
    // Double-clicking the last word of a line can end the range in the next element, so judge by the start.
    const at = range.startContainer.parentElement
    if (!at || !area.current?.contains(at) || at.closest(CONTROLS) || !at.closest('[lang]')?.getAttribute('lang')?.startsWith('en')) return
    const box = range.getBoundingClientRect()
    const below = innerHeight - box.bottom
    const above = below < HEIGHT && box.top > below
    const style: CSSProperties = { left: Math.max(12, Math.min(box.left, innerWidth - 372)), maxHeight: (above ? box.top : below) - 18, ...(above ? { bottom: innerHeight - box.top + 6 } : { top: box.bottom + 6 }) }
    setFound({ text, context: sentenceOf(range, at), style })
  }
  // A drag may end on an old selection, which the browser clears only after this event.
  function lookAtPhrase() {
    if (!touch.current) setTimeout(() => { if (/\S\s+\S/.test(getSelection()?.toString() ?? '')) look() })
  }

  useEffect(() => { if (found) pop.current?.showPopover() }, [found])

  useEffect(() => {
    let timer = 0
    const onDown = (e: PointerEvent) => { touch.current = e.pointerType === 'touch' }
    const onSelect = () => {
      clearTimeout(timer)
      // Wait until the learner stops dragging the selection handles.
      if (touch.current) timer = window.setTimeout(look, 400)
    }
    const onScroll = (e: Event) => { if (!touch.current && e.target !== pop.current) pop.current?.hidePopover() }
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('selectionchange', onSelect)
    document.addEventListener('scroll', onScroll, true)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('selectionchange', onSelect)
      document.removeEventListener('scroll', onScroll, true)
    }
  }, [])

  return (
    <>
      <div className="vo-lookup-area" ref={area} onDoubleClick={() => { if (!touch.current) look() }} onMouseUp={lookAtPhrase}>{children}</div>
      {found && createPortal(
        <div ref={pop} popover="auto" className="vo-pop" role="dialog" aria-label={`Nghĩa của từ ${found.text}`} style={found.style}
          onToggle={(e) => { if (e.newState === 'closed') setFound(null) }}>
          <WordCard key={`${found.text} ${found.context}`} text={found.text} context={found.context} from={from} onEdit={(note) => { setEditing(note); pop.current?.hidePopover() }} />
        </div>, document.body)}
      {editing && <NoteEditor start={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
