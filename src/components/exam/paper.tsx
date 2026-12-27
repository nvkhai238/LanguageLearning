import { createContext, use, useEffect, useRef } from 'react'
import { inkPieces, sameSpot } from '../../lib/exam.ts'
import type { ExamQuestion, Mark } from '../../types.ts'

export type Paper = {
  /** Highlights of the open section. */
  marks: Mark[]
  openMark: (mark: Mark, element: HTMLElement) => void
  answers: Record<number, string>
  answer: (n: number, value: string) => void
  /** True once the correction of a question may be seen. */
  checked: (n: number) => boolean
  /** Shows a question's evidence; plays it in a listening review. */
  show: (q: ExamQuestion) => void
  listening: boolean
}

export const PaperContext = createContext<Paper | null>(null)
export const usePaper = () => use(PaperContext)!

/** Numbers a text of the question area for its highlights; passage paragraphs use 0 and up. */
export const blockId = (group: number, part: number, piece = 0) => -(group * 1e6 + part * 1e3 + piece + 1)

/** A run of text that can be highlighted. Its offsets count from its own start. */
export function Text({ id, children, quote, asked }: { id: number; children: string; quote?: string; /** Changes on every request, so asking for the same quote again scrolls to it again. */ asked?: object }) {
  const { marks, openMark } = usePaper()
  const evidence = useRef<HTMLElement>(null)
  useEffect(() => {
    if (quote) evidence.current?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [quote, asked])
  return (
    <span data-block={id}>
      {inkPieces(children, marks.filter((m) => m.paragraph === id), quote).map((piece, i, all) => {
        const { mark } = piece
        const inside = piece.evidence ? <mark ref={all[i - 1]?.evidence ? undefined : evidence}>{piece.text}</mark> : piece.text
        if (!mark) return <span key={i}>{inside}</span>
        const last = !all[i + 1]?.mark || !sameSpot(all[i + 1]!.mark!, mark)
        const open = (e: { preventDefault(): void; currentTarget: HTMLElement }) => { e.preventDefault(); openMark(mark, e.currentTarget) }
        return (
          <span
            key={i} className={mark.note && last ? 'ex-ink noted' : 'ex-ink'} role="button" tabIndex={0} aria-haspopup="dialog" title={mark.note || undefined}
            // A click that ends a new selection must not open the old highlight.
            onClick={(e) => { if (getSelection()?.isCollapsed) open(e) }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') open(e) }}
          >{inside}</span>
        )
      })}
    </span>
  )
}
