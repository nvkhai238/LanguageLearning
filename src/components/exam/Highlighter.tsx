import { useEffect, useRef, useState, type RefObject } from 'react'
import { addMark, sameSpot } from '../../lib/exam.ts'
import type { Mark } from '../../types.ts'

type Spot = { left: number; top: number }
export type OpenMark = { mark: Mark; spot: Spot }

/** Keeps a 17rem wide panel inside the window, under the text it belongs to. */
export const spotUnder = (rect: DOMRect): Spot => ({ left: Math.max(8, Math.min(rect.left, innerWidth - 280)), top: Math.max(8, Math.min(rect.bottom + 8, innerHeight - 200)) })

/** Turns the selected text into one highlight per block it touches. */
function selectedMarks(root: HTMLElement, section: number): { marks: Mark[]; spot: Spot } | null {
  const selection = getSelection()
  if (!selection?.rangeCount || selection.isCollapsed) return null
  const range = selection.getRangeAt(0)
  if (!root.contains(range.commonAncestorContainer)) return null
  const marks: Mark[] = []
  for (const block of root.querySelectorAll<HTMLElement>('[data-block]')) {
    if (!range.intersectsNode(block)) continue
    const offset = (node: Node, at: number) => {
      const before = document.createRange()
      before.selectNodeContents(block)
      before.setEnd(node, at)
      return before.toString().length
    }
    const start = block.contains(range.startContainer) ? offset(range.startContainer, range.startOffset) : 0
    const end = block.contains(range.endContainer) ? offset(range.endContainer, range.endOffset) : block.textContent.length
    if (end > start) marks.push({ section, paragraph: Number(block.dataset.block), start, end, note: '' })
  }
  return marks.length ? { marks, spot: spotUnder(range.getBoundingClientRect()) } : null
}

type Props = { root: RefObject<HTMLElement | null>; section: number; marks: Mark[]; onChange: (marks: Mark[]) => void; open: OpenMark | null; setOpen: (open: OpenMark | null) => void }

export function Highlighter({ root, section, marks, onChange, open, setOpen }: Props) {
  const [found, setFound] = useState<ReturnType<typeof selectedMarks>>(null)
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let wait = 0
    const look = () => { clearTimeout(wait); wait = window.setTimeout(() => setFound(root.current && selectedMarks(root.current, section)), 150) }
    document.addEventListener('selectionchange', look)
    return () => { clearTimeout(wait); document.removeEventListener('selectionchange', look) }
  }, [section])

  function paint(withNote: boolean) {
    if (!found) return
    const next = found.marks.reduce(addMark, marks)
    onChange(next)
    getSelection()?.removeAllRanges()
    setFound(null)
    // addMark puts the new one last; it may have grown over its neighbours.
    setOpen(withNote ? { mark: next.at(-1)!, spot: found.spot } : null)
  }

  useEffect(() => {
    if (!found && !open) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setFound(null); setOpen(null) }
      if (!found || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).matches('input:not([type=radio]), textarea, select')) return
      if (e.key === 'h' || e.key === 'n') { e.preventDefault(); paint(e.key === 'n') }
    }
    const press = (e: PointerEvent) => { if (open && !panel.current?.contains(e.target as Node)) setOpen(null) }
    document.addEventListener('keydown', key)
    document.addEventListener('pointerdown', press)
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', press) }
  })

  const current = open && marks.find((m) => sameSpot(m, open.mark))
  if (current) {
    return (
      <div className="ex-pop note" role="dialog" aria-label="Phần đã tô" style={open.spot} ref={panel}>
        <label>Ghi chú
          <textarea autoFocus rows={3} value={current.note} onChange={(e) => onChange(marks.map((m) => (m === current ? { ...m, note: e.target.value } : m)))} />
        </label>
        <div className="actions">
          <button type="button" className="btn" onClick={() => setOpen(null)}>Xong</button>
          <button type="button" className="link" onClick={() => { onChange(marks.filter((m) => m !== current)); setOpen(null) }}>Bỏ tô</button>
        </div>
      </div>
    )
  }
  if (!found) return null
  return (
    <div className="ex-pop" role="toolbar" aria-label="Phần đang chọn" style={found.spot} ref={panel} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>
      <button type="button" className="btn" onClick={() => paint(false)}>Tô đậm <kbd>H</kbd></button>
      <button type="button" className="btn" onClick={() => paint(true)}>Ghi chú <kbd>N</kbd></button>
    </div>
  )
}
