// Exercise separate process starts with two synthetic SQLite databases. No DSH
// client, model, notifications, or real learning workspaces are involved.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const [phase, profile] = process.argv.slice(2)
if (!phase) {
  const testProfile = mkdtempSync(join(process.env.LIFE_PLANNER_TEST_ROOT || tmpdir(), 'life-planner-recovery-'))
  for (const step of ['planner-failure', 'recover-planner', 'knowledge-failure', 'recover-knowledge']) {
    const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), step, testProfile], { stdio: 'inherit' })
    if (child.error) throw child.error
    assert.equal(child.status, 0, `recovery phase ${step} exited unexpectedly`)
  }
  console.log('Native study answer recovery passed')
  process.exit(0)
}

process.env.DSH_HOME = profile
process.env.LIFE_PLANNER_DEV = '1'
globalThis.fetch = () => { throw new Error('Network disabled in recovery test') }
const RealDate = Date
let clock = new RealDate(2027, 0, 5, phase === 'planner-failure' ? 3 : 4, phase === 'planner-failure' ? 59 : 1).getTime()
globalThis.Date = class extends RealDate {
  constructor(...args) { super(...(args.length ? args : [clock])) }
  static now() { return clock }
}

const fixture = join(profile, 'fixture.json')
const workspace = join(profile, 'synthetic-study')
const learning = join(workspace, 'learning')
const book = join(learning, 'knowledge.db')
const planner = join(profile, 'life-planner', 'data.db')
if (phase === 'planner-failure') {
  mkdirSync(learning, { recursive: true })
  const db = new DatabaseSync(book)
  db.exec(`CREATE TABLE cards (id TEXT PRIMARY KEY, front TEXT, back TEXT, learned INTEGER DEFAULT 0, proficiency INTEGER, updated_at TEXT);
    INSERT INTO cards VALUES ('card-one','Synthetic term','Synthetic definition',0,9,NULL);`)
  db.close()
} else if (phase === 'recover-planner') {
  const db = new DatabaseSync(planner)
  db.exec('DROP TRIGGER test_planner_failure')
  db.close()
}

const tools = new Map()
const { apply } = await import('../index.js')
apply({
  effect: (fn) => fn(), get: (key) => key === 'agentPresets' ? { presetForSession: (session) => session.preset } : undefined,
  on: () => undefined, inject: () => undefined,
  tools: { register: (tool) => tools.set(tool.name, tool) },
}, {})
const call = (tool, args) => tools.get(tool).execute(args, { agent: { session: { preset: 'study-teach' } } })
const data = new DatabaseSync(planner)
const score = (item) => {
  const db = new DatabaseSync(book, { readOnly: true })
  try { return db.prepare('SELECT proficiency FROM cards WHERE id=?').get(item).proficiency } finally { db.close() }
}
const receipt = (taskId, answerId) => data.prepare('SELECT * FROM native_study_answer_receipts WHERE task_id=? AND answer_id=?').get(taskId, answerId)
const results = (taskId) => data.prepare('SELECT day,answered,answered_new FROM study_day_progress WHERE task_id=? ORDER BY day').all(taskId)

