import { useEffect, useState } from 'react'
import { useSeconds } from '../components/ui.tsx'

const read = <T,>(storage: Storage, key: string): T | null => {
  try { return JSON.parse(storage.getItem(key) ?? 'null') } catch { return null }
}

export const lessonKey = (id: string, type = '') => `vo-anh:lesson:${id}:${type}`

/** State that survives a reload: for this tab only, or for good with localStorage. */
export function useSaved<T>(key: string, initial: T, storage: Storage = sessionStorage) {
  const [value, setValue] = useState<T>(() => read<T>(storage, key) ?? initial)
  useEffect(() => {
    // A full or blocked storage only costs the copy, not the page.
    try { storage.setItem(key, JSON.stringify(value)) } catch { /* nothing to do */ }
  }, [storage, key, value])
  return [value, setValue] as const
}

/** useSeconds that goes on from where it was after a reload. */
export function useSavedSeconds(key: string, running: boolean) {
  const [before, setBefore] = useState(() => read<number>(sessionStorage, key) ?? 0)
  const [now, setNow] = useSeconds(running)
  const seconds = before + now
  useEffect(() => { try { sessionStorage.setItem(key, String(seconds)) } catch { /* only the copy is lost */ } }, [key, seconds])
  return [seconds, () => { setBefore(0); setNow(0) }] as const
}

/** True for a lesson with answers in this tab that were not handed in. */
export function isStarted(id: string): boolean {
  const saved = read<{ answers: Record<number, string>; submitted: boolean }>(sessionStorage, lessonKey(id))
  return saved !== null && !saved.submitted && Object.values(saved.answers).some((a) => a.trim())
}
