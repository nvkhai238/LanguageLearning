import './Practice.css'
import { use } from 'react'
import { Link } from 'react-router'
import { Bar, Cover, LevelTag, SKILL_NAMES, SkillMark, TOPIC_NAMES } from '../components/ui.tsx'
import { loadLessons } from '../lib/data.ts'
import { TYPE_NAMES } from '../lib/names.ts'
import { lessonForType, nextLesson, weakTypes } from '../lib/practice.ts'
import { isStarted } from '../lib/saved.ts'
import { useProgress } from '../lib/store.ts'
import { SKILLS, type LessonMeta, type Skill } from '../types.ts'

const WHAT: Record<Skill, string> = {
  reading: 'Đọc bài, trả lời, xem câu nào trong bài chứa đáp án',
  listening: 'Nghe bản tin, trả lời, đối chiếu với lời thoại',
  writing: 'Viết đủ số từ, được chấm theo bốn tiêu chí, so với bài mẫu',
  speaking: 'Thi thử cả ba phần, ghi âm và nghe lại chính mình',
}

export function Practice() {
  const lessons = use(loadLessons())
  const { results, drafts, types, goal, wrong } = useProgress()
  const skills = SKILLS.map((skill) => {
    const all = lessons.filter((l) => l.skill === skill)
    return { skill, total: all.length, done: all.filter((l) => results[l.id]).length, next: nextLesson(all, results, goal?.band) }
  })
  const open = lessons.find((l) => !results[l.id] && (drafts[l.id]?.trim() || isStarted(l.id)))
  // Without an open lesson, the skill practised least so far comes next.
  const least = skills.filter((s) => s.next && s.done < s.total).sort((a, b) => a.done - b.done)[0]
  const next: LessonMeta | undefined = open ?? least?.next
  const weak = weakTypes(types).slice(0, 3)

  return (
    <div className="page le-hub">
      <header className="pagehead"><div><h1>Luyện tập</h1><p>Chọn một kỹ năng, hoặc làm luôn bài được gợi ý.</p></div></header>

      {next && (
        <section className="hero" aria-labelledby="le-next">
          <div>
            <p className="kicker">{open ? 'Đang làm dở' : 'Nên làm tiếp'}, {SKILL_NAMES[next.skill]}</p>
            <h2 id="le-next" lang="en">{next.title}</h2>
            <p className="meta"><LevelTag level={next.level} /><span>{TOPIC_NAMES[next.topic] ?? next.topic}</span><span>{next.minutes} phút</span></p>
            <Link className="btn primary" to={`/lesson/${next.id}`} aria-describedby="le-next">{open ? 'Làm tiếp' : 'Bắt đầu'}</Link>
          </div>
          <Cover topic={next.topic} id={next.id} />
        </section>
      )}

      <section aria-labelledby="le-skills">
        <h2 id="le-skills">Bốn kỹ năng</h2>
        <ul className="le-skills">
          {skills.map((s) => (
            <li key={s.skill}>
              <Link className="card" to={`/practice/${s.skill}`} data-skill={s.skill}>
                <SkillMark skill={s.skill} />
                <strong>{SKILL_NAMES[s.skill]}</strong>
                <span className="le-num">Đã làm {s.done}/{s.total}</span>
                <Bar value={s.done / Math.max(1, s.total)} />
                <span className="le-what">{WHAT[s.skill]}</span>
                {s.next && s.done < s.total && <span className="le-upnext">Bài tiếp theo: <span lang="en">{s.next.title}</span> ({s.next.level})</span>}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="card" aria-labelledby="le-weak">
        <h2 id="le-weak">Dạng câu cần luyện thêm</h2>
        {weak.length === 0 ? (
          <p className="hint">{Object.keys(types).length ? 'Chưa thấy dạng nào yếu rõ rệt. Làm thêm vài bài Reading hoặc Listening để có số liệu chắc hơn.' : 'Làm xong một bài Reading hoặc Listening, dạng câu bạn hay sai sẽ hiện ở đây.'}</p>
        ) : (
          <ul className="le-weak">
            {weak.map((t) => {
              const lesson = lessonForType(lessons, results, t.type, t.total)
              return (
                <li key={t.type}>
                  <span>{TYPE_NAMES[t.type]}</span>
                  <span className="hint">Đúng {t.right}/{t.total} câu ({Math.round((t.right / t.total) * 100)}%)</span>
                  <Bar value={t.right / t.total} />
                  {lesson && <Link to={`/lesson/${lesson.id}?type=${t.type}`}>Luyện riêng dạng này</Link>}
                </li>
              )
            })}
          </ul>
        )}
        {wrong.length > 0 && <Link className="le-more" to="/mistakes">Xem lại {wrong.length} câu đã sai</Link>}
      </section>
    </div>
  )
}
