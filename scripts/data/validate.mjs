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

const numbersIn = (value) => new Set((JSON.stringify(value).match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => Number(n.replace(/,/g, ''))))

/** Figures in a Task 1 sample that its chart does not show. Some are honest sums or rounding, so they are only passed on for review. */
export const unlistedNumbers = (sample, chart) => {
  const shown = numbersIn(chart)
  return [...numbersIn(sample)].filter((n) => !shown.has(n))
}

function checkChart(c) {
  if (c.kind === 'mixed') return c.panels.flatMap(checkChart)
  if (c.kind === 'table') return c.rows.length < 2 || c.rows.some((r) => r.length !== c.rows[0].length) ? ['chart table rows differ in length'] : []
  if (c.kind === 'process') return c.steps.some((s) => s.next.some((n) => !c.steps.some((t) => t.id === n))) ? ['process step leads nowhere'] : []
  if (c.kind === 'map') return c.snapshots.some((s) => !s.features.length) ? ['map has no features'] : []
  return c.series.some((s) => s.values.length !== c.x_axis.categories.length) ? ['chart series do not match its categories'] : []
}

const LETTERS = ['formal', 'semi_formal', 'informal']

export function checkWriting(l) {
  const errors = []
  if (wordCount(l.sample) < l.minWords) errors.push(`${l.title}: sample is under ${l.minWords} words`)
  const data = l.table.rows.length > 0 || Boolean(l.chart) || LETTERS.includes(l.genre)
  if ((l.task === 'Task 1') !== data) errors.push(`${l.title}: only Task 1 has a table, a chart or a letter`)
  if (l.table.rows.some((r) => r.length !== l.table.headers.length)) errors.push(`${l.title}: table rows do not match headers`)
  if (l.chart) errors.push(...checkChart(l.chart).map((e) => `${l.title}: ${e}`))
  if (l.outline.length < 3 || l.phrases.length < 6) errors.push(`${l.title}: outline or phrases too short`)
  return errors
}

export function checkSpeaking(l) {
  const errors = []
  if (l.part1.length < 4 || l.part3.length < 4 || l.cuePoints.length < 3) errors.push(`${l.title}: too few questions`)
  if (wordCount(l.sample) < 170) errors.push(`${l.title}: sample is under 170 words`)
  if (l.phrases.length < 6) errors.push(`${l.title}: too few phrases`)
  return errors
}

