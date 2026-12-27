import test from 'node:test'
import assert from 'node:assert/strict'
import { gapContext, listeningLayout, withCallouts } from './exams.mjs'
import { checkExam, checkExplanations, checkQuestions, checkSvg, checkWords, checkWriting, unlistedNumbers } from './validate.mjs'

const text = ['Cities are often warmer than the countryside. Dark roofs absorb heat during the day.']
const gap = { type: 'gap', prompt: 'Dark ____ absorb heat.', options: [], answer: ['roofs'], evidence: 'Dark roofs absorb heat', explanation: 'x' }
const mcq = { type: 'mcq', prompt: 'Which?', options: ['a', 'b', 'c', 'd'], answer: ['b'], evidence: 'Cities are often warmer', explanation: 'x' }

test('accepts well-formed questions', () => {
  assert.deepEqual(checkQuestions(text, [gap, mcq], { gap: 1, mcq: 1 }), [])
})

test('rejects invented evidence, wrong counts and answers outside the options', () => {
  const bad = [{ ...gap, evidence: 'Dark roofs reflect heat' }, { ...mcq, answer: ['e'] }]
  const errors = checkQuestions(text, bad, { gap: 1, mcq: 2 }).join('\n')
  assert.match(errors, /not an exact quote/)
  assert.match(errors, /exactly one of the options/)
  assert.match(errors, /expected 2 mcq/)
})

test('rejects explanations that point to an option by position', () => {
  assert.match(checkQuestions(text, [{ ...mcq, explanation: 'Phương án đầu tiên sai vì...' }], { mcq: 1 }).join(), /by position/)
  assert.deepEqual(checkQuestions(text, [{ ...mcq, explanation: 'Phương án dùng micro sai, các phương án còn lại cũng vậy.' }], { mcq: 1 }), [])
})

test('NOT GIVEN may leave evidence empty, TRUE may not', () => {
  const q = { type: 'tfng', prompt: 'x', options: ['TRUE', 'FALSE', 'NOT GIVEN'], evidence: '', explanation: 'x' }
  assert.deepEqual(checkQuestions(text, [{ ...q, answer: ['NOT GIVEN'] }], { tfng: 1 }), [])
  assert.equal(checkQuestions(text, [{ ...q, answer: ['TRUE'] }], { tfng: 1 }).length, 1)
})

test('word items must cover the batch and use the word', () => {
  const ok = { word: 'abandon', def: 'd', vi: 'bỏ', example: 'They abandoned the car.', exampleVi: 'v', topic: 'General' }
  assert.deepEqual(checkWords([ok], [{ word: 'abandon' }]), [])
  assert.equal(checkWords([{ ...ok, example: 'They left.' }], [{ word: 'abandon' }, { word: 'cloak' }]).length, 2)
})

test('a form repeated in every question is printed once with all its gaps', () => {
  const form = 'CLUB FORM\n\nExample\nCity: Hue\n\nSurname: **1** ______\nFee: **2** ______ dollars'
  const layout = listeningLayout('form_completion', [{ n: 1, prompt: form }, { n: 2, prompt: form }])
  assert.deepEqual(layout, { kind: 'note', title: 'CLUB FORM', lines: ['Example: City: Hue', 'Surname: {{1}}', 'Fee: {{2}} dollars'] })
  assert.equal(gapContext(layout, 2), 'Fee: {{gap}} dollars')
})

test('notes spread over the questions are joined, tables are parsed, lone sentences have no layout', () => {
  const notes = listeningLayout('note_completion', [{ n: 5, prompt: 'TREES\nHistory\n- First city: ______' }, { n: 6, prompt: '- Reason: ______' }])
  assert.deepEqual(notes, { kind: 'note', title: 'TREES', lines: ['History', '- First city: {{5}}', '- Reason: {{6}}'] })
  const md = '| Item | Cost |\n|---|---|\n| Drill | **7** ______ pounds |\n| Saw | **8** ______ |'
  const table = listeningLayout('table_completion', [{ n: 7, prompt: md }, { n: 8, prompt: md }])
  assert.deepEqual(table, { kind: 'table', title: '', columns: ['Item', 'Cost'], rows: [['Drill', '{{7}} pounds'], ['Saw', '{{8}}']] })
  assert.equal(gapContext(table, 7), 'Drill, Cost: {{gap}} pounds')
  assert.equal(listeningLayout('sentence_completion', [{ n: 1, prompt: 'It is ______.' }, { n: 2, prompt: 'He is ______.' }]), null)
})

