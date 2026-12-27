import './WordLookup.css'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { suggest, type Suggestion } from '../lib/dictionary.ts'
import { contextIn } from '../lib/lookup.ts'
import type { Note } from '../types.ts'
import { Icon } from './Icon.tsx'
import { NoteEditor } from './NoteEditor.tsx'
import { WordCard } from './WordCard.tsx'

/** A search box with suggestions; the chosen word opens below it and can be saved. */
export function WordSearch({ from, initial = '', texts = [] }: { from: Note['from']; initial?: string; /** Where to find the sentence of a searched word. */ texts?: string[] }) {
  const id = useId()
  const [query, setQuery] = useState(initial)
  const [options, setOptions] = useState<Suggestion[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [chosen, setChosen] = useState(initial)
  const [editing, setEditing] = useState<Note | null>(null)

  useEffect(() => {
    let current = true
    const wait = setTimeout(() => { void suggest(query).then((all) => { if (current) { setOptions(all); setActive(-1) } }) }, 120)
    return () => { current = false; clearTimeout(wait) }
  }, [query])

  function choose(word: string) {
    setQuery(word); setChosen(word); setOpen(false)
  }
  function onKey(e: KeyboardEvent) {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter') {
      // Never hands in the form around it.
      e.preventDefault()
      const typed = query.trim()
      // Vietnamese input is not a headword, so its best match is meant.
      const word = options[active]?.word ?? (/^[A-Za-z' -]*$/.test(typed) ? typed : options[0]?.word)
      if (word) choose(word)
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && options.length) {
      e.preventDefault()
      setOpen(true)
      setActive((active + (e.key === 'ArrowDown' ? 1 : -1) + options.length + (active < 0 && e.key === 'ArrowUp' ? 1 : 0)) % options.length)
    } else if (e.key === 'Escape' && open && options.length) {
      e.preventDefault()
      setOpen(false)
    }
  }
  const listed = open && options.length > 0

  return (
    <div className="nw-search">
      <label className="field" htmlFor={id}><span>Tìm từ hoặc cụm từ</span></label>
      <div className="nw-box">
        <Icon name="search" />
        <input
          id={id} type="search" role="combobox" value={query} placeholder="Ví dụ: carry out, bền vững" autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search"
          aria-expanded={listed} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={listed && active >= 0 ? `${id}-${active}` : undefined}
          onChange={(e) => { setQuery(e.target.value); setOpen(true) }} onKeyDown={onKey} onBlur={() => setOpen(false)}
        />
        <ul id={`${id}-list`} role="listbox" aria-label="Gợi ý" hidden={!listed}>
          {options.map((o, i) => (
            // Pressing must not take the focus, or the list would close before the click.
            <li key={o.word} id={`${id}-${i}`} role="option" aria-selected={i === active} onPointerDown={(e) => e.preventDefault()} onClick={() => choose(o.word)}><strong lang="en">{o.word}</strong><span>{o.vi}</span></li>
          ))}
        </ul>
      </div>
      {chosen && <WordCard key={chosen} text={chosen} context={contextIn(texts, chosen)} from={from} onEdit={setEditing} />}
      {editing && <NoteEditor start={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

/** Opens the search in a dialog, from any page. */
export function LookupButton({ from, initial, texts, label = 'Tra từ' }: { from: Note['from']; initial?: string; texts?: string[]; label?: string }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (open) box.current!.showModal() }, [open])
  return (
    <>
      <button type="button" className="btn nw-open" onClick={() => setOpen(true)}><Icon name="search" size={20} /><span>{label}</span></button>
      {open && createPortal(
        <dialog ref={box} className="nw-editor nw-dialog" aria-label="Tra từ" onClose={(e) => { if (e.target === box.current) setOpen(false) }}>
          <button type="button" className="vo-close" onClick={() => box.current!.close()} aria-label="Đóng"><Icon name="close" /></button>
          <h2>Tra từ</h2>
          <WordSearch from={from} initial={initial} texts={texts} />
        </dialog>, document.body)}
    </>
  )
}
