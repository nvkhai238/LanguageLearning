// Runs Codex over data/raw and stores one checked JSON file per job in data/generated.
// Finished jobs are skipped, so the script can be stopped and rerun, or extended with new raw data.
// Usage: [ENGINE=claude] [CODEX_JOBS=6] node scripts/data/generate.mjs [job-id-prefix]
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { explainSections, extrasInput, newWordCandidates, newWords, openSpeaking, openWriting, trendingTopics } from './open.mjs'
import { explainJob, extrasJob, listeningJob, openSpeakingJob, openWritingJob, pickJob, readingJob, speakingJob, trendingJob, vocabJob, writingJob } from './prompts.mjs'
import { LEVELS, LISTENING_MIX, READING_MIX, checkExplanations, checkExtras, checkOpenSpeaking, checkOpenWriting, checkPicks, checkQuestions, checkSpeaking, checkWords, checkWriting } from './validate.mjs'

const CONCURRENCY = Number(process.env.CODEX_JOBS ?? 6)
const ATTEMPTS = 3
const OUT = 'data/generated'
const WORDS_PER_JOB = 62
const work = mkdtempSync(join(tmpdir(), 'codex-gen-'))

const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback)
const pad = (n) => String(n).padStart(2, '0')
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n))

const WRITING = [
  ['Task 2', 'B1', 'Education', 'agree or disagree'], ['Task 2', 'B1', 'Travel', 'advantages and disadvantages'], ['Task 1', 'B1', 'Travel', 'one-year comparison across cities'], ['Task 2', 'B1', 'Health', 'causes and solutions'], ['Task 2', 'B1', 'Technology', 'positive or negative development'],
  ['Task 2', 'B2', 'Environment', 'causes and solutions'], ['Task 2', 'B2', 'Business', 'discuss both views and give your opinion'], ['Task 1', 'B2', 'Education', 'change over four time points'], ['Task 1', 'B2', 'Environment', 'comparison across countries'], ['Task 2', 'B2', 'Society', 'two-part question'],
  ['Task 2', 'C1', 'Culture', 'discuss both views and give your opinion'], ['Task 2', 'C1', 'Science', 'to what extent do you agree'], ['Task 1', 'C1', 'Business', 'change over four time points'], ['Task 2', 'C1', 'Psychology', 'two-part question'], ['Task 1', 'C1', 'Society', 'age groups across two years'],
  ['Task 2', 'C2', 'Technology', 'to what extent do you agree'], ['Task 2', 'C2', 'Education', 'discuss both views and give your opinion'], ['Task 1', 'C2', 'Health', 'spending and outcomes across countries'], ['Task 2', 'C2', 'Environment', 'do the advantages outweigh the disadvantages'], ['Task 2', 'C2', 'History', 'to what extent do you agree'],
].map(([task, level, topic, kind]) => ({ task, level, topic, kind }))

const SPEAKING = [
  ['B1', 'Travel', 'a place you enjoyed visiting'], ['B1', 'Education', 'a teacher who helped you'], ['B1', 'Culture', 'a festival you like'], ['B1', 'Health', 'a healthy habit you have'],
  ['B2', 'Technology', 'a device you could not live without'], ['B2', 'Environment', 'a natural place that should be protected'], ['B2', 'Society', 'a time you helped a stranger'], ['B2', 'Animals', 'an animal that interests you'],
  ['C1', 'Business', 'a small business you admire'], ['C1', 'History', 'a historical building worth preserving'], ['C1', 'Psychology', 'a difficult decision you made'], ['C1', 'Science', 'a scientific discovery that matters to you'],
  ['C2', 'Society', 'a rule you think should change'], ['C2', 'Culture', 'a work of art that changed your perspective'], ['C2', 'Technology', 'a prediction about the future you find convincing'], ['C2', 'Education', 'a skill that schools neglect'],
].map(([level, topic, kind]) => ({ level, topic, kind }))

