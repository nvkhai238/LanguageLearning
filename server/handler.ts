import type { IncomingMessage, ServerResponse } from 'node:http'
import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { LEVELS } from '../src/types.ts'
import { tutorTurn } from './tutor.ts'
import { markEssay } from './writing.ts'

const MAX_BODY = 64 * 1024

const TutorInput = z.object({
  level: z.enum(LEVELS),
  topic: z.string().min(1).max(200),
  turns: z.array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().trim().min(1).max(2000) })).min(1).max(40)
    .refine((turns) => turns.at(-1)?.role === 'user', 'The last turn must come from the learner'),
})

// Sizes are far above any real task: a long essay is about 3,000 characters.
const WritingInput = z.object({
  task: z.enum(['Task 1', 'Task 2']),
  prompt: z.string().trim().min(1).max(4000),
  data: z.string().max(12_000),
  essay: z.string().trim().min(1).max(12_000),
})

async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) return null
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/** Turns a function that asks Claude into a plain Node request handler for POST, so any Node server can mount it. */
const jsonHandler = <T>(schema: z.ZodType<T>, answer: (input: T) => Promise<unknown>) => async (req: IncomingMessage, res: ServerResponse) => {
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(body))
  }
  if (req.method !== 'POST') return send(405, { error: 'method' })
  // Browsers only send this type across sites after a CORS check, which this server never grants.
  if (!req.headers['content-type']?.startsWith('application/json')) return send(415, { error: 'type' })

  const body = await readBody(req)
  if (body === null) return send(413, { error: 'too_large' })
  let input: unknown
  try { input = JSON.parse(body) } catch { return send(400, { error: 'invalid' }) }
  const parsed = schema.safeParse(input)
  if (!parsed.success) return send(400, { error: 'invalid' })

  try {
    send(200, await answer(parsed.data))
  } catch (e) {
    if (e instanceof Anthropic.CredentialsError || e instanceof Anthropic.AuthenticationError) return send(503, { error: 'no_credentials' })
    if (e instanceof Anthropic.RateLimitError) return send(429, { error: 'busy' })
    console.error('Claude request failed:', e)
    send(502, { error: 'failed', detail: e instanceof Anthropic.APIError ? e.message : undefined })
  }
}

/** POST /api/tutor */
export const tutorHandler = jsonHandler(TutorInput, tutorTurn)
/** POST /api/writing */
export const writingHandler = jsonHandler(WritingInput, markEssay)
