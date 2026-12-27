import { useEffect, useState } from 'react'
import { LEVELS, type Level, type Phrase, type Skill, type Word } from '../types.ts'
import { coverOf } from '../lib/covers.ts'
import { speak } from '../lib/speak.ts'
import { Icon } from './Icon.tsx'

export const SKILL_NAMES: Record<Skill, string> = { reading: 'Reading', listening: 'Listening', writing: 'Writing', speaking: 'Speaking' }
export const POS_NAMES: Record<Word['pos'], string> = { noun: 'danh từ', verb: 'động từ', adjective: 'tính từ', adverb: 'trạng từ', '': '' }

/** Level name plus a four-step meter, so difficulty can be compared at a glance. */
export function LevelTag({ level }: { level: Level | '' }) {
  if (!level) return null
  const rank = LEVELS.indexOf(level)
  return (
    <span className="level">
      <span className="meter" aria-hidden="true">{LEVELS.map((l, i) => <i key={l} className={i <= rank ? 'on' : ''} />)}</span>
      {level}
    </span>
  )
}

/** A topic's picture. Decorative: the title next to it says what the item is. */
export function Cover({ topic, id }: { topic: string; id?: string }) {
  return <img className="cover" src={`${import.meta.env.BASE_URL}media/covers/${coverOf(topic, id)}.webp`} alt="" width="512" height="512" loading="lazy" decoding="async" />
}

export function SkillMark({ skill }: { skill: Skill }) {
  return <span className="skillmark" data-skill={skill}><Icon name={skill} /></span>
}

/** Share between 0 and 1. The numbers are always written next to it. */
export function Bar({ value }: { value: number }) {
  return <span className="bar" aria-hidden="true"><i style={{ width: `${Math.min(1, value) * 100}%` }} /></span>
}

export function SpeakButton({ word }: { word: Word }) {
  return (
    <button type="button" className="speak" onClick={() => speak(word)} aria-label={`Nghe phát âm ${word.word}`}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  )
}

export function Select({ label, value, options, onChange }: { label: string; value: string; options: readonly (readonly [string, string])[]; onChange: (v: string) => void }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  )
}

export function Phrases({ phrases }: { phrases: Phrase[] }) {
  return <dl className="phrases">{phrases.map((p) => <div key={p.en}><dt lang="en">{p.en}</dt><dd>{p.vi}</dd></div>)}</dl>
}

/** Seconds elapsed while running; keeps its value when paused. */
export function useSeconds(running: boolean) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    if (!running) return
    // Measure against the clock: background tabs throttle intervals.
    const start = Date.now() - seconds * 1000
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 500)
    return () => clearInterval(id)
  }, [running])
  return [seconds, setSeconds] as const
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export const TOPIC_NAMES: Record<string, string> = {
  Environment: 'Môi trường', Science: 'Khoa học', Technology: 'Công nghệ', Health: 'Sức khỏe', Education: 'Giáo dục', Society: 'Xã hội',
  Culture: 'Văn hóa', History: 'Lịch sử', Business: 'Kinh doanh', Travel: 'Du lịch', Animals: 'Động vật', Psychology: 'Tâm lý',
  Emotions: 'Cảm xúc', Communication: 'Giao tiếp', Work: 'Công việc', General: 'Tổng hợp',
}