function buildJobs() {
  const jobs = []
  chunk(readJson('data/raw/vocab.json', []), WORDS_PER_JOB).forEach((words, i) =>
    jobs.push({ id: `vocab-${pad(i + 1)}`, ...vocabJob(words), check: (r) => checkWords(r.items, words) }))
  const articles = readJson('data/raw/articles.json', [])
  articles.filter((a) => a.kind === 'reading').forEach((a, i) => {
    const level = LEVELS[i % 4]
    jobs.push({ id: `reading-${a.id}`, ...readingJob(a, level), extra: { level }, check: (r) => checkQuestions(r.paragraphs, r.questions, READING_MIX[level]) })
  })
  articles.filter((a) => a.kind === 'listening').forEach((a) =>
    jobs.push({ id: `listening-${a.id}`, ...listeningJob(a), check: (r) => checkQuestions(a.text.split(/\n+/), r.questions, LISTENING_MIX) }))
  const plans = (name, all, job, check) => chunk(all, 5).forEach((plan, i) =>
    jobs.push({ id: `${name}-${pad(i + 1)}`, ...job(plan), check: (r) => (r.items.length === plan.length ? r.items.flatMap(check) : ['wrong number of items']) }))
  plans('writing', WRITING, writingJob, checkWriting)
  plans('speaking', SPEAKING, speakingJob, checkSpeaking)

  // Open sources. New words need the picks and extras need the cards, so a full run takes three passes; finished jobs are skipped.
  for (const { id, exam, section } of explainSections()) {
    const numbers = section.questions.map((q) => q.n)
    jobs.push({ id, ...explainJob(exam, section), check: (r) => checkExplanations(r.items, numbers, `${section.text} ${JSON.stringify(section.questions).replaceAll('\\"', '"')}`) })
  }
  const batches = (name, all, size, job, check) => chunk(all, size).forEach((part, i) => jobs.push({ id: `${name}-${pad(i + 1)}`, ...job(part), check: (r) => check(r.items, part) }))
  batches('open-writing', openWriting(), 3, openWritingJob, checkOpenWriting)
  batches('open-speaking', openSpeaking(), 6, openSpeakingJob, checkOpenSpeaking)
  plans('trending', trendingTopics(), trendingJob, checkSpeaking)
  const raw = readJson('data/raw/vocab.json', [])
  const known = new Set(raw.map((w) => w.word))
  batches('pick', newWordCandidates(known), 200, pickJob, checkPicks)
  const added = newWords(known)
  batches('vocab-atlas', added, WORDS_PER_JOB, vocabJob, checkWords)
  const cards = new Map(readdirSync(OUT).filter((f) => f.startsWith('vocab-') && f.endsWith('.json')).flatMap((f) => readJson(join(OUT, f)).items).map((c) => [c.word, c]))
  if (added.length && added.every((w) => cards.has(w.word))) batches('extras', extrasInput(cards, [...raw, ...added]), 70, extrasJob, checkExtras)
  return jobs
}

function codex(job, prompt) {
  const schema = join(work, `${job.id}.schema.json`)
  const out = join(work, `${job.id}.out.json`)
  writeFileSync(schema, JSON.stringify(job.schema))
  return new Promise((resolve, reject) => {
    const child = spawn('codex', ['exec', '--skip-git-repo-check', '--ephemeral', '--ignore-user-config', '-s', 'read-only', '-C', work,
      '-c', `model_reasoning_effort=${job.effort}`, '--output-schema', schema, '-o', out, '-'], { stdio: ['pipe', 'ignore', 'pipe'], timeout: 600_000 })
    let err = ''
    child.stderr.on('data', (d) => { err = (err + d).slice(-1500) })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code !== 0) return reject(new Error(`codex exited with ${code}: ${err}`))
      try { resolve(JSON.parse(readFileSync(out, 'utf8'))) } catch (e) { reject(e) }
    })
    child.stdin.end(prompt)
  })
}

/** The same job through the Claude command line, for when Codex has no credit left. Run without tools: raw text is data only. */
function claude(job, prompt) {
  return new Promise((resolve, reject) => {
    const child = spawn('claude', ['-p', '--model', process.env.CLAUDE_MODEL ?? 'claude-opus-5-6', '--effort', job.effort, '--tools', '', '--safe-mode', '--no-session-persistence',
      '--system-prompt', 'You write study material for Vietnamese learners of English. Return only the requested JSON.',
      '--output-format', 'json', '--json-schema', JSON.stringify(job.schema)], { cwd: work, stdio: ['pipe', 'pipe', 'ignore'], timeout: 600_000 })
    let out = ''
    child.stdout.setEncoding('utf8').on('data', (d) => { out += d })
    child.on('error', reject)
    child.on('close', () => {
      try {
        const answer = JSON.parse(out)
        answer.structured_output ? resolve(answer.structured_output) : reject(new Error(`claude: ${answer.result ?? answer.subtype}`))
      } catch (e) { reject(e) }
    })
    child.stdin.end(prompt)
  })
}

const engine = process.env.ENGINE === 'claude' ? claude : codex

async function run(job) {
  let prompt = job.prompt
  let problem = ''
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      const result = await engine(job, prompt)
      const errors = job.check(result)
      if (!errors.length) {
        const file = join(OUT, `${job.id}.json`)
        writeFileSync(`${file}.tmp`, JSON.stringify({ ...result, ...job.extra }, null, 1))
        renameSync(`${file}.tmp`, file)
        return null
      }
      problem = errors.slice(0, 15).join('; ')
      prompt = `${job.prompt}\n\nYour previous answer was rejected. Fix these problems and return the full corrected JSON:\n- ${errors.slice(0, 15).join('\n- ')}\n\nPrevious answer:\n${JSON.stringify(result)}`
    } catch (e) {
      problem = e.message
    }
  }
  return problem
}

mkdirSync(OUT, { recursive: true })
const todo = buildJobs().filter((j) => j.id.startsWith(process.argv[2] ?? '') && !existsSync(join(OUT, `${j.id}.json`)))
console.log(`${todo.length} jobs to run`)
let done = 0
const failed = []
const queue = [...todo]
await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
  for (let job; (job = queue.shift()); ) {
    const started = Date.now()
    const problem = await run(job)
    if (problem) failed.push(job.id)
    console.log(`[${++done}/${todo.length}] ${job.id} ${Math.round((Date.now() - started) / 1000)}s ${problem ? `FAILED: ${problem}` : 'ok'}`)
  }
}))
if (failed.length) { console.error(`Failed, rerun to retry: ${failed.join(', ')}`); process.exit(1) }
