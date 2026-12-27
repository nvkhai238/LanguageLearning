import './Lesson.css'
import { use } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { LevelTag, SKILL_NAMES, SkillMark, TOPIC_NAMES } from '../components/ui.tsx'
import { loadLesson, loadLessons } from '../lib/data.ts'
import { NotFound } from './NotFound.tsx'
import { SpeakingView } from './SpeakingView.tsx'
import { TextLessonView } from './TextLessonView.tsx'
import { WritingView } from './WritingView.tsx'

export function LessonPage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const type = params.get('type') ?? ''
  const lessons = use(loadLessons())
  if (!lessons.some((l) => l.id === id)) return <NotFound />
  return <Loaded key={`${id}/${type}`} id={id} type={type} />
}

function Loaded({ id, type }: { id: string; type: string }) {
  const lesson = use(loadLesson(id))
  return (
    <div className="page lesson">
      <header className="lessonhead">
        <SkillMark skill={lesson.skill} />
        <Link to={`/practice/${lesson.skill}`}>{SKILL_NAMES[lesson.skill]}</Link>
        <h1 lang="en">{lesson.title}</h1>
        <p className="meta"><LevelTag level={lesson.level} /><span>{TOPIC_NAMES[lesson.topic] ?? lesson.topic}</span><span>{lesson.minutes} phút</span>{lesson.skill === 'speaking' && lesson.trending && <span className="chip now">Đề đang ra</span>}</p>
      </header>
      {lesson.skill === 'writing' ? <WritingView lesson={lesson} /> : lesson.skill === 'speaking' ? <SpeakingView lesson={lesson} /> : <TextLessonView lesson={lesson} type={type} />}
    </div>
  )
}
