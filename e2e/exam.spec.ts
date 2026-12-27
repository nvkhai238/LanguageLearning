import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import type { Exam, ExamQuestion, LessonMeta } from '../src/types.ts'

const data = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../public/data/${path}`, import.meta.url), 'utf8'))
const reading = data<Exam>('exams/reading-academic-1.json')
const listening = data<Exam>('exams/listening-1.json')
const questions = (exam: Exam) => exam.sections.flatMap((s) => s.groups.flatMap((g) => g.questions))
const key = (exam: Exam) => Object.fromEntries(questions(exam).map((q) => [q.n, q.answers[0]!]))

const seed = (page: Page, state: object) =>
  page.addInitScript((s) => { if (!localStorage.getItem('vo-anh:v1')) localStorage.setItem('vo-anh:v1', s) }, JSON.stringify(state))
const attempt = (answers: Record<number, string>, practice = false) => ({ answers, flags: [], marks: [], secondsLeft: 3000, section: 0, practice })

let errors: string[]
test.beforeEach(({ page }) => {
  errors = []
  page.on('pageerror', (e) => errors.push(e.message))
})
test.afterEach(() => expect(errors).toEqual([]))

test('mock exam: answers and flags survive a reload, then are marked and explained', async ({ page }) => {
  const first = questions(reading)[0] as ExamQuestion
  const { [first.n]: _, ...others } = key(reading)
  await seed(page, { attempts: { [reading.id]: attempt(others) } })
  await page.goto(`#/exam/${reading.id}`)

  const wrong = ['TRUE', 'FALSE'].find((v) => v !== first.answers[0])!
  await page.locator(`[data-q="${first.n}"]`).getByRole('radio', { name: wrong, exact: true }).check()
  await page.getByRole('button', { name: `Đánh dấu câu ${first.n}` }).click()
  await page.reload()
  await expect(page.locator(`[data-q="${first.n}"]`).getByRole('radio', { name: wrong, exact: true })).toBeChecked()
  await expect(page.getByRole('button', { name: `Câu ${first.n}, đã trả lời, đã đánh dấu xem lại` })).toBeVisible()

  await page.getByRole('button', { name: 'Nộp bài' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nộp bài?' })
  await expect(dialog).toContainText('1 câu bạn đánh dấu')
  await dialog.getByRole('button', { name: 'Nộp bài' }).click()
  await expect(page.getByText('39/40', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Xem lại câu sai' }).click()
  await expect(page.getByText(first.explanation).first()).toBeVisible()

  await page.goto('#/mistakes')
  await expect(page.getByText(first.prompt)).toBeVisible()
  await expect(page.getByText(first.explanation), 'the answer stays hidden until it is tried').toHaveCount(0)
  await page.getByRole('radio', { name: first.answers[0]!, exact: true }).check()
  await page.getByRole('button', { name: 'Kiểm tra' }).click()
  await page.getByRole('button', { name: 'Đã hiểu, xóa khỏi sổ' }).click()
  await expect(page.getByRole('heading', { name: 'Sổ lỗi đang trống' })).toBeVisible()
  await page.goto('#/exams')
  await expect(page.getByText(/Band cao nhất/).first()).toBeVisible()
})

test('listening exam: the key scores 40/40 and the transcript only shows in the review', async ({ page }) => {
  await seed(page, { attempts: { [listening.id]: attempt(key(listening), true) } })
  const audio = page.waitForResponse((r) => r.url().endsWith('.mp3'))
  await page.goto(`#/exam/${listening.id}`)
  expect([200, 206], 'the recording is served').toContain((await audio).status())
  const line = listening.sections[0]!.paragraphs[5]!.text
  await expect(page.getByText(line)).toHaveCount(0)
  await page.getByRole('button', { name: 'Nộp bài' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Nộp bài' }).click()
  await expect(page.getByText('40/40', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Xem lại từng câu' }).click()
  await expect(page.getByText(line)).toBeVisible()
})

test('mixed study session: new words are shown, tested and counted', async ({ page }) => {
  await page.goto('#/study')
  await expect(page.getByText('Từ mới', { exact: true })).toBeVisible()
  // Giving up on every exercise must still end the session, because a missed word returns only a limited number of times.
  for (let i = 0; i < 25; i++) {
    const next = page.getByRole('button', { name: /^(Tiếp tục|Chưa nhớ)/ }).first()
    await next.click()
  }
  await page.goto('#/progress')
  await expect(page.getByText(/^[1-9]\d*\/\d+ đã học/).first()).toBeVisible()
})

test('writing: the marked essay shows bands and corrections and survives a reload', async ({ page }) => {
  const lesson = data<LessonMeta[]>('lessons.json').find((l) => l.skill === 'writing')!
  const mark = (band: number) => ({ band, comment: 'Nhận xét mẫu.' })
  await page.route('**/api/writing', (r) => r.fulfill({ json: {
    band: 5.5, criteria: { task: mark(6), coherence: mark(5.5), vocabulary: mark(5.5), grammar: mark(5) },
    edits: [{ type: 'agreement', wrong: 'He go', right: 'He goes', why: 'Chủ ngữ số ít cần động từ thêm "es".' }],
    strengths: ['Có quan điểm rõ.'], nextSteps: ['Viết dài hơn.'],
  } }))
  await page.goto(`#/lesson/${lesson.id}`)
  await page.getByLabel('Bài viết của bạn').fill(`He go to school every day. ${'This is a sentence about practical skills. '.repeat(40)}`)
  await page.getByRole('button', { name: 'Chấm bài bằng AI' }).click()
  await expect(page.getByText('He goes').first()).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: /^Nhận xét/ }).click()
  await expect(page.getByText('He goes').first()).toBeVisible()
})
