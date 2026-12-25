import { use } from 'react'
import { Link } from 'react-router'
import { LevelTag, POS_NAMES, SKILL_NAMES, SpeakButton, TOPIC_NAMES } from '../components/ui.tsx'
import { loadLessons, loadWords } from '../lib/data.ts'
import { MASTERED_BOX, dayKey, isDue, pickSession, streak } from '../lib/srs.ts'
import { useProgress } from '../lib/store.ts'
import { LEVELS, SKILLS } from '../types.ts'

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

export function Home() {
  const words = use(loadWords())
  const lessons = use(loadLessons())
  const { cards, results, days } = useProgress()
  const due = Object.values(cards).filter((c) => isDue(c)).length
  const next = pickSession(words, cards, 1)[0]
  const run = streak(days)
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = new Date()
    date.setDate(date.getDate() - 6 + i)
    return { key: dayKey(date), name: WEEKDAYS[date.getDay()]!, day: date.getDate() }
  })

  return (
    <div className="page home">
      <h1 className="visually-hidden">Hôm nay</h1>
      {next && (
        <section className="notebook" aria-labelledby="next-word">
          <p className="hint">{cards[next.word] ? 'Từ cần ôn tiếp theo' : 'Từ mới tiếp theo'}</p>
          <h2 id="next-word" lang="en">{next.word}</h2>
          <p className="wordline">{next.ipa && <span className="ipa">{next.ipa}</span>}<span>{POS_NAMES[next.pos]}</span><LevelTag level={next.level} /><SpeakButton word={next} /></p>
          <div className="actions">
            <Link className="btn primary" to="/study">{due > 0 ? `Ôn ${Math.min(due, 20)} từ đến hạn` : 'Học 20 từ mới'}</Link>
            <Link className="btn" to="/vocab">Chọn theo cấp độ, chủ đề</Link>
          </div>
        </section>
      )}

      <section className="week" aria-label="Bảy ngày gần nhất">
        <h2>{run > 0 ? `${run} ngày học liên tiếp` : 'Bắt đầu chuỗi ngày học hôm nay'}</h2>
        <ol>
          {week.map((d) => {
            const studied = days.includes(d.key)
            return <li key={d.key} className={studied ? 'on' : ''}><span>{d.name}</span><b>{d.day}</b><span className="visually-hidden">{studied ? 'có học' : 'không học'}</span></li>
          })}
        </ol>
      </section>

      <section className="lessons">
        <h2>Bài luyện tiếp theo</h2>
        <ul className="rows">
          {SKILLS.map((skill) => {
            const all = lessons.filter((l) => l.skill === skill)
            const lesson = all.find((l) => !results[l.id])
            const done = all.filter((l) => results[l.id]).length
            return (
              <li key={skill}>
                <Link to={lesson ? `/lesson/${lesson.id}` : `/practice/${skill}`}>
                  <span className="kicker">{SKILL_NAMES[skill]}</span>
                  <span className="title" lang={lesson ? 'en' : undefined}>{lesson?.title ?? 'Bạn đã làm hết, xem lại bài cũ'}</span>
                  <span className="meta">{lesson && <><LevelTag level={lesson.level} /><span>{TOPIC_NAMES[lesson.topic]}</span></>}<span>Đã làm {done}/{all.length}</span></span>
                </Link>
              </li>
            )
          })}
        </ul>
      </section>

      <section>
        <h2>Vốn từ của bạn</h2>
        <ul className="progress">
          {LEVELS.map((level) => {
            const all = words.filter((w) => w.level === level)
            const learning = all.filter((w) => cards[w.word]).length
            const mastered = all.filter((w) => (cards[w.word]?.box ?? 0) >= MASTERED_BOX).length
            return (
              <li key={level}>
                <LevelTag level={level} />
                <span className="bar" aria-hidden="true"><i style={{ width: `${(learning / all.length) * 100}%` }} /><b style={{ width: `${(mastered / all.length) * 100}%` }} /></span>
                <span>{learning}/{all.length} đã học, {mastered} thuộc lâu</span>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
