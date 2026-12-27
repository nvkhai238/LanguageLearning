import './Home.css'
import { use, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon.tsx'
import { Bar, Cover, LevelTag, SKILL_NAMES, SkillMark } from '../components/ui.tsx'
import { loadExams, loadLessons, loadWords } from '../lib/data.ts'
import { useWords } from '../lib/notes.ts'
import { DEFAULT_QUESTIONS, DEFAULT_WORDS, buildPlan, daysUntil, skillBands, type Step } from '../lib/plan.ts'
import { dayKey, streak } from '../lib/srs.ts'
import { saveGoal, useProgress } from '../lib/store.ts'
import { SKILLS, type Goal, type LessonMeta, type Word } from '../types.ts'

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
const BANDS = [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9]
const AMOUNTS = [
  { words: 10, questions: 8, name: 'Nhẹ', minutes: 20 },
  { words: DEFAULT_WORDS, questions: DEFAULT_QUESTIONS, name: 'Vừa', minutes: 25 },
  { words: 40, questions: 16, name: 'Nhiều', minutes: 45 },
]

// Lives until the page is reloaded; after the first study day the setup is only shown on request.
let skipped = false

export function Home() {
  const { days, goal } = useProgress()
  const [params, setParams] = useSearchParams()
  const [first, setFirst] = useState(!goal && days.length === 0 && !skipped)
  if (first || params.has('goal')) {
    return <Setup goal={goal} first={first} onClose={() => { skipped = true; setFirst(false); setParams({}, { replace: true }); window.scrollTo(0, 0) }} />
  }
  return <Today />
}

function Today() {
  const words = useWords()
  const lessons = use(loadLessons())
  const exams = use(loadExams())
  const progress = useProgress()
  const { days, goal, wrong, mistakes, results } = progress
  const steps = buildPlan(progress, words, lessons, exams)
  const next = steps.find((s) => !s.done)
  const done = steps.filter((s) => s.done).length
  const run = streak(days)
  const left = goal?.date ? daysUntil(goal.date) : null
  const bands = skillBands(progress, lessons)
  const noted = wrong.length + mistakes.length
  const today = new Date()
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + i)
    return { key: dayKey(date), name: WEEKDAYS[date.getDay()]! }
  })

  return (
    <div className="page ho-home">
      <header className="pagehead">
        <div>
          <h1>Hôm nay</h1>
          <p>{today.toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
      </header>

      <div className="ho-main">
        <section className="hero" aria-label="Việc tiếp theo">
          <div>
            <p className="kicker">{next ? `Việc ${done + 1} trên ${steps.length} của hôm nay` : 'Đủ kế hoạch'}</p>
            {next ? (
              <>
                <h2><StepTitle step={next} /></h2>
                <p>{next.note}</p>
                <Link className="btn primary" to={next.to}>{done || days.includes(dayKey()) ? 'Học tiếp' : 'Bắt đầu'} <Icon name="arrow" size={20} /></Link>
              </>
            ) : (
              <>
                <h2>Xong kế hoạch hôm nay</h2>
                <p>Còn sức thì học thêm, không thì nghỉ và quay lại ngày mai.</p>
                <Link className="btn primary" to="/practice">Luyện thêm</Link>
              </>
            )}
          </div>
          <Cover {...pictureOf(next, lessons)} />
        </section>

        {steps.length > 1 && (
          <section className="card ho-plan" aria-labelledby="plan">
            <h2 id="plan">Kế hoạch hôm nay</h2>
            <ol>
              {steps.map((s) => (
                <li key={s.kind} className={s.done ? 'ho-done' : s === next ? 'ho-now' : undefined}>
                  <Link to={s.to} aria-current={s === next ? 'step' : undefined}>
                    <span className="ho-node" aria-hidden="true">{s.done && <Icon name="check" size={18} />}</span>
                    <span className="ho-title"><StepTitle step={s} />{s.done && <span className="visually-hidden"> (đã xong)</span>}</span>
                    <span className="ho-note">{s === next ? 'Đang ở bước này' : s.note}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        )}

        <section aria-labelledby="skills">
          <h2 id="skills">Luyện theo kỹ năng</h2>
          <ul className="ho-skills">
            {SKILLS.map((skill) => {
              const all = lessons.filter((l) => l.skill === skill)
              const finished = all.filter((l) => results[l.id]).length
              return (
                <li key={skill}>
                  <Link className="card" to={`/practice/${skill}`} data-skill={skill}>
                    <SkillMark skill={skill} />
                    <strong lang="en">{SKILL_NAMES[skill]}</strong>
                    <span className="ho-note">Đã làm {finished}/{all.length} bài</span>
                    <Bar value={finished / (all.length || 1)} />
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      </div>

      <aside className="ho-side" aria-label="Nhịp học">
        <section className="card ho-streak">
          <h2><span className="ho-flame" data-on={run > 0}><Icon name="flame" size={26} /></span>{run > 0 ? `${run} ngày học liên tiếp` : 'Bảy ngày gần nhất'}</h2>
          <ol className="ho-week">
            {week.map((d) => {
              const studied = days.includes(d.key)
              return <li key={d.key} className={studied ? 'on' : undefined}><span>{d.name}</span><i aria-hidden="true">{studied && <Icon name="check" size={16} />}</i><span className="visually-hidden">{studied ? 'có học' : 'không học'}</span></li>
            })}
          </ol>
        </section>

        <section className="card ho-goal">
          <h2>{goal ? <>Mục tiêu band {goal.band.toFixed(1)}</> : 'Bạn cần band mấy?'}</h2>
          <p>
            {!goal ? 'Đặt mục tiêu và ngày thi, kế hoạch mỗi ngày sẽ xếp theo đó.'
              : left === null ? 'Chưa có ngày thi.'
                : left > 0 ? <>Còn <strong>{left} ngày</strong> đến kỳ thi.</>
                  : left === 0 ? <strong>Hôm nay là ngày thi.</strong> : 'Ngày thi đã qua.'}
          </p>
          {goal && (
            <ul>
              {SKILLS.map((skill) => <li key={skill} data-skill={skill}><span lang="en">{SKILL_NAMES[skill]}</span><Bar value={(bands[skill]?.band ?? 0) / 9} /><b>{bands[skill]?.band.toFixed(1) ?? <span aria-label="chưa có">–</span>}</b></li>)}
            </ul>
          )}
          <Link className={goal ? undefined : 'btn'} to="/?goal=1">{!goal ? 'Đặt mục tiêu' : left !== null && left < 0 ? 'Đặt ngày thi mới' : 'Sửa mục tiêu'}</Link>
        </section>

        {noted > 0 && (
          <Link className="card ho-mistakes-link" to="/mistakes"><Icon name="redo" /><span><strong>Làm lại câu sai</strong><span className="ho-note">{noted} mục trong sổ lỗi</span></span><Icon name="arrow" size={20} /></Link>
        )}
        <WordOfDay words={words} />
      </aside>
    </div>
  )
}

const StepTitle = ({ step }: { step: Step }) => <>{step.title}{step.en && <>: <span lang="en">{step.en}</span></>}</>

/** The lesson's own cover when the step is a lesson, otherwise one that changes every day. */
function pictureOf(step: Step | undefined, lessons: LessonMeta[]) {
  const lesson = lessons.find((l) => step?.to.split(/[/?]/)[2] === l.id)
  return lesson ? { topic: lesson.topic, id: lesson.id } : { topic: step ? 'Education' : 'Emotions', id: dayKey() }
}

function WordOfDay({ words }: { words: Word[] }) {
  const pictured = words.filter((w) => w.image)
  // Days since 1970 walk through the list in steps, so neighbours in the alphabet do not follow each other.
  const word = pictured[(Math.floor(Date.now() / 86_400_000) * 37) % (pictured.length || 1)]
  if (!word) return null
  return (
    <Link className="card ho-word" to={`/vocab?word=${encodeURIComponent(word.word)}`}>
      <img src={`${import.meta.env.BASE_URL}media/words/${encodeURIComponent(word.image!)}`} alt="" width="256" height="256" loading="lazy" />
      <span>
        <span className="kicker">Từ của ngày</span>
        <strong lang="en">{word.word}</strong>
        <span className="ho-note">{word.vi}</span>
        <LevelTag level={word.level} />
      </span>
    </Link>
  )
}

function Welcome() {
  const count = (list: unknown[]) => list.length.toLocaleString('vi-VN')
  return (
    <div className="ho-intro">
      <p className="ho-pitch">Học tiếng Anh mỗi ngày một ít, tới đúng band bạn cần</p>
      <ul>
        <li><Icon name="vocab" />{count(use(loadWords()))} từ B1 đến C2, có hình, phát âm và lịch ôn</li>
        <li><Icon name="practice" />{count(use(loadLessons()))} bài luyện cho cả bốn kỹ năng IELTS</li>
        <li><Icon name="exams" />{count(use(loadExams()))} đề thi thử làm trên máy, chấm band ngay</li>
      </ul>
      <div className="ho-collage" aria-hidden="true">{['Education', 'Travel', 'Science', 'Culture', 'Environment', 'Communication'].map((t) => <Cover key={t} topic={t} />)}</div>
    </div>
  )
}

function Setup({ goal, first, onClose }: { goal: Goal | null; first: boolean; onClose: () => void }) {
  const amount = AMOUNTS.find((a) => a.words === goal?.words) ?? AMOUNTS[1]!

  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const { words, questions } = AMOUNTS[Number(form.get('amount'))]!
    saveGoal({ band: Number(form.get('band')), date: String(form.get('date')), words, questions })
    onClose()
  }

  return (
    <div className={first ? 'page ho-setup ho-welcome' : 'page ho-setup'}>
      {first && <Welcome />}
      <div className="card">
      <header className="pagehead">
        <div>
          <h1>{first ? 'Bạn học để đạt band mấy?' : 'Mục tiêu của bạn'}</h1>
          <p>Wordhaven dựa vào đây để xếp việc cho từng ngày. Bạn sửa lại được bất cứ lúc nào.</p>
        </div>
      </header>
      <form onSubmit={save}>
        <fieldset>
          <legend>Band mục tiêu</legend>
          <div className="ho-bands">
            {BANDS.map((b) => <label key={b} className="ho-choice"><input type="radio" name="band" value={b} defaultChecked={b === (goal?.band ?? 6.5)} />{b.toFixed(1)}</label>)}
          </div>
        </fieldset>
        <div className="ho-date">
          <label htmlFor="exam-date">Ngày thi (nếu đã có)</label>
          <input id="exam-date" type="date" name="date" min={dayKey()} defaultValue={goal?.date && goal.date >= dayKey() ? goal.date : ''} />
        </div>
        <fieldset>
          <legend>Mỗi ngày học bao nhiêu?</legend>
          <div className="ho-amounts">
            {AMOUNTS.map((a, i) => <label key={a.name} className="ho-choice"><input type="radio" name="amount" value={i} defaultChecked={a === amount} />{a.name}: {a.words} từ, {a.questions} câu hỏi<small>{a.minutes} phút</small></label>)}
          </div>
        </fieldset>
        <div className="actions">
          <button className="btn primary">{first ? 'Lập kế hoạch' : 'Lưu mục tiêu'}</button>
          <button type="button" className="btn" onClick={onClose}>{first ? 'Để sau' : 'Hủy'}</button>
        </div>
      </form>
      </div>
    </div>
  )
}
