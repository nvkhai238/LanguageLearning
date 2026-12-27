import './Practice.css'
import { use } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon.tsx'
import { Cover, LevelTag, SKILL_NAMES, Select, TOPIC_NAMES } from '../components/ui.tsx'
import { loadLessons } from '../lib/data.ts'
import { estimateBand } from '../lib/grade.ts'
import { groupLessons, nextLesson } from '../lib/practice.ts'
import { useProgress } from '../lib/store.ts'
import { LEVELS, SKILLS, type LessonMeta, type Skill } from '../types.ts'
import { NotFound } from './NotFound.tsx'

const INTRO: Record<Skill, string> = {
  reading: 'Đọc bài, trả lời, rồi xem câu nào trong bài chứa đáp án.',
  listening: 'Nghe bản tin VOA, trả lời, rồi đối chiếu với lời thoại.',
  writing: 'Lập dàn ý, viết đủ số từ, nhận điểm từng tiêu chí rồi so với bài mẫu.',
  speaking: 'Thi thử cả ba phần như thi thật, ghi âm và nghe lại chính mình.',
}

const LEVEL_NOTES: Record<string, string> = { B1: 'khoảng band 4.0 đến 5.0', B2: 'khoảng band 5.5 đến 6.5', C1: 'khoảng band 7.0 đến 8.0', C2: 'khoảng band 8.5 đến 9.0' }

const GENRES: Record<string, string> = {
  opinion: 'Nêu ý kiến', discussion: 'Thảo luận hai quan điểm', two_part: 'Câu hỏi hai phần', problem_solution: 'Vấn đề và giải pháp', advantages_disadvantages: 'Lợi và hại',
  line: 'Biểu đồ đường', bar: 'Biểu đồ cột', grouped_bar: 'Biểu đồ cột nhóm', stacked_bar: 'Biểu đồ cột chồng', pie: 'Biểu đồ tròn', table: 'Bảng số liệu', process: 'Quy trình', map: 'Bản đồ', mixed: 'Hai biểu đồ kết hợp',
  formal: 'Thư trang trọng', semi_formal: 'Thư bán trang trọng', informal: 'Thư thân mật',
}
const genreName = (g = '') => (g ? GENRES[g] ?? g : 'Dạng khác')

