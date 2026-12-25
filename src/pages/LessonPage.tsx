import { use } from 'react'
import { Link, useParams } from 'react-router'
import { LevelTag, SKILL_NAMES, TOPIC_NAMES } from '../components/ui.tsx'
import { loadLesson, loadLessons } from '../lib/data.ts'
import { NotFound } from './NotFound.tsx'
import { SpeakingView } from './SpeakingView.tsx'
import { TextLessonView } from './TextLessonView.tsx'
import { WritingView } from './WritingView.tsx'

export function LessonPage() {
  const { id = '' } = useParams()
  const lessons = use(loadLessons())
  if (!lessons.some((l) => l.id === id)) return <NotFound />
  return <Loaded key={id} id={id} />
}

function Loaded({ id }: { id: string }) {
  const lesson = use(loadLesson(id))
  return (
    <div className="page lesson">
      <header className="lessonhead">
        <Link to={`/practice/${lesson.skill}`}>{SKILL_NAMES[lesson.skill]}</Link>
        <h1 lang="en">{lesson.title}</h1>
        <p className="meta"><LevelTag level={lesson.level} /><span>{TOPIC_NAMES[lesson.topic]}</span><span>{lesson.minutes} phút</span></p>
      </header>
      {lesson.skill === 'writing' ? <WritingView lesson={lesson} /> : lesson.skill === 'speaking' ? <SpeakingView lesson={lesson} /> : <TextLessonView lesson={lesson} />}
    </div>
  )
}
