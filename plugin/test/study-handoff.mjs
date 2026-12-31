// Real offline helper processes sharing one synthetic course. No model or DSH.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { KIT, WORKSPACE_VERSION } from '../src/host/study-workspace-protocol.mjs'

const root = mkdtempSync(join(process.env.LIFE_PLANNER_TEST_ROOT || import.meta.dirname, 'test-handoff-'))
const script = fileURLToPath(new URL('../src/host/study-workspace-agent.mjs', import.meta.url))
function invoke(args, data, now) {
  return new Promise((resolve, reject) => {
    const fake = now ? ['--import', 'data:text/javascript,' + encodeURIComponent(
      'const Real = Date, at = ' + Date.parse(now) + '; globalThis.Date = class extends Real {' +
      'constructor(...args) { super(...(args.length ? args : [at])) } static now() { return at } }')] : []
    const proc = spawn(process.execPath, [...fake, script, ...args], {
      cwd: root, windowsHide: true, env: { ...process.env, LP_STUDY_COURSE_ROOT: root },
    })
    let out = '', err = ''
    proc.stdout.on('data', chunk => { out += chunk })
    proc.stderr.on('data', chunk => { err += chunk })
    proc.on('error', reject)
    proc.on('close', code => {
      if (code) return reject(new Error(err))
      try { resolve(JSON.parse(out)) } catch (error) { reject(error) }
    })
    proc.stdin.end(JSON.stringify(data || null))
  })
}
try {
  mkdirSync(join(root, KIT))
  writeFileSync(join(root, KIT, 'workspace.json'), JSON.stringify({
    id: randomUUID(), active: true, cursor: 0, version: WORKSPACE_VERSION, template: 'list',
    timeZone: 'Asia/Shanghai', grading: 'neutral', defaults: { newTarget: 1, reviewTarget: 0 },
  }))
  await invoke(['add','-'], [{ kind: 'card', prompt: 'fixture', answer: 'secret' }])
  const [a, b] = await Promise.all([invoke(['next','1']), invoke(['next','1'])])
  assert.equal(a.roundId, b.roundId)
  assert.equal(a.confirmGrading, true, 'old workspace snapshots without askGrading use first-time confirmation')
  assert.equal(a.grading, 'neutral')
  const { itemId, answerId } = a.questions[0]
  assert.equal(answerId, b.questions[0].answerId)
  const send = fields => invoke(['answer', a.roundId, '-'], [{ itemId, answerId, ...fields }])
  await send({ action: 'confirm' })
  await send({ action: 'hint', hint: 'example clue', hintLevel: 2 })
  const resumed = await invoke(['next','1'])
  assert.doesNotMatch(JSON.stringify(resumed), /secret|example clue/)
  assert.equal(resumed.questions[0].hintLevel, 2)
  assert.equal(resumed.confirmGrading, false, 'a second agent sees the existing confirmation')
  const reference = await send({ action: 'submit', response: 'learner text' })
  assert.equal(reference.results[0].answer, 'secret')
  assert.doesNotMatch(JSON.stringify(await invoke(['next','1'])), /secret|learner text|example clue/)
  const receipts = await Promise.all(Array.from({ length: 4 }, () => send({ action: 'grade', verdict: 'correct' })))
  assert.equal(receipts.reduce((sum, item) => sum + item.recorded, 0), 1)
  assert.ok(receipts.every(item => item.progress.answeredNew === 0 && item.results[0].correct === null))
  const db = new DatabaseSync(join(root, 'learning', 'knowledge.db'), { readOnly: true })
  try {
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM lp_external_journal WHERE kind='answer'").get().n, 1)
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM lp_attempts WHERE closed=1').get().n, 1)
  } finally { db.close() }
  console.log('Two simultaneous readers and four concurrent grade submissions produced one event')
  const before = '2028-04-05T03:59:00+08:00'
  const after = '2028-04-05T04:01:00+08:00'
  await invoke(['add','-'], ['two','three'].map(id => ({ kind: 'card', id, prompt: id, answer: 'solution' })), before)
  const mixed = await invoke(['pick','-'], ['two','three'], before)
  const answers = mixed.questions.map(({ itemId, answerId }) => ({ itemId, answerId }))
  const record = (list, time) => invoke(['answer', mixed.roundId, '-'], list, time)
  await record([{ ...answers[0], action: 'submit', response: 'first' }], before)
  await record([{ ...answers[1], action: 'submit', response: 'second' }], after)
  const batch = await record(answers.map(q => ({ ...q, action: 'grade', verdict: 'correct' })), after)
  assert.deepEqual(batch.results.map(r => r.answeredDay), ['2028-04-04', '2028-04-05'])
  assert.equal(batch.progress.answeredNew, 1)
  assert.equal(batch.progress.doneToday, true)
  const status = await invoke(['status'], null, after)
  assert.equal(status.answeredNew, 1)
  console.log('External grading splits a mixed 04:00 batch by submission day')
} finally {
  rmSync(root, { recursive: true, force: true })
}