export function Lessons() {
  const { skill: name } = useParams()
  const lessons = use(loadLessons())
  const { results, feedback, goal } = useProgress()
  const [params, setParams] = useSearchParams()
  if (!SKILLS.includes(name as Skill)) return <NotFound />
  const skill = name as Skill

  const get = (k: string) => params.get(k) ?? ''
  // Changing a filter also folds the groups again.
  const set = (k: string, v: string, clear = '') => setParams((p) => { v ? p.set(k, v) : p.delete(k); p.delete(clear); if (k !== 'open') p.delete('open'); return p }, { replace: true })
  const [level, topic, task, genre, trending, state] = ['level', 'topic', 'task', 'genre', 'trending', 'state'].map(get)
  const filtered = [level, topic, task, genre, trending, state].some(Boolean)

  const all = lessons.filter((l) => l.skill === skill)
  const found = all.filter((l) => (!level || l.level === level) && (!topic || l.topic === topic) && (!task || l.task === task) && (!genre || l.genre === genre)
    && (!trending || l.trending) && (!state || Boolean(results[l.id]) === (state === 'done')))
  const next = found.some((l) => !results[l.id]) ? nextLesson(found, results, goal?.band) : undefined
  const groups = groupLessons(skill, found, results)

  const topicName = (t: string) => TOPIC_NAMES[t] ?? t
  const values = (pick: (l: LessonMeta) => string | undefined) => [...new Set(all.map(pick))].filter((v) => v !== undefined)
  const topics = values((l) => l.topic).sort((a, b) => topicName(a).localeCompare(topicName(b), 'vi'))
  const tasks = values((l) => l.task).sort()
  const genres = [...new Set(all.filter((l) => !task || l.task === task).flatMap((l) => l.genre ?? []))].sort((a, b) => genreName(a).localeCompare(genreName(b), 'vi'))

  const groupTitle = (key: string) => {
    if (key === 'done') return 'Đã làm'
    if (skill === 'writing') { const [t, g] = key.split('/'); return t && !g ? t : `${t ? `${t}: ` : ''}${genreName(g)}` }
    if (skill === 'speaking') return key === 'trending' ? 'Đề đang ra' : topicName(key)
    return key
  }

  return (
    <div className="page le-list">
      <header className="pagehead"><div><h1>{SKILL_NAMES[skill]}</h1><p>{INTRO[skill]}</p></div></header>
      <nav className="segments" aria-label="Kỹ năng">
        {SKILLS.map((s) => <Link key={s} to={`/practice/${s}`} aria-current={s === skill ? 'page' : undefined}><Icon name={s} size={20} />{SKILL_NAMES[s]}</Link>)}
      </nav>
      {next && (
        <section className="hero" aria-labelledby="le-next">
          <div>
          <p className="kicker">{filtered ? 'Nên làm tiếp trong các bài đã lọc' : 'Nên làm tiếp'}</p>
          <h2 id="le-next" lang="en">{next.title}</h2>
          <p className="meta"><Facts lesson={next} skill={skill} full /></p>
          <Link className="btn primary" to={`/lesson/${next.id}`} aria-describedby="le-next">Bắt đầu bài này</Link>
          </div>
          <Cover topic={next.topic} id={next.id} />
        </section>
      )}
      <div className="filters">
        <Select label="Cấp độ" value={level!} onChange={(v) => set('level', v)} options={[['', 'Tất cả'], ...LEVELS.map((l) => [l, l] as const)]} />
        <Select label="Chủ đề" value={topic!} onChange={(v) => set('topic', v)} options={[['', 'Tất cả'], ...topics.map((t) => [t, topicName(t)] as const)]} />
        {tasks.length > 0 && <Select label="Phần thi" value={task!} onChange={(v) => set('task', v, 'genre')} options={[['', 'Tất cả'], ...tasks.map((t) => [t, t] as const)]} />}
        {genres.length > 0 && <Select label="Dạng bài" value={genre!} onChange={(v) => set('genre', v)} options={[['', 'Tất cả'], ...genres.map((g) => [g, genreName(g)] as const)]} />}
        {all.some((l) => l.trending) && <Select label="Loại đề" value={trending!} onChange={(v) => set('trending', v)} options={[['', 'Tất cả'], ['1', 'Đề đang ra']]} />}
        <Select label="Tình trạng" value={state!} onChange={(v) => set('state', v)} options={[['', 'Tất cả'], ['todo', 'Chưa làm'], ['done', 'Đã làm']]} />
        <p className="count"><span role="status">{found.length} bài, đã làm {found.filter((l) => results[l.id]).length}</span>{filtered && <button className="link" onClick={() => setParams({}, { replace: true })}>Bỏ lọc</button>}</p>
      </div>
      {found.length === 0 && <p className="empty">Không có bài nào khớp. Thử bỏ bớt bộ lọc.</p>}
      {groups.map(({ key, lessons: list }) => {
        const limit = groups.length === 1 ? 12 : 4
        const shown = params.getAll('open').includes(key) ? list : list.slice(0, limit)
        return (
          <section className="le-group" key={key} aria-label={groupTitle(key)}>
            <h2>{groupTitle(key)}<small>{LEVEL_NOTES[key] ? `${LEVEL_NOTES[key]}, ` : ''}{list.length} bài</small></h2>
            <ul>
              {shown.map((l) => {
                const r = results[l.id]
                const mark = feedback[l.id]
                return (
                  <li key={l.id}>
                    <Link className="card" to={`/lesson/${l.id}`}>
                      <Cover topic={l.topic} id={l.id} />
                      <span className="le-title" lang="en">{l.title}</span>
                      <span className="meta">
                        <Facts lesson={l} skill={skill} full={key === 'done'} />
                        {r && <span className="chip done">{r.total ? `${r.score}/${r.total}, band ~${estimateBand(r.score, r.total).toFixed(1)}` : mark ? `Đã làm, band ${mark.band.toFixed(1)}` : 'Đã làm'}</span>}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
            {shown.length < list.length && <button className="link" onClick={() => setParams((p) => { p.append('open', key); return p }, { replace: true })}>Xem thêm {list.length - shown.length} bài</button>}
          </section>
        )
      })}
    </div>
  )
}

/** Leaves out what the group heading already says. */
function Facts({ lesson: l, skill, full }: { lesson: LessonMeta; skill: Skill; full: boolean }) {
  return (
    <>
      {skill === 'writing' && full && (l.task || l.genre) && <span>{[l.task, l.genre && genreName(l.genre).toLowerCase()].filter(Boolean).join(', ')}</span>}
      {l.trending && full && <span className="chip now">Đề đang ra</span>}
      {(full || skill === 'writing' || skill === 'speaking') && <LevelTag level={l.level} />}
      {(full || skill !== 'speaking' || l.trending) && <span>{TOPIC_NAMES[l.topic] ?? l.topic}</span>}
      {skill !== 'speaking' && <span>{l.minutes} phút</span>}
    </>
  )
}
