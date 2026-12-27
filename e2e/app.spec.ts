import { readFileSync } from 'node:fs'
import { expect, test as base, type Page } from '@playwright/test'
import type { LessonMeta, Skill, TextLesson, Word } from '../src/types.ts'

const data = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../public/data/${path}`, import.meta.url), 'utf8'))
const lessons = data<LessonMeta[]>('lessons.json')
const words = data<Word[]>('vocab.json')
const pick = (skill: Skill) => {
  const lesson = lessons.find((l) => l.skill === skill)
  if (!lesson) throw new Error(`No ${skill} lesson in public/data, run npm run data:build`)
  return lesson
}
const pickText = (skill: 'reading' | 'listening') => data<TextLesson>(`lessons/${pick(skill).id}.json`)

/** Every test fails on console errors and never leaves localhost. */
const test = base.extend<{ page: Page; allowErrors: { on: boolean } }>({
  allowErrors: async ({}, use) => { await use({ on: false }) },
  page: async ({ page, allowErrors }, use) => {
    const errors: string[] = []
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route((url) => url.hostname !== 'localhost', (route) => route.fulfill({ status: 200, body: '' }))
    await use(page)
    if (!allowErrors.on) expect(errors).toEqual([])
  },
})

async function answerAll(page: Page, lesson: TextLesson) {
  for (const [i, q] of lesson.questions.entries()) {
    const box = page.locator(`#q${i + 1}`)
    if (q.type === 'gap') await box.getByRole('textbox').fill(q.answer[0]!)
    else if (q.type === 'heading') await box.getByRole('combobox').selectOption(q.answer[0]!)
    else await box.getByRole('radio', { name: q.answer[0]!, exact: true }).check()
  }
}

test('flashcards: a forgotten word comes back and progress survives a reload', async ({ page }) => {
  await page.goto('#/study?mode=flip')
  const heading = page.locator('article h2')
  const first = await heading.textContent()
  await page.keyboard.press('2')
  await expect(heading, 'answering is blocked until the card is flipped').toHaveText(first!)
  await page.keyboard.press('Space')
  await expect(page.getByText(words.find((w) => w.word === first)!.vi, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Chưa nhớ/ }).click()
  await expect(heading).not.toHaveText(first!)

  for (let i = 0; i < 19; i++) {
    await page.keyboard.press('Space')
    await page.keyboard.press('2')
  }
  await expect(heading).toHaveText(first!)
  await page.getByRole('button', { name: /Xem nghĩa/ }).click()
  await page.getByRole('button', { name: /Đã nhớ/ }).click()
  await expect(page.getByRole('heading', { name: 'Xong phiên học' })).toBeVisible()

  await page.goto('#/')
  await page.reload()
  await expect(page.getByText('1 ngày học liên tiếp')).toBeVisible()
  await page.goto('#/progress')
  await expect(page.getByText(/^20\/\d+ đã học/)).toBeVisible()
})

test('vocabulary: search and filters narrow the list and live in the URL', async ({ page }) => {
  await page.goto('#/vocab?all=1')
  const count = page.getByRole('status')
  await expect(count).toHaveText(`${words.length} từ`)
  const target = words[10]!
  await page.getByLabel('Tìm từ').pressSequentially(target.word)
  await expect(page.getByLabel('Tìm từ'), 'fast typing loses no letters').toHaveValue(target.word)
  await page.locator(`#w-${target.word}`).click()
  await expect(page.getByText(target.def).first(), 'opening a word shows its meaning').toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByLabel('Tìm từ').fill('')
  await page.getByLabel('Cấp độ').selectOption(target.level)
  await page.getByLabel('Chủ đề').selectOption(target.topic)
  const expected = words.filter((w) => w.level === target.level && w.topic === target.topic).length
  await expect(count).toHaveText(`${expected} từ`)
  await page.reload()
  await expect(count).toHaveText(`${expected} từ`)
  await page.getByLabel('Tìm từ').fill('zzzz')
  await expect(page.getByText('Không có từ nào khớp')).toBeVisible()
})

test('reading: the answer key gives full marks, evidence is highlighted, the result is listed', async ({ page }) => {
  const lesson = pickText('reading')
  const total = lesson.questions.length
  await page.goto(`#/lesson/${lesson.id}`)
  await answerAll(page, lesson)
  await page.getByRole('button', { name: 'Nộp bài' }).click()
  await expect(page.locator('.scorecard')).toContainText(`${total}/${total}`)
  const at = lesson.questions.findIndex((q) => q.evidence)
  await page.locator(`#q${at + 1}`).getByRole('button', { name: 'Xem trong bài' }).click()
  await expect(page.locator('mark')).toHaveText(lesson.questions[at]!.evidence)
  await expect(page.locator('mark')).toBeInViewport()
  await page.goto('#/practice/reading')
  await expect(page.getByRole('link', { name: lesson.title })).toContainText(`${total}/${total}`)
})