const exam = () => ({
  skill: 'reading',
  sections: [{ title: 'T', audio: null, paragraphs: [{ label: 'A', text: 'Dark roofs absorb heat.' }], groups: [
    { type: 'note_completion', instruction: 'Complete.', options: null, layout: { kind: 'note', title: '', lines: ['{{1}} absorb heat'] }, image: null, questions: [{ n: 1, prompt: '{{gap}} absorb heat', options: null, answers: ['roofs'], evidence: 'Dark roofs', explanation: 'Mái nhà.' }] },
    { type: 'true_false_not_given', instruction: 'TRUE?', options: null, layout: null, image: null, questions: Array.from({ length: 39 }, (_, i) => ({ n: i + 2, prompt: 'x', options: null, answers: ['TRUE'], evidence: '', explanation: 'Đúng.' })) },
  ] }],
})

test('a complete exam passes', () => assert.deepEqual(checkExam(exam()), []))

test('a broken exam is refused', () => {
  const broken = (change) => { const e = exam(); change(e.sections[0].groups, e.sections[0]); return checkExam(e).join('\n') }
  assert.match(broken((g) => { g[1].questions[3].n = 4 }), /not 1-40/)
  assert.match(broken((g) => { g[1].questions[0].answers = ['YES'] }), /not among the options/)
  assert.match(broken((g) => { g[0].questions[0].evidence = 'White roofs' }), /evidence is not in a paragraph/)
  assert.match(broken((g) => { g[0].layout.lines.push('{{9}}') }), /layout gaps/)
  assert.match(broken((g) => { g[0].questions[0].prompt = 'no gap' }), /exactly one gap/)
  assert.match(broken((g) => { g[1].questions[0].explanation = '' }), /explanation is missing/)
  assert.match(broken((g) => { g[1].questions[0].explanation = 'Only English.' }), /not Vietnamese/)
})

test('listening needs a start time for every line', () => {
  const e = { ...exam(), skill: 'listening' }
  e.sections[0].audio = 'media/listening/x.mp3'
  assert.match(checkExam(e).join(), /no timing/)
  assert.deepEqual(checkExam(e, false), [])
  e.sections[0].paragraphs[0].at = 0
  assert.deepEqual(checkExam(e), [])
})

test('pictures with scripts or outside links are refused', () => {
  assert.deepEqual(checkSvg('<svg xmlns="http://www.w3.org/2000/svg"><rect fill="url(#a)"/></svg>'), [])
  for (const bad of ['<script>', '<rect onclick="x()"/>', '<a href="https://x.vn">', '<rect fill="url(https://x.vn/a)"/>', '<image/>']) assert.equal(checkSvg(bad).length, 1, bad)
  assert.match(withCallouts('dg_front_pack_panel.svg', '<svg></svg>'), />14<.*<\/svg>$/)
})

test('explanations may only quote what the text says', () => {
  assert.deepEqual(checkExplanations([{ n: 1, explanation: 'Bài viết nói "dark roofs".' }], [1], 'Dark roofs absorb heat.'), [])
  assert.match(checkExplanations([{ n: 1, explanation: 'Bài viết nói "white roofs".' }], [1], 'Dark roofs absorb heat.').join(), /not in the text/)
})

test('Task 1 needs data and its figures are compared with the chart', () => {
  const chart = { kind: 'bar', title: 't', x_axis: { label: 'x', categories: ['a', 'b'] }, series: [{ name: 's', values: [1.4, 1200] }] }
  const lesson = { title: 't', task: 'Task 1', chart, table: { headers: [], rows: [] }, minWords: 1, sample: 'ok', outline: ['a', 'b', 'c'], phrases: Array(6).fill({}) }
  assert.deepEqual(checkWriting(lesson), [])
  assert.match(checkWriting({ ...lesson, chart: null }).join(), /only Task 1/)
  assert.match(checkWriting({ ...lesson, chart: { ...chart, series: [{ name: 's', values: [1] }] } }).join(), /do not match its categories/)
  assert.deepEqual(unlistedNumbers('From 1.4 to 1,200, not 99.', chart), [99])
})
