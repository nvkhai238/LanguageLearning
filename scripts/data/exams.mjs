// Turns the compact ielts-prep tests in data/open/exams.json into the Exam type of src/types.ts. No wording is invented here.

const oneLine = (s) => s.replace(/\s+/g, ' ').trim()
const entries = (o) => (o ? Object.entries(o).map(([key, text]) => ({ key, text })) : null)
const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Returns the quote exactly as printed in the text, because the app highlights it by exact match. */
export function printedQuote(paragraphs, quote) {
  if (!quote?.trim()) return ''
  const pattern = escaped(quote.trim()).replace(/['‘’]/g, "['‘’]").replace(/["“”]/g, '["“”]').replace(/[-–—]/g, '[-–—]').replace(/\s+/g, '\\s+')
  const regex = new RegExp(pattern, 'i')
  return paragraphs.map((p) => regex.exec(p)?.[0]).find(Boolean) ?? ''
}

const NUMBERS = ['', 'ONE', 'TWO', 'THREE']
const LEAD = {
  matching_headings: [/heading for each/, 'Choose the correct heading for each paragraph from the list of headings below.'],
  matching_information: [/^(Which|Look)/, 'Which paragraph contains the following information?'],
  matching_features: [/^(Match|Look)/, 'Match each statement with the correct option from the list below.'],
  summary_completion_bank: [/^Complete/, 'Complete the summary below.'],
  true_false_not_given: [/TRUE/, null, 'Write TRUE, FALSE or NOT GIVEN.'],
  yes_no_not_given: [/YES/, null, 'Write YES, NO or NOT GIVEN.'],
}

function readingInstruction({ type, instructions_extra: extra, word_limit: limit }) {
  const [has, before, after] = LEAD[type] ?? [/^/]
  const text = has.test(extra) ? extra : [before, extra, after].filter(Boolean).join(' ')
  if (!limit) return text
  const words = limit.max_words === 1 ? `ONE WORD${limit.numbers_allowed ? '' : ' ONLY'}` : `NO MORE THAN ${NUMBERS[limit.max_words]} WORDS`
  return `${text} Write ${words}${limit.numbers_allowed ? ' AND/OR A NUMBER' : ''} for each answer.`
}

/** Badge positions for the one diagram whose drawing does not show its question numbers. */
const CALLOUTS = { 'dg_front_pack_panel.svg': { 14: [352, 38], 15: [190, 113], 16: [202, 213], 17: [300, 267] } }

const ENTRANCE = ['<text x="300" y="443" font-size="16">', '<text x="318" y="445" font-size="16" text-anchor="start">']
/** Moves labels and boxes that overlap lines in the source drawings. */
const REDRAWN = {
  'lm_watermill.svg': [ENTRANCE,
    ['x="170" y="216"', 'x="130" y="206"'], ['x="170" y="234"', 'x="130" y="224"'],
    ['x="487" y="392" transform="rotate(-90 487 392)"', 'x="492" y="330" transform="rotate(-90 492 330)"'],
    ['x="487" y="140">FOOTBRIDGE', 'x="444" y="168" text-anchor="end">FOOTBRIDGE']],
  'lm_museum_floor.svg': [ENTRANCE,
    ['M300 420 V 300', 'M300 420 V 400 M300 350 V 300'], ['x="370" y="300"', 'x="355" y="300"'], ['x="425" y="332"', 'x="410" y="332"']],
  'lm_festival_ground.svg': [ENTRANCE, ['M300 420 V 330', 'M300 420 V 390']],
}

export function withCallouts(name, source) {
  const svg = (REDRAWN[name] ?? []).reduce((text, [from, to]) => {
    if (!text.includes(from)) throw new Error(`${name}: drawing no longer has ${from}`)
    return text.replace(from, to)
  }, source)
  const badges = Object.entries(CALLOUTS[name] ?? {}).map(([n, [x, y]]) =>
    `<circle cx="${x}" cy="${y}" r="11" fill="#fff" stroke="#333" stroke-width="1.5"/><text x="${x}" y="${y + 4.5}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#111">${n}</text>`)
  return svg.replace('</svg>', `${badges.join('')}</svg>`)
}

const image = (src, alt) => ({ src: `media/exams/${src.split('/').pop()}`, alt })

function readingGroup(group, paragraphs) {
  const { layout, type } = group
  const picture = layout?.kind === 'diagram'
  return {
    type,
    instruction: oneLine(readingInstruction(group)),
    options: type === 'multiple_choice' ? null : group.options ?? null,
    layout: !layout || picture ? null
      : layout.kind === 'table' ? { kind: 'table', title: layout.title, columns: layout.columns, rows: layout.rows }
      : { kind: layout.kind, title: layout.title, lines: layout.lines ?? layout.steps },
    image: picture ? image(layout.image, layout.alt) : null,
    questions: group.questions.map((q) => ({
      n: q.number, prompt: q.prompt, options: type === 'multiple_choice' ? q.options : null, answers: q.answers.map((a) => a.value ?? a),
      evidence: printedQuote(paragraphs, q.evidence_quote), explanation: q.explanation,
    })),
  }
}