test('reading: unanswered questions need confirmation, and wrong answers show the solution', async ({ page }) => {
  const lesson = pickText('reading')
  await page.goto(`#/lesson/${lesson.id}`)
  page.once('dialog', (d) => d.dismiss())
  await page.getByRole('button', { name: 'Nộp bài' }).click()
  await expect(page.locator('.scorecard')).toHaveCount(0)
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Nộp bài' }).click()
  await expect(page.locator('.scorecard')).toContainText(`0/${lesson.questions.length}`)
  await expect(page.locator('#q1')).toContainText(lesson.questions[0]!.answer[0]!)
  await page.getByRole('button', { name: 'Làm lại' }).click()
  await expect(page.locator('.scorecard')).toHaveCount(0)
})

test('listening: the transcript stays hidden until the answers are in', async ({ page }) => {
  const lesson = pickText('listening')
  await page.goto(`#/lesson/${lesson.id}`)
  await expect(page.locator('audio')).toHaveAttribute('src', lesson.audio!)
  await expect(page.getByRole('article', { name: 'Lời thoại' })).toHaveCount(0)
  await answerAll(page, lesson)
  await page.getByRole('button', { name: 'Nộp bài' }).click()
  await expect(page.getByRole('article', { name: 'Lời thoại' })).toBeVisible()
  await expect(page.locator('.scorecard')).toContainText(`${lesson.questions.length}/${lesson.questions.length}`)
})

test('writing: the draft survives a reload and the sample appears after finishing', async ({ page }) => {
  await page.goto(`#/lesson/${pick('writing').id}`)
  await page.getByLabel('Bài viết của bạn').fill('This is my draft.')
  await expect(page.getByText(/^4\/\d+ từ$/)).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Bài viết của bạn')).toHaveValue('This is my draft.')
  await page.getByRole('button', { name: 'Xong, xem bài mẫu' }).click()
  await expect(page.getByRole('heading', { name: /^Bài mẫu/ })).toBeVisible()
})

test('speaking: preparation, recording and playback', async ({ page }) => {
  const lesson = pick('speaking')
  await page.clock.install()
  await page.goto(`#/lesson/${lesson.id}`)
  await page.getByRole('button', { name: /chuẩn bị/ }).click()
  await page.clock.runFor(59_000)
  await expect(page.locator('.timer')).toHaveText('0:01')
  await page.clock.runFor(1_500)
  const stop = page.getByRole('button', { name: 'Dừng' })
  await expect(stop).toBeVisible()
  await expect(page.locator('.timer'), 'talking gets its own full two minutes').toHaveText(/^(2:00|1:5\d)$/)
  await page.clock.runFor(100_000)
  await expect(stop).toBeVisible()
  await page.clock.runFor(21_000)
  await expect(stop).toHaveCount(0)
  await expect(page.getByLabel('Bản ghi của bạn')).toHaveAttribute('src', /^blob:/)
  await page.goto('#/practice/speaking')
  await expect(page.getByRole('link', { name: lesson.title })).toContainText('Đã làm')
})

test('unknown addresses lead to the not-found page', async ({ page }) => {
  for (const path of ['#/nowhere', '#/lesson/nowhere', '#/practice/nowhere']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: 'Không có trang này' })).toBeVisible()
  }
})

test('a failed download can be retried', async ({ page, allowErrors }) => {
  allowErrors.on = true
  let requests = 0
  await page.route('**/data/vocab.json', (r) => { requests++; return r.fulfill({ status: 503 }) })
  await page.goto('#/vocab')
  await expect(page.getByRole('alert')).toContainText('Chưa mở được trang này')
  expect(requests, 'failures must not be refetched in a loop').toBe(1)
  await page.unroute('**/data/vocab.json')
  await page.getByRole('button', { name: 'Thử lại' }).click()
  await expect(page.getByRole('heading', { name: 'Từ vựng' })).toBeVisible()
})

for (const width of [360, 1280]) {
  test(`no page scrolls sideways at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    const skills: Skill[] = ['reading', 'listening', 'writing', 'speaking']
    const paths = ['', 'vocab', 'vocab?all=1', 'study', 'nowhere', 'practice', 'exams', 'progress', 'mistakes', 'tutor', ...skills.map((s) => `practice/${s}`), ...skills.map((s) => `lesson/${pick(s).id}`)]
    for (const path of paths) {
      await page.goto(`#/${path}`)
      await expect(page.locator('main h1')).toBeAttached()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, path).toBeLessThanOrEqual(0)
    }
  })
}
