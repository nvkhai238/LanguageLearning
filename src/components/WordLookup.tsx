import './WordLookup.css'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { loadWords } from '../lib/data.ts'
import { findWord } from '../lib/lookup.ts'
import { addWord, useProgress } from '../lib/store.ts'
import type { Word } from '../types.ts'
import { POS_NAMES, SpeakButton } from './ui.tsx'

const CONTROLS = 'a, button, input, textarea, select, label, [contenteditable]'
const HEIGHT = 260
type Found = { text: string; word: Word | undefined; style: CSSProperties }

/**
 * Lets the learner look up a word by double-clicking it, or by selecting it on a touch screen.
 * Only text marked lang="en" reacts. The wrapper takes no part in the layout.
 */
export function WordLookup({ children }: { children: ReactNode }) {
  const area = useRef<HTMLDivElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const touch = useRef(false)
  const [found, setFound] = useState<Found | null>(null)
  const { cards } = useProgress()

  function look() {
    const selection = getSelection()
    const text = selection?.toString().trim() ?? ''
    if (!selection?.rangeCount || !/^[A-Za-z]+(?:['’-][A-Za-z]+)*$/.test(text)) return
    const range = selection.getRangeAt(0)
    // Double-clicking the last word of a line can end the range in the next element, so judge by the start.
    const at = range.startContainer.parentElement
    if (!at || !area.current?.contains(at) || at.closest(CONTROLS) || !at.closest('[lang]')?.getAttribute('lang')?.startsWith('en')) return
    const box = range.getBoundingClientRect()
    const above = box.bottom + HEIGHT > innerHeight && box.top > HEIGHT
    const style: CSSProperties = { left: Math.max(12, Math.min(box.left, innerWidth - 332)), ...(above ? { bottom: innerHeight - box.top + 6 } : { top: box.bottom + 6 }) }
    // A failed download only means no popover; the page itself still works.
    loadWords().then((words) => setFound({ text, word: findWord(words, text), style }), () => {})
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

  const word = found?.word
  return (
    <>
      <div className="vo-lookup-area" ref={area} onDoubleClick={() => { if (!touch.current) look() }}>{children}</div>
      {found && createPortal(
        <div ref={pop} popover="auto" className="vo-pop" role="dialog" aria-label={`Nghĩa của từ ${found.text}`} style={found.style}
          onToggle={(e) => { if (e.newState === 'closed') setFound(null) }}>
          {word ? (
            <>
              <header><strong lang="en">{word.word}</strong><SpeakButton word={word} /></header>
              <p className="wordline">{word.ipa && <span className="ipa">{word.ipa}</span>}<span>{POS_NAMES[word.pos]}</span><span>{word.level}</span></p>
              <p><strong>{word.vi}</strong></p>
              <p lang="en" className="vo-def">{word.def}</p>
              {cards[word.word] ? <p className="vo-saved" role="status">Đã có trong danh sách ôn</p>
                : <button type="button" className="btn" onClick={() => addWord(word.word)}>Thêm vào danh sách ôn</button>}
            </>
          ) : <p>Wordhaven chưa có từ <strong lang="en">{found.text}</strong>.</p>}
        </div>, document.body)}
    </>
  )
}