const FIXED = { true_false_not_given: TFNG, yes_no_not_given: ['YES', 'NO', 'NOT GIVEN'] }
const VIETNAMESE = /[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i

/** `strict` also wants Vietnamese explanations and the audio timing. */
export function checkExam(exam, strict = true) {
  const errors = []
  const numbers = exam.sections.flatMap((s) => s.groups.flatMap((g) => g.questions.map((q) => q.n)))
  if (numbers.join() !== Array.from({ length: 40 }, (_, i) => i + 1).join()) errors.push(`question numbers are not 1-40 in order: ${numbers.join()}`)
  exam.sections.forEach((section, i) => {
    const texts = section.paragraphs.map((p) => p.text)
    if (!section.title || !texts.length || texts.some((t) => !t?.trim())) errors.push(`section ${i + 1}: empty title or paragraph`)
    if ((exam.skill === 'listening') !== Boolean(section.audio)) errors.push(`section ${i + 1}: audio does not match the skill`)
    if (exam.skill === 'listening' && strict && section.paragraphs.some((p, k) => !Number.isFinite(p.at) || p.at < (section.paragraphs[k - 1]?.at ?? 0))) errors.push(`section ${i + 1}: no timing for ${section.audio}`)
    for (const g of section.groups) {
      const first = `question ${g.questions[0]?.n} (${g.type})`
      if (!g.instruction?.trim()) errors.push(`${first}: no instruction`)
      const printed = g.layout ? (g.layout.kind === 'table' ? [...g.layout.columns, ...g.layout.rows.flat()] : g.layout.lines).join('\n') : ''
      const gaps = [...printed.matchAll(/\{\{(\w+)\}\}/g)].map((m) => Number(m[1]))
      const own = g.questions.map((q) => q.n)
      if (g.layout && [...gaps].sort((a, b) => a - b).join() !== own.join()) errors.push(`${first}: layout gaps ${gaps.join()} do not match questions ${own.join()}`)
      if (/_{3,}|\*\*/.test(printed)) errors.push(`${first}: layout still has source markup`)
      if (g.layout?.kind === 'table' && g.layout.rows.some((r) => r.length !== g.layout.columns.length)) errors.push(`${first}: table rows do not match columns`)
      if (/labelling/.test(g.type) && !g.image) errors.push(`${first}: no image`)
      if (/^matching|_bank$/.test(g.type) && !g.options?.length) errors.push(`${first}: no shared options`)
      for (const q of g.questions) {
        const at = `question ${q.n} (${g.type})`
        if (!q.prompt?.trim() || /_{3,}|\*\*|\n/.test(q.prompt)) errors.push(`${at}: prompt is empty or has source markup`)
        if (/completion/.test(g.type) && (q.prompt.match(/\{\{gap\}\}/g) ?? []).length !== 1) errors.push(`${at}: needs exactly one gap`)
        if (!q.answers?.length || q.answers.some((a) => !String(a).trim())) errors.push(`${at}: no answer`)
        const keys = FIXED[g.type] ?? (q.options ?? g.options)?.map((o) => o.key)
        if (g.type === 'multiple_choice' && !(q.options?.length >= 3)) errors.push(`${at}: needs its own options`)
        if (keys && (new Set(keys).size !== keys.length || q.answers.some((a) => !keys.includes(a)))) errors.push(`${at}: answer ${q.answers.join()} is not among the options`)
        if (q.evidence && !texts.some((t) => t.includes(q.evidence))) errors.push(`${at}: evidence is not in a paragraph`)
        if (!q.explanation?.trim() || (strict && !VIETNAMESE.test(q.explanation))) errors.push(`${at}: explanation is missing${strict ? ' or not Vietnamese' : ''}`)
      }
    }
  })
  return errors
}

export function checkSvg(text) {
  return /<(script|foreignObject|image|iframe|animate|set)\b|\son\w+\s*=|<!ENTITY|@import|href\s*=|url\(\s*["']?(?!#)/i.test(text) ? ['SVG holds a script or a link'] : []
}

/** Vietnamese explanations of one exam section. `source` is the English text they may quote from. */
export function checkExplanations(items, numbers, source) {
  const errors = []
  if (items.map((i) => i.n).join() !== numbers.join()) errors.push(`expected explanations for questions ${numbers.join()}, got ${items.map((i) => i.n).join()}`)
  const text = flat(source)
  for (const { n, explanation } of items) {
    if (!VIETNAMESE.test(explanation)) errors.push(`question ${n}: explanation is not Vietnamese`)
    if (wordCount(explanation) > 90) errors.push(`question ${n}: explanation is longer than 90 words`)
    for (const [, quote] of explanation.replace(/[“”]/g, '"').matchAll(/"([^"]+)"/g)) {
      const parts = quote.split(/\.{3}|…/).map((p) => flat(p).replace(/^[\s,.;:]+|[\s,.;:!?]+$/g, '')).filter(Boolean)
      if (!VIETNAMESE.test(quote) && !parts.every((p) => text.includes(p))) errors.push(`question ${n}: the quote "${quote}" is not in the text`)
    }
  }
  return errors
}

export function checkOpenWriting(items, prompts) {
  const errors = items.map((i) => i.id).join() === prompts.map((p) => p.id).join() ? [] : ['items must have the same ids in the same order']
  items.forEach((i, k) => {
    if (!i.title.trim() || wordCount(i.title) > 9) errors.push(`${i.id}: title must be 1-9 words`)
    if (i.outline.length < 4 || i.outline.some((o) => !VIETNAMESE.test(o))) errors.push(`${i.id}: outline needs at least four Vietnamese points`)
    if (i.phrases.length < 8 || i.phrases.some((p) => !VIETNAMESE.test(p.vi))) errors.push(`${i.id}: needs eight phrases with Vietnamese meaning`)
    for (const f of i.fixes) if (prompts[k] && prompts[k].sample.split(f.wrong).length !== 2) errors.push(`${i.id}: "${f.wrong}" must occur exactly once in the sample`)
    const fixed = i.fixes.reduce((text, f) => text.replace(f.wrong, () => f.right), prompts[k]?.sample ?? '')
    const least = prompts[k]?.task === 'Task 1' ? 150 : 250
    if (wordCount(fixed) < least) errors.push(`${i.id}: with your fixes the sample falls to ${wordCount(fixed)} words, under ${least}; word the fixes so that it does not`)
  })
  return errors
}

export function checkOpenSpeaking(items, sets) {
  const errors = items.map((i) => i.id).join() === sets.map((s) => s.id).join() ? [] : ['items must have the same ids in the same order']
  items.forEach((i, k) => {
    const known = new Set(sets[k]?.vocabulary.map((v) => v.item))
    if (i.phrases.length < 8) errors.push(`${i.id}: needs eight phrases`)
    for (const p of i.phrases) if (!known.has(p.en) || !VIETNAMESE.test(p.vi)) errors.push(`${i.id}: phrase "${p.en}" is not from the list or has no Vietnamese meaning`)
  })
  return errors
}

export function checkPicks(items, words) {
  return items.map((i) => i.word).join() === words.map((w) => w.w).join() ? [] : ['return every word once, in the same order']
}

export function checkExtras(items, words) {
  const errors = items.map((i) => i.word).join() === words.map((w) => w.word).join() ? [] : ['return every word once, in the same order']
  items.forEach((i, k) => {
    for (const field of ['collocations', 'family', 'synonyms']) for (const value of i[field]) if (!words[k]?.[field].includes(value)) errors.push(`${i.word}: "${value}" is not in the given ${field}`)
  })
  return errors
}
