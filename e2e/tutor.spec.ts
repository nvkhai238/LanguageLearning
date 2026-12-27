import { expect, test, type Page } from '@playwright/test'

const said = 'Yesterday I go to the market and buyed many fruit'
const turn = {
  mistakes: [
    { type: 'tense', wrong: 'go', right: 'went', why: 'Có "yesterday" nên động từ ở quá khứ.' },
    { type: 'verb form', wrong: 'buyed', right: 'bought', why: '"Buy" là động từ bất quy tắc.' },
    { type: 'plural', wrong: 'many fruit', right: 'a lot of fruit', why: '"Fruit" thường không đếm được.' },
  ],
  corrected: 'Yesterday I went to the market and bought a lot of fruit.',
  natural: '',
  reply: 'Nice! What fruit did you buy?',
}

/** Replaces the browser's speech service, which needs a real voice and Google's servers. */
const fakeSpeech = (page: Page) => page.addInitScript((text) => {
  class Fake extends EventTarget {
    onresult: ((e: unknown) => void) | null = null
    onend: (() => void) | null = null
    start() { setTimeout(() => this.onresult?.({ results: [[{ transcript: text }]] })) }
    stop() { this.onend?.() }
    abort() {}
  }
  Object.assign(window, { SpeechRecognition: Fake, webkitSpeechRecognition: Fake })
}, said)

const answerWith = (page: Page, status: number, body: unknown) => page.route('**/api/tutor', (r) => r.fulfill({ status, json: body }))

test('a spoken sentence is corrected and its mistakes are kept', async ({ page }) => {
  await fakeSpeech(page)
  await answerWith(page, 200, turn)
  await page.goto('#/tutor')
  await page.getByRole('button', { name: 'Nói', exact: true }).click()
  await expect(page.locator('#said')).toHaveValue(said)
  await page.getByRole('button', { name: 'Dừng và gửi' }).click()

  const chat = page.getByRole('region', { name: 'Hội thoại' })
  await expect(chat.locator('mark')).toHaveText(['go', 'buyed', 'many fruit'])
  await expect(chat.getByText(turn.corrected)).toBeVisible()
  await expect(chat.getByText(turn.reply)).toBeVisible()

  await page.reload()
  await expect(page.getByRole('complementary').getByText('bought')).toBeVisible()
})

test('where the speech service is blocked, the recording is turned into text on the device', async ({ page }) => {
  await answerWith(page, 200, turn)
  await page.addInitScript((text) => {
    class Blocked extends EventTarget {
      onerror: ((e: unknown) => void) | null = null
      onend: (() => void) | null = null
      start() { setTimeout(() => { this.onerror?.({ error: 'network' }); this.onend?.() }) }
    }
    // Stands in for the model, which is a 63 MB download; it still checks that real sound arrives.
    class Model extends EventTarget {
      postMessage({ id, sound }: { id: number; sound?: Float32Array }) {
        if (sound) setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: sound.length > 4000 ? { id, text } : { id, failed: true } })))
      }
    }
    Object.assign(window, { SpeechRecognition: Blocked, webkitSpeechRecognition: Blocked, Worker: Model })
  }, said)
  await page.goto('#/tutor')
  await page.getByRole('button', { name: 'Nói', exact: true }).click()
  await expect(page.getByText('Chữ hiện ra khi bạn dừng')).toBeVisible()
  await page.waitForTimeout(600)
  await page.getByRole('button', { name: 'Dừng và gửi' }).click()
  await expect(page.getByText(turn.corrected)).toBeVisible()
})

test('a failed request gives the sentence back', async ({ page }) => {
  await answerWith(page, 502, { error: 'failed' })
  await page.goto('#/tutor')
  await page.locator('#said').fill(said)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toContainText('thử gửi lại')
  await expect(page.locator('#said')).toHaveValue(said)
})

test('without an account the page says how to set one up', async ({ page }) => {
  await answerWith(page, 503, { error: 'no_credentials' })
  await page.goto('#/tutor')
  await page.locator('#said').fill(said)
  await page.getByRole('button', { name: 'Gửi', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('ANTHROPIC_API_KEY')
})

test('a speaking lesson opens the tutor on its topic', async ({ page, request }) => {
  const lessons: { id: string; skill: string }[] = await (await request.get('data/lessons.json')).json()
  const { id } = lessons.find((l) => l.skill === 'speaking')!
  const lesson = await (await request.get(`data/lessons/${id}.json`)).json()
  await page.goto(`#/lesson/${id}`)
  await page.getByRole('link', { name: /AI Tutor về chủ đề này/ }).click()
  await expect(page.getByRole('region', { name: 'Hội thoại' })).toContainText(lesson.part1[0])
})
