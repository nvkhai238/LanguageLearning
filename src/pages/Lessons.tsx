import { use } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { LevelTag, SKILL_NAMES, Select, TOPIC_NAMES } from '../components/ui.tsx'
import { loadLessons } from '../lib/data.ts'
import { estimateBand } from '../lib/grade.ts'
import { useProgress } from '../lib/store.ts'
import { LEVELS, SKILLS, type Skill } from '../types.ts'
import { NotFound } from './NotFound.tsx'

const INTRO: Record<Skill, string> = {
  reading: 'Đọc bài, trả lời, rồi xem câu nào trong bài chứa đáp án.',
  listening: 'Nghe bản tin VOA, trả lời, rồi đối chiếu với lời thoại.',
  writing: 'Lập dàn ý, viết đủ số từ, rồi so với bài mẫu cùng trình độ.',
  speaking: 'Chuẩn bị 1 phút, nói 2 phút, ghi âm và nghe lại chính mình.',
}

export function Lessons() {
  const { skill } = useParams()
  const lessons = use(loadLessons())
  const { results } = useProgress()
  const [params, setParams] = useSearchParams()
  if (!SKILLS.includes(skill as Skill)) return <NotFound />

  const all = lessons.filter((l) => l.skill === skill)
  const level = params.get('level') ?? ''
  const topic = params.get('topic') ?? ''
  const found = all.filter((l) => (!level || l.level === level) && (!topic || l.topic === topic))
  const set = (k: string, v: string) => setParams((p) => { v ? p.set(k, v) : p.delete(k); return p }, { replace: true })
  const topics = [...new Set(all.map((l) => l.topic))].sort((a, b) => TOPIC_NAMES[a]!.localeCompare(TOPIC_NAMES[b]!, 'vi'))

  return (
    <div className="page">
      <header className="pagehead"><div><h1>{SKILL_NAMES[skill as Skill]}</h1><p>{INTRO[skill as Skill]}</p></div></header>
      <div className="filters">
        <Select label="Cấp độ" value={level} onChange={(v) => set('level', v)} options={[['', 'Tất cả'], ...LEVELS.map((l) => [l, l] as const)]} />
        <Select label="Chủ đề" value={topic} onChange={(v) => set('topic', v)} options={[['', 'Tất cả'], ...topics.map((t) => [t, TOPIC_NAMES[t]!] as const)]} />
        <p className="count" role="status">{found.length} bài, đã làm {found.filter((l) => results[l.id]).length}</p>
      </div>
      {found.length === 0 && <p className="empty">Không có bài nào khớp. Thử bỏ bớt bộ lọc.</p>}
      <ul className="rows">
        {found.map((l) => {
          const r = results[l.id]
          return (
            <li key={l.id}>
              <Link to={`/lesson/${l.id}`}>
                <span className="title" lang="en">{l.title}</span>
                <span className="meta"><LevelTag level={l.level} /><span>{TOPIC_NAMES[l.topic]}</span><span>{l.minutes} phút</span>{l.questionCount > 0 && <span>{l.questionCount} câu</span>}</span>
                <span className={r ? 'result done' : 'result'}>{!r ? 'Chưa làm' : r.total ? `${r.score}/${r.total}, band ~${estimateBand(r.score, r.total).toFixed(1)}` : 'Đã làm'}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
