import type { ExamQuestion, ExamSection, Option } from '../../types.ts'
import { Text, usePaper } from './paper.tsx'

export type Target = { q: ExamQuestion; at: number }

/** Matching-headings questions that name a lettered paragraph, by paragraph index. */
function headingSlots(section: ExamSection) {
  const slots = new Map<number, { q: ExamQuestion; options: Option[] }>()
  for (const group of section.groups) {
    if (group.type !== 'matching_headings') continue
    for (const q of group.questions) {
      const letter = q.prompt.match(/\b([A-Z])\W*$/)?.[1]
      const at = section.paragraphs.findIndex((p) => p.label === letter)
      if (letter && at >= 0) slots.set(at, { q, options: group.options ?? [] })
    }
  }
  return slots
}

/** The reading passage, or the transcript in a listening review. */
export function Passage({ section, target, onPlay }: { section: ExamSection; target: Target | null; onPlay?: (at: number) => void }) {
  const { answers, answer, checked, listening } = usePaper()
  const slots = headingSlots(section)
  return (
    <article className="ex-passage" lang="en">
      <h2>{section.title}</h2>
      {section.paragraphs.map((p, i) => {
        const slot = slots.get(i)
        return (
          <div key={i} className={listening ? 'ex-line' : 'ex-para'}>
            {p.heading && <h3>{p.heading}</h3>}
            {slot && (
              <label className="ex-slot">
                <b>{slot.q.n}</b>
                <span className="visually-hidden" lang="vi">Tiêu đề đoạn {p.label}, câu {slot.q.n}</span>
                <select value={answers[slot.q.n] ?? ''} disabled={checked(slot.q.n)} onChange={(e) => answer(slot.q.n, e.target.value)}>
                  <option value="" lang="vi">Chọn tiêu đề cho đoạn {p.label}</option>
                  {slot.options.map((o) => <option key={o.key} value={o.key}>{o.key}. {o.text}</option>)}
                </select>
              </label>
            )}
            {onPlay && p.at !== undefined && (
              <button type="button" className="ex-play" lang="vi" aria-label={`Nghe từ câu này: ${p.text.slice(0, 40)}`} onClick={() => onPlay(p.at!)}>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 5v14l12-7z" fill="currentColor" /></svg>
              </button>
            )}
            <p>{p.label && <b className="ex-label">{p.label}</b>} <Text id={i} {...(target?.at === i ? { quote: target.q.evidence, asked: target } : {})}>{p.text}</Text></p>
          </div>
        )
      })}
    </article>
  )
}