export function readingExam(test, index) {
  const academic = test.format === 'academic'
  return {
    id: `reading-${academic ? 'academic' : 'general'}-${index + 1}`, skill: 'reading', format: academic ? 'academic' : 'general',
    title: `${academic ? 'Academic' : 'General Training'} Reading ${index + 1}`, minutes: 60,
    sections: test.passages.map((passage) => {
      const paragraphs = passage.texts.flatMap((t) => t.paragraphs.map((p, i) => ({ label: p.id, ...(i === 0 && t.heading ? { heading: t.heading } : {}), text: p.text })))
      return { title: passage.title, paragraphs, audio: null, groups: passage.question_groups.map((g) => readingGroup(g, paragraphs.map((p) => p.text))) }
    }),
  }
}

const GAP = /(?:\*\*(\d+)\*\*\s*)?_{3,}/g
const cells = (row) => row.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())

/** The source repeats a whole form or table in every question, or gives each question the next lines of one; either way it is printed once. */
export function listeningLayout(type, questions) {
  const repeated = questions.length > 1 && questions.every((q) => q.prompt === questions[0].prompt)
  const text = (repeated ? questions.slice(0, 1) : questions).map((q) => q.prompt.replace(GAP, (_, n) => `{{${n ?? q.n}}}`)).join('\n')
  if (!questions[0].prompt.includes('\n') && !/form|note|table/.test(type)) return null
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  if (lines[0].startsWith('|')) return { kind: 'table', title: '', columns: cells(lines[0]), rows: lines.slice(2).map(cells) }
  const title = lines[0].includes('{{') ? '' : lines.shift()
  const example = lines.indexOf('Example')
  if (example >= 0) lines.splice(example, 2, `Example: ${lines[example + 1]}`)
  return { kind: 'note', title, lines }
}

/** The line or cell that holds one gap, so that the question still makes sense outside its form. */
export function gapContext(layout, n) {
  const own = `{{${n}}}`
  const clean = (s) => s.replace(own, '{{gap}}').replace(/\{\{\d+\}\}/g, '...').replace(/^- /, '')
  if (layout.kind !== 'table') return clean(layout.lines.find((l) => l.includes(own)) ?? '')
  const row = layout.rows.find((r) => r.some((c) => c.includes(own)))
  if (!row) return ''
  const column = row.findIndex((c) => c.includes(own))
  return `${column ? `${clean(row[0])}, ` : ''}${layout.columns[column]}: ${clean(row[column])}`
}

function listeningGroup(group, script) {
  const questions = group.questions.map((n) => script.questions.find((q) => q.n === n))
  const { type } = group
  const choice = type === 'multiple_choice'
  const layout = /completion/.test(type) ? listeningLayout(type, questions) : null
  const asset = questions[0].asset
  const spoken = script.lines.map((l) => l.text)
  /** Answers are stored in lower case; names, days and months get their capital back, but not a word that only opens a sentence. */
  const cased = (a) => {
    if (!/^[a-z]/.test(a)) return a
    if (/^(mon|tues|wednes|thurs|fri|satur|sun)days?$|^(january|february|march|april|june|july|august|september|october|november|december)$/.test(a)) return a[0].toUpperCase() + a.slice(1)
    const word = new RegExp(`(?<=[a-z,] |\\b[A-Z]\\. )[${a[0]}${a[0].toUpperCase()}]${escaped(a.slice(1))}\\b`)
    const found = spoken.map((t) => word.exec(t)?.[0]).filter(Boolean)
    return found.length && found.every((f) => /^[A-Z][a-z]/.test(f)) ? found[0] : a
  }
  return {
    type,
    instruction: oneLine(group.instruction),
    options: choice ? null : entries(questions[0].options),
    layout,
    image: asset ? image(asset.src, asset.alt) : null,
    questions: questions.map((q) => ({
      n: q.n,
      prompt: layout ? gapContext(layout, q.n) : type === 'map_labelling' ? `Position ${q.n} on the plan` : q.prompt.replace(GAP, '{{gap}}'),
      options: choice ? entries(q.options) : null,
      answers: q.answers.flat().map(cased),
      evidence: printedQuote([spoken[q.cue_line_index] ?? '', ...spoken], q.answer_quote),
      explanation: q.explanation,
    })),
  }
}

/** `timing(id)` returns the start second of every line, or null while the audio is still being made. */
export function listeningExam(test, index, timing) {
  return {
    id: `listening-${index + 1}`, skill: 'listening', format: 'academic', title: `Listening ${index + 1}`, minutes: 30,
    sections: test.scripts.map((script) => {
      const names = new Map(script.speakers.map((s) => [s.id, s.name.replace(/\s*\(.*\)$/, '')]))
      const starts = timing(script.id)
      return {
        title: script.title,
        paragraphs: script.lines.map((l, i) => ({ label: names.get(l.speaker) ?? null, text: l.text, ...(starts ? { at: starts[i] } : {}) })),
        audio: `media/listening/${script.id}.mp3`,
        groups: script.groups.map((g) => listeningGroup(g, script)),
      }
    }),
  }
}

export const examMeta = ({ id, skill, format, title, minutes, sections }) =>
  ({ id, skill, format, title, minutes, sections: sections.map((s) => ({ title: s.title, questionCount: s.groups.reduce((n, g) => n + g.questions.length, 0) })) })
