import type { IncomingMessage, ServerResponse } from 'node:http'
import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { LEVELS } from '../src/types.ts'
import { tutorTurn } from './tutor.ts'

const MAX_BODY = 64 * 1024

const Request = z.object({
  level: z.enum(LEVELS),
  topic: z.string().min(1).max(200),
  turns: z.array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().trim().min(1).max(2000) })).min(1).max(40)
    .refine((turns) => turns.at(-1)?.role === 'user', 'The last turn must come from the learner'),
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

/** POST /api/tutor. Plain Node request handler, so any Node server can mount it. */
export async function tutorHandler(req: IncomingMessage, res: ServerResponse) {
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
  const parsed = Request.safeParse(input)
  if (!parsed.success) return send(400, { error: 'invalid' })

  try {
    send(200, await tutorTurn(parsed.data))
  } catch (e) {
    if (e instanceof Anthropic.CredentialsError || e instanceof Anthropic.AuthenticationError) return send(503, { error: 'no_credentials' })
    if (e instanceof Anthropic.RateLimitError) return send(429, { error: 'busy' })
    console.error('Tutor request failed:', e)
    send(502, { error: 'failed', detail: e instanceof Anthropic.APIError ? e.message : undefined })
  }
}