if (phase === 'planner-failure') {
  const task = await call('study_register_task', { title: 'Synthetic recovery', workspacePath: workspace, dailyNew: 1, dailyReview: 0 })
  const question = (await call('study_next_questions', { taskId: task.id, count: 1 })).questions[0]
  assert.ok(question.answerId)
  const answer = { taskId: task.id, itemId: question.itemId, verdict: 'correct', answerId: question.answerId }
  const mistake = await call('study_mistake_add', { taskId: task.id, itemId: answer.itemId, question: 'Synthetic term' })
  writeFileSync(fixture, JSON.stringify({ answer, mistakeId: mistake.id }))
  data.exec(`CREATE TRIGGER test_planner_failure BEFORE INSERT ON completion_events
    BEGIN SELECT RAISE(ABORT, 'simulated planner write failure'); END;`)
  await assert.rejects(call('study_answer', answer), /simulated planner write failure/)
  assert.equal(score(answer.itemId), 10)
  assert.equal(receipt(task.id, answer.answerId).result, null)
  assert.equal(results(task.id).length, 0)
  assert.ok(data.prepare('SELECT id FROM mistakes WHERE id=?').get(mistake.id))
  console.log('A failed planner transaction leaves the committed knowledge event and rolls back all planner changes')
} else {
  const { answer, mistakeId, second } = JSON.parse(readFileSync(fixture, 'utf8'))
  if (phase === 'recover-planner') {
    const row = receipt(answer.taskId, answer.answerId)
    assert.ok(row.result)
    assert.equal(row.study_day, '2027-01-04')
    assert.deepEqual(results(answer.taskId).map(({ day, answered, answered_new }) => [day, answered, answered_new]), [['2027-01-04', 1, 1]])
    assert.equal(data.prepare('SELECT id FROM mistakes WHERE id=?').get(mistakeId), undefined)
    assert.equal(data.prepare("SELECT day FROM completion_events WHERE kind='study' AND item_id=?").get(answer.taskId).day, '2027-01-04')
    const task = (await call('study_task_list')).tasks.find(({ id }) => id === answer.taskId)
    assert.equal(task.state, 'doing')
    assert.equal(task.answeredToday, 0)
    assert.equal((await call('study_answer', answer)).answeredDay, '2027-01-04')
    await assert.rejects(call('study_answer', { ...answer, verdict: 'incorrect' }), /already used/)
    assert.equal(score(answer.itemId), 10)
    assert.equal(results(answer.taskId)[0].answered, 1)
    console.log('Restart reconciles mastery, mistake and completion exactly once on the original study day')
  } else if (phase === 'knowledge-failure') {
    chmodSync(book, 0o666)
    const db = new DatabaseSync(book)
    db.exec(`INSERT INTO cards VALUES ('card-two','Second term','Second definition',0,4,NULL);
      CREATE TRIGGER test_knowledge_failure BEFORE INSERT ON lp_native_answer_events
        BEGIN SELECT RAISE(ABORT, 'simulated knowledge write failure'); END;`)
    db.close()
    const question = (await call('study_next_questions', { taskId: answer.taskId, count: 1 })).questions[0]
    const failed = { taskId: answer.taskId, itemId: question.itemId, verdict: 'correct', answerId: question.answerId }
    writeFileSync(fixture, JSON.stringify({ answer, mistakeId, second: failed }))
    await assert.rejects(call('study_answer', failed), /simulated knowledge write failure/)
    assert.equal(score(failed.itemId), 4)
    assert.equal(receipt(failed.taskId, failed.answerId).result, null)
    console.log('Failing to persist the knowledge event rolls back mastery and leaves no increment to recover')
  } else if (phase === 'recover-knowledge') {
    assert.equal(receipt(second.taskId, second.answerId), undefined)
    assert.equal(score(second.itemId), 4)
    assert.equal(results(second.taskId).length, 1)
    chmodSync(book, 0o666)
    const db = new DatabaseSync(book)
    db.exec('DROP TRIGGER test_knowledge_failure')
    db.close()
    const firstResult = await call('study_answer', second)
    assert.deepEqual(await call('study_answer', second), firstResult)
    assert.equal(firstResult.answeredDay, '2027-01-05')
    assert.equal(score(second.itemId), 5)
    assert.deepEqual(results(second.taskId).map(({ day, answered }) => [day, answered]), [['2027-01-04', 1], ['2027-01-05', 1]])
    console.log('Restart discards the uncommitted intent and retry with the same identifier succeeds once')
    clock = new RealDate(2027, 0, 6, 3, 59).getTime()
    const taskId = second.taskId
    await call('study_set_day_target', { taskId, newTarget: 1, reviewTarget: 2 })
    const [q] = (await call('study_next_questions', { taskId, itemIds: [second.itemId] })).questions
    const third = { taskId, itemId: q.itemId, answerId: q.answerId }
    await call('study_answer', { ...third, action: 'submit', response: 'fixture' })
    clock += 120000
    data.prepare("UPDATE study_tasks SET grading='strict' WHERE id=?").run(taskId)
    const resumed = await call('study_answer', { ...third, action: 'resumeSubmission' })
    assert.equal(resumed.submittedDay, '2027-01-05')
    assert.equal(resumed.grading, 'neutral')
    await assert.rejects(call('study_answer', { ...third, action: 'confirm', temporaryGrading: 'lenient' }), /fixed/)
    const grade = await call('study_answer', { ...third, action: 'grade', verdict: 'partial' })
    assert.equal(grade.answeredDay, '2027-01-05')
    assert.equal(grade.targetReview, 2)
    assert.equal(grade.correct, null)
    assert.equal(grade.finishedToday, false)
    assert.equal(grade.credited, false)
    assert.deepEqual(results(taskId).map(({ day, answered }) => [day, answered]), [['2027-01-04', 1], ['2027-01-05', 2]])
    const mistake = { ...third, question: 'Second term' }
    const original = await call('study_mistake_add', mistake)
    assert.equal((await call('study_mistake_add', mistake)).id, original.id)
    await assert.rejects(call('study_mistake_add', { ...mistake, itemId: 'different' }), /belong/)
    await assert.rejects(call('study_mistake_add', { ...mistake, answerId: 'missing' }), /graded/)
    console.log('A submission at 03:59 keeps its day, grading and goals when marked at 04:01')
  }
}
data.close()
process.exit(0)
