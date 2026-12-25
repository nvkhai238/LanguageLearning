import assert from 'node:assert/strict'
import { createServer, type RequestListener, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'
import { tutorHandler } from './handler.ts'

// A stand-in for the Claude API, so the tests need no account and cost nothing.
const turn = { mistakes: [{ type: 'tense', wrong: 'go', right: 'went', why: 'Có "yesterday" nên dùng quá khứ.' }], corrected: 'Yesterday I went home.', natural: '', reply: 'What did you do there?' }
let answer: { status: number; stop: string }
let received: { model: string; messages: { role: string; content: string }[]; system: string; output_config: { format: { schema: { required: string[] } } } }

const servers: Server[] = []
after(() => servers.forEach((s) => { s.closeAllConnections(); s.close() }))

const listen = async (handler: RequestListener) => {
  const server = createServer(handler).listen(0, '127.0.0.1')
  await new Promise((r) => server.once('listening', r))
  servers.push(server)
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

let app = ''
before(async () => {
  process.env.ANTHROPIC_API_KEY = 'test-key'
  process.env.ANTHROPIC_BASE_URL = await listen(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    received = JSON.parse(body)
    res.writeHead(answer.status, { 'Content-Type': 'application/json', 'x-should-retry': 'false' })
    res.end(JSON.stringify(answer.status === 200
      ? { id: 'msg_1', type: 'message', role: 'assistant', model: received.model, content: [{ type: 'text', text: JSON.stringify(turn) }], stop_reason: answer.stop, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }
      : { type: 'error', error: { type: 'error', message: 'nope' } }))
  })
  app = await listen((req, res) => void tutorHandler(req, res))
})

const request = { level: 'B1', topic: 'Travel', turns: [{ role: 'assistant', text: 'Hi!' }, { role: 'user', text: 'Yesterday I go home' }] }
const post = (body: string, type = 'application/json') => fetch(app, { method: 'POST', headers: { 'Content-Type': type }, body })

test('returns the corrected turn and sends the conversation starting with a user message', async () => {
  answer = { status: 200, stop: 'end_turn' }
  const r = await post(JSON.stringify(request))
  assert.equal(r.status, 200)
  assert.deepEqual(await r.json(), turn)
  assert.deepEqual(received.messages.map((m) => m.role), ['user', 'assistant', 'user'])
  assert.equal(received.messages.at(-1)?.content, 'Yesterday I go home')
  assert.match(received.system, /level B1/)
  assert.deepEqual(received.output_config.format.schema.required, ['mistakes', 'corrected', 'natural', 'reply'])
})

test('refuses bad requests without calling Claude', async () => {
  received = undefined as never
  const last = { ...request, turns: [{ role: 'assistant', text: 'Hi' }] }
  assert.equal((await post('{')).status, 400)
  assert.equal((await post(JSON.stringify(last))).status, 400)
  assert.equal((await post(JSON.stringify({ ...request, level: 'Z9' }))).status, 400)
  assert.equal((await post(JSON.stringify(request), 'text/plain')).status, 415)
  assert.equal((await post('x'.repeat(70_000))).status, 413)
  assert.equal((await fetch(app)).status, 405)
  assert.equal(received, undefined)
})

test('names the failures the page explains', async () => {
  const error = async () => { const r = await post(JSON.stringify(request)); return [r.status, (await r.json()).error] }
  answer = { status: 401, stop: '' }
  assert.deepEqual(await error(), [503, 'no_credentials'])
  answer = { status: 429, stop: '' }
  assert.deepEqual(await error(), [429, 'busy'])
  answer = { status: 200, stop: 'refusal' }
  assert.deepEqual(await error(), [502, 'failed'])
})
