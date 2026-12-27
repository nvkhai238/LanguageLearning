import '@fontsource/be-vietnam-pro/400.css'
import '@fontsource/be-vietnam-pro/500.css'
import '@fontsource/be-vietnam-pro/600.css'
import '@fontsource/be-vietnam-pro/700.css'
import '@fontsource/be-vietnam-pro/800.css'
import '@fontsource-variable/literata/index.css'
import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Route, Routes } from 'react-router'
import { Layout } from './components/Layout.tsx'
import { ExamRoom } from './pages/ExamRoom.tsx'
import { Exams } from './pages/Exams.tsx'
import { Home } from './pages/Home.tsx'
import { LessonPage } from './pages/LessonPage.tsx'
import { Lessons } from './pages/Lessons.tsx'
import { Mistakes } from './pages/Mistakes.tsx'
import { NotFound } from './pages/NotFound.tsx'
import { Practice } from './pages/Practice.tsx'
import { Progress } from './pages/Progress.tsx'
import { Study } from './pages/Study.tsx'
import { Tutor } from './pages/Tutor.tsx'
import { Vocab } from './pages/Vocab.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Search and filters live in the URL; as transitions, fast typing would read a stale URL and drop letters. */}
    <HashRouter useTransitions={false}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="vocab" element={<Vocab />} />
          <Route path="study" element={<Study />} />
          <Route path="lesson/:id" element={<LessonPage />} />
          <Route path="practice" element={<Practice />} />
          <Route path="practice/:skill" element={<Lessons />} />
          <Route path="exams" element={<Exams />} />
          <Route path="mistakes" element={<Mistakes />} />
          <Route path="progress" element={<Progress />} />
          <Route path="tutor" element={<Tutor />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="exam/:id" element={<ExamRoom />} />
      </Routes>
    </HashRouter>
  </StrictMode>,
)
