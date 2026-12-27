import { Suspense, use } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { ErrorBoundary } from '../components/Layout.tsx'
import { Review } from '../components/exam/Review.tsx'
import { Room } from '../components/exam/Room.tsx'
import { Start } from '../components/exam/Start.tsx'
import { loadExam, loadExams } from '../lib/data.ts'
import { parseId, pickPart } from '../lib/exam.ts'
import { useProgress } from '../lib/store.ts'
import './ExamRoom.css'

export function ExamRoom() {
  const { id = '' } = useParams()
  return (
    <main className="ex-frame">
      <ErrorBoundary key={id}>
        <Suspense fallback={<div className="page skeleton" role="status" aria-label="Đang tải đề thi"><i /><i /><i /></div>}>
          <Open id={id} />
        </Suspense>
      </ErrorBoundary>
      {/* Shown by CSS next to the error message only: this page has no site navigation. */}
      <Link className="ex-wayout" to="/exams">Về danh sách đề thi</Link>
    </main>
  )
}

function Open({ id }: { id: string }) {
  const [examId, part] = parseId(id)
  const [params] = useSearchParams()
  const { attempts, exams } = useProgress()
  const known = use(loadExams()).some((e) => e.id === examId)
  const full = known ? use(loadExam(examId)) : null
  const exam = full && pickPart(full, part)
  if (!full || !exam) {
    return (
      <div className="page notice">
        <h1>Không có đề thi này</h1>
        <p>Đường dẫn có thể đã cũ hoặc bị gõ sai.</p>
        <Link className="btn primary" to="/exams">Chọn đề khác</Link>
      </div>
    )
  }
  const at = params.get('result')
  const result = at && exams.find((r) => r.id === id && r.at === at)
  if (result) return <Review key={result.at} exam={exam} result={result} />
  const attempt = attempts[id]
  return attempt ? <Room exam={exam} id={id} attempt={attempt} /> : <Start exam={full} id={id} />
}
