// Content rules shared by generate.mjs (reject and retry) and build.mjs (final gate).
export const LEVELS = ['B1', 'B2', 'C1', 'C2']
export const TOPICS = ['Environment', 'Science', 'Technology', 'Health', 'Education', 'Society', 'Culture', 'History', 'Business', 'Travel', 'Animals', 'Psychology']
export const WORD_TOPICS = [...TOPICS, 'Emotions', 'Communication', 'Work', 'General']
export const TFNG = ['TRUE', 'FALSE', 'NOT GIVEN']

export const READING_MIX = {
  B1: { mcq: 3, tfng: 3, gap: 2 },
  B2: { mcq: 3, tfng: 4, gap: 3 },
  C1: { heading: 5, tfng: 4, gap: 3 },
  C2: { heading: 5, tfng: 4, gap: 2, mcq: 2 },
}
export const LISTENING_MIX = { mcq: 4, gap: 4 }

const flat = (s) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase()
const wordCount = (s) => s.trim().split(/\s+/).length

export function checkWords(items, expected) {
  const errors = []
  const byWord = new Map(items.map((i) => [i.word, i]))
  for (const { word } of expected) {
    const i = byWord.get(word)
    if (!i) { errors.push(`missing word "${word}"`); continue }
    for (const k of ['def', 'vi', 'example', 'exampleVi']) if (!i[k]?.trim()) errors.push(`${word}: empty ${k}`)
    // Compare on a stem so inflected forms such as "abandoned" still count.
    if (!flat(i.example).includes(word.slice(0, Math.max(3, word.length - 2)))) errors.push(`${word}: example does not use the word`)
    if (!WORD_TOPICS.includes(i.topic)) errors.push(`${word}: unknown topic ${i.topic}`)
  }
  return errors
}

export function checkQuestions(paragraphs, questions, mix) {
  const errors = []
  const texts = paragraphs.map(flat)
  for (const [type, n] of Object.entries(mix)) {
    const got = questions.filter((q) => q.type === type).length
    if (got !== n) errors.push(`expected ${n} ${type} questions, got ${got}`)
  }
  questions.forEach((q, i) => {
    const at = `question ${i + 1} (${q.type})`
    if (!(q.type in mix)) errors.push(`${at}: type not allowed here`)
    if (!q.prompt?.trim() || !q.explanation?.trim()) errors.push(`${at}: empty prompt or explanation`)
    // build.mjs shuffles options, so "the first option" would point at the wrong one.
    if (/(phương án|lựa chọn|đáp án) (đầu|cuối|thứ|số \d|[A-D])(?!\p{L})/iu.test(q.explanation ?? '')) errors.push(`${at}: explanation refers to an option by position`)
    if (!q.answer?.length) { errors.push(`${at}: no answer`); return }
    const notGiven = q.type === 'tfng' && q.answer[0] === 'NOT GIVEN'
    if (!notGiven && !q.evidence?.trim()) errors.push(`${at}: evidence is empty`)
    if (q.evidence?.trim() && !texts.some((t) => t.includes(flat(q.evidence)))) errors.push(`${at}: evidence is not an exact quote from one paragraph of the text`)
    if (q.type === 'gap') {
      if ((q.prompt.match(/____/g) ?? []).length !== 1) errors.push(`${at}: prompt needs exactly one ____`)
      if (wordCount(q.answer[0]) > 3) errors.push(`${at}: answer is longer than three words`)
      if (!flat(q.evidence ?? '').includes(flat(q.answer[0]))) errors.push(`${at}: answer[0] does not appear in the evidence`)
    } else {
      if (q.answer.length !== 1 || !q.options.includes(q.answer[0])) errors.push(`${at}: answer must be exactly one of the options`)
      if (new Set(q.options.map(flat)).size !== q.options.length) errors.push(`${at}: duplicate options`)
    }
    if (q.type === 'mcq' && q.options.length !== 4) errors.push(`${at}: needs four options`)
    if (q.type === 'tfng' && q.options.join() !== TFNG.join()) errors.push(`${at}: options must be ${TFNG.join(', ')}`)
    if (q.type === 'heading') {
      const m = /^Paragraph ([A-H])$/.exec(q.prompt)
      const p = m && paragraphs[m[1].charCodeAt(0) - 65]
      if (!p) errors.push(`${at}: prompt must be "Paragraph X" for an existing paragraph`)
      else if (q.evidence && !flat(p).includes(flat(q.evidence))) errors.push(`${at}: evidence must come from that paragraph`)
    }
  })
  const headings = questions.filter((q) => q.type === 'heading')
  if (headings.length) {
    if (new Set(headings.map((q) => q.answer[0])).size !== headings.length) errors.push('heading answers must all differ')
    if (new Set(headings.map((q) => q.options.join('|'))).size !== 1) errors.push('all heading questions must share one identical options list')
    if (headings[0].options.length !== headings.length + 2) errors.push(`heading options must be ${headings.length + 2} items`)
  }
  return errors
}

export function checkWriting(l) {
  const errors = []
  if (wordCount(l.sample) < l.minWords) errors.push(`${l.title}: sample is under ${l.minWords} words`)
  if ((l.task === 'Task 1') !== (l.table.rows.length > 0)) errors.push(`${l.title}: only Task 1 has table rows`)
  if (l.table.rows.some((r) => r.length !== l.table.headers.length)) errors.push(`${l.title}: table rows do not match headers`)
  if (l.outline.length < 3 || l.phrases.length < 6) errors.push(`${l.title}: outline or phrases too short`)
  return errors
}

export function checkSpeaking(l) {
  const errors = []
  if (l.part1.length < 4 || l.part3.length < 4 || l.cuePoints.length < 3) errors.push(`${l.title}: too few questions`)
  if (wordCount(l.sample) < 180) errors.push(`${l.title}: sample is under 180 words`)
  if (l.phrases.length < 6) errors.push(`${l.title}: too few phrases`)
  return errors
}
