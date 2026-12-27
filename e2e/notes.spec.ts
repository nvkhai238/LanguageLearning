import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { findWord } from '../src/lib/lookup.ts'
import type { LessonMeta, TextLesson, Word } from '../src/types.ts'

const data = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../public/data/${path}`, import.meta.url), 'utf8'))
const words = data<Word[]>('vocab.json')
const id = data<LessonMeta[]>('lessons.json').find((l) => l.skill === 'reading')!.id
const lesson = data<TextLesson>(`lessons/${id}.json`)
const tokens = lesson.paragraphs[0]!.match(/\b[a-z]{6,}\b/g)!
// Words that occur once, so the first match in the page is the one meant.
const once = tokens.filter((t) => lesson.paragraphs[0]!.split(t).length === 2)
const known = once.find((t) => findWord(words, t))!
const unknown = once.find((t) => !findWord(words, t))!

const answer = [{
  phonetics: [{ text: '/test/', audio: '' }], sourceUrls: [`https://en.wiktionary.org/wiki/${unknown}`],
  meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'the first sense' }, { definition: 'the second sense', example: `An example with ${unknown} inside.` }] }],
}]

/** Without the site's own dictionary every unlisted word goes to the online one. */
async function open(page: Page, status: number) {
  await page.route('**/dict/index.json', (r) => r.fulfill({ json: [''] }))
  await page.route('**/dict/0.json', (r) => r.fulfill({ json: [] }))
  await page.route((url) => url.hostname !== 'localhost', (r) => (r.request().url().includes('dictionaryapi') ? r.fulfill({ status, json: status === 200 ? answer : {} }) : r.fulfill({ status: 200, body: '' })))
  await page.goto(`#/lesson/${id}`)
}

async function doubleClick(page: Page, word: string) {
  const at = await page.locator('.passage > p:not(.hint)').first().evaluate((p, w) => {
    const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const i = n.textContent!.search(new RegExp(`\\b${w}\\b`))
      if (i < 0) continue
      const r = new Range()
      r.setStart(n, i); r.setEnd(n, i + w.length)
      const b = r.getBoundingClientRect()
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
    }
    throw new Error(`${w} not found`)
  }, word)
  await page.mouse.dblclick(at.x, at.y)
}

test('an unlisted word is looked up, noted with a pasted meaning, and then studied', async ({ page }) => {
  await open(page, 200)
  await doubleClick(page, unknown)
  await page.getByRole('radio', { name: 'the second sense' }).check()
  await page.getByRole('button', { name: 'Ghi chú thêm' }).click()
  const editor = page.getByRole('dialog', { name: unknown })
  await expect(editor.getByLabel('Định nghĩa')).toHaveValue('the second sense')
  await expect(editor.getByRole('link', { name: 'Anh-Việt' })).toHaveAttribute('href', `https://dictionary.cambridge.org/dictionary/english-vietnamese/${unknown}`)
  await editor.getByRole('button', { name: 'Nghe phát âm' }).click()
  await expect(editor).toBeVisible()
  await editor.getByLabel('Nghĩa tiếng Việt').fill('nghĩa tự ghi')
  await editor.getByLabel('Ghi chú riêng').fill('mẹo nhớ của tôi')
  await editor.getByRole('button', { name: 'Lưu' }).click()
  await expect(editor).toBeHidden()

  await page.reload()
  await page.getByText('Từ đã ghi trong bài (1)').click()
  await expect(page.getByText('nghĩa tự ghi')).toBeVisible()
  await page.getByRole('link', { name: 'Ôn các từ của bài này' }).click()
  await expect(page.getByRole('heading', { name: unknown })).toBeVisible()
  await expect(page.getByText('mẹo nhớ của tôi')).toBeVisible()

  page.on('dialog', (d) => void d.accept())
  await page.goto('#/vocab?status=noted')
  await expect(page.getByText('1 từ', { exact: true })).toBeVisible()
  await page.locator(`[id="w-${unknown}"]`).click()
  await page.getByRole('button', { name: 'Sửa ghi chú' }).click()
  await page.getByRole('button', { name: 'Xóa ghi chú' }).click()
  await expect(page.getByText('0 từ', { exact: true })).toBeVisible()
})

test('a listed word is saved with one click', async ({ page }) => {
  await open(page, 200)
  await doubleClick(page, known)
  await page.getByRole('button', { name: 'Lưu từ' }).click()
  await expect(page.getByText('Đã lưu, có trong lịch ôn của bạn')).toBeVisible()
  await expect(page.getByText('Từ đã ghi trong bài (1)')).toBeVisible()
})

test('a word can be noted by hand when the dictionary cannot be reached, and typing is not lost by accident', async ({ page }) => {
  await open(page, 500)
  await doubleClick(page, unknown)
  await page.getByRole('button', { name: 'Ghi chú thêm' }).click()
  await expect(page.getByRole('button', { name: 'Lưu' })).toBeDisabled()
  await page.getByLabel('Nghĩa tiếng Việt').fill('tự ghi')
  page.once('dialog', (d) => void d.dismiss())
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('Nghĩa tiếng Việt')).toHaveValue('tự ghi')
  await page.getByRole('button', { name: 'Lưu' }).click()
  await expect(page.getByText('Từ đã ghi trong bài (1)')).toBeVisible()
})

test('after a lesson, words and phrases are searched, saved and studied from the lesson', async ({ page }) => {
  await page.route((url) => url.hostname !== 'localhost', (r) => r.fulfill({ status: 200, body: '' }))
  page.on('dialog', (d) => void d.accept())
  await page.goto(`#/lesson/${id}`)
  await page.getByRole('button', { name: 'Nộp bài' }).click()
  const panel = page.getByRole('region', { name: 'Từ vựng trong bài' })
  const search = panel.getByRole('combobox')

  await search.fill('carry ou')
  await panel.getByRole('option', { name: /^carry out/ }).click()
  await expect(panel.getByRole('radio', { name: 'Thực hiện (nhiệm vụ...)' })).toBeChecked()
  await panel.getByRole('button', { name: 'Lưu từ' }).click()
  await expect(panel.getByRole('heading', { name: 'Bạn đã ghi 1 từ' })).toBeVisible()
  await panel.getByRole('radio', { name: 'Thi hành' }).check()
  await panel.getByRole('button', { name: 'Đổi sang nghĩa này' }).click()
  await expect(panel.locator('li p').filter({ hasText: 'Thi hành' })).toBeVisible()

  // Enter searches and must not hand in the lesson again; an inflected form finds its base.
  await search.fill('moraines')
  await search.press('Enter')
  await expect(panel.getByRole('radio', { name: 'Băng tích' })).toBeVisible()

  await panel.getByRole('button', { name: /^Lưu (?!từ)/ }).first().click()
  await expect(panel.getByRole('heading', { name: 'Bạn đã ghi 2 từ' })).toBeVisible()
  await panel.getByRole('link', { name: 'Ôn các từ của bài này' }).click()
  await expect(page.getByText('Còn 2 từ')).toBeVisible()
})

test('a selected phrase is looked up, and the search opens from any page', async ({ page }) => {
  await page.route((url) => url.hostname !== 'localhost', (r) => r.fulfill({ status: 200, body: '' }))
  await page.goto('#/vocab?q=glacier')
  await page.getByRole('button', { name: /trong từ điển lớn/ }).click()
  await expect(page.getByRole('dialog').getByText('Sông băng')).toBeVisible()
  await page.getByRole('button', { name: 'Đóng' }).click()
  await page.goto(`#/lesson/${id}`)
  const first = page.locator('.passage > p:not(.hint)').first()
  await first.evaluate((p) => {
    const text = [...p.childNodes].findLast((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())!
    const at = text.textContent!.search(/[a-z]+ [a-z]+/)
    const end = at + text.textContent!.slice(at).match(/[a-z]+ [a-z]+/)![0].length
    getSelection()!.setBaseAndExtent(text, at, text, end)
    p.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
  })
  await expect(page.getByRole('dialog', { name: /^Nghĩa của từ \w+ \w+$/ })).toBeVisible()
})

test('studying a listed word asks for the sense that was saved, not the first one', async ({ page }) => {
  await page.route((url) => url.hostname !== 'localhost', (r) => r.fulfill({ status: 200, body: '' }))
  await page.goto('#/vocab')
  await page.getByRole('button', { name: 'Tra từ' }).click()
  const dialog = page.getByRole('dialog', { name: 'Tra từ' })
  await dialog.getByRole('combobox').fill('sewer')
  await dialog.getByRole('combobox').press('Enter')
  await dialog.getByRole('radio', { name: 'Người khâu, người may' }).check()
  await dialog.getByRole('button', { name: 'Lưu từ' }).click()
  await expect(dialog.getByText('Đã lưu, có trong lịch ôn của bạn')).toBeVisible()
  await page.goto('#/study?notes=1')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'sewer' })).toBeVisible()
  await expect(page.getByText('Người khâu, người may')).toBeVisible()
  await expect(page.getByText('đường cống thoát nước thải')).toHaveCount(0)
})
