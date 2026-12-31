import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { gradingDecision, present, lookupAttempt, updateAttempt, settle, countsForGoal } from '../src/host/study-attempts.mjs'
import { studyDayInZone } from '../src/host/study-workspace-protocol.mjs'
import { scoreKnowledgeAnswer, selectKnowledgeQuestions } from '../src/host/study-knowledge.mjs'

for (const [policy, expected] of Object.entries({
  strict: [true, null, false, false, false, false],
  neutral: [true, true, null, false, false, null],
  lenient: [true, true, true, true, null, true],
  'custom:-+0+0': [true, false, true, null, true, null],
})) {
  for (let level = 0; level < 5; ++level) {
    assert.equal(gradingDecision('correct', level, policy), expected[level])
    assert.equal(gradingDecision('incorrect', level, policy), false)
    const outcomes = [false, null, true]
    assert.equal(gradingDecision('partial', level, policy),
      outcomes[Math.min(outcomes.indexOf(expected[level]), outcomes.indexOf(expected[5]))])
  }
}
assert.throws(() => gradingDecision('correct', 5, 'strict'))
assert.throws(() => gradingDecision('correct', 1, 'custom:----'))
const db = new DatabaseSync(':memory:')
db.exec(`CREATE TABLE cards(id TEXT PRIMARY KEY, front TEXT, back TEXT, extra TEXT, proficiency INTEGER, learned INTEGER, updated_at TEXT);
 INSERT INTO cards VALUES ('1','prompt','secret','explanation',4,0,NULL),('2','second','hidden','other',4,0,NULL)`)
const before = studyDayInZone(new Date('2026-12-22T19:59:59Z'), 'Asia/Shanghai')
const after = studyDayInZone(new Date('2026-12-22T20:00:00Z'), 'Asia/Shanghai')
assert.equal(before, '2026-12-22')
assert.equal(after, '2026-12-23')
const ask = (day, mode) => present(db, selectKnowledgeQuestions(db, { grading: 'neutral', itemIds: ['1','2'] }), day, mode)
const original = ask(before)
assert.equal(original.confirmGrading, true)
const [one, two] = original.questions
const act = (q, day, args) => updateAttempt(db, lookupAttempt(db, q.itemId, q.answerId, day), day, args, 'neutral', { answer: 'secret' })
act(one, before, { action: 'confirm', temporaryGrading: 'strict' })
assert.equal(ask(before).confirmGrading, false)
assert.equal(ask(before, 'always').confirmGrading, true)
assert.equal(ask(before, 'never').confirmGrading, false)
for (const hintLevel of [2,1]) act(one, before, { action: 'hint', hintLevel, hint: 'hint text' })
const resumed = ask(before).questions[0]
assert.equal(resumed.answerId, one.answerId)
assert.equal(resumed.hintLevel, 2)
assert.equal(act(one, before, { action: 'previousHint' }).history.length, 2)
assert.deepEqual(one.options, resumed.options)
for (const key of ['answer','extra','hint','response']) assert.ok(!(key in resumed))
assert.throws(() => act(one, before, { action: 'restart' }))
assert.throws(() => act(one, before, { action: 'resumeSubmission' }))
assert.equal(ask(after).questions[0].canRestart, true)
const restart = { ...one, ...act(one, after, { action: 'restart' }) }
assert.notEqual(restart.answerId, one.answerId)
assert.equal(restart.hintLevel, 0)
assert.throws(() => lookupAttempt(db, '1', one.answerId, after))
assert.throws(() => lookupAttempt(db, '2', restart.answerId, after))
assert.equal(act(restart, after, { action: 'submit', response: 'learner response' }).answer, 'secret')
assert.equal(ask(after).questions[0].hasResponse, true)
assert.equal(act(restart, after, { action: 'resumeSubmission' }).response, 'learner response')
const grade = (q, input = {}) => settle(db, lookupAttempt(db, q.itemId, q.answerId, after), after, input, 'neutral',
  (policy, level) => scoreKnowledgeAnswer(db, q.itemId, 'correct', policy, new Date(), level))
const first = grade(restart)
assert.ok(first.credited && first.recoveredIndependent && first.isNew)
assert.deepEqual(grade(restart), first)
assert.equal(db.prepare("SELECT proficiency FROM cards WHERE id='1'").get().proficiency, 5)
const repeat = grade(ask(after).questions[0])
assert.equal(repeat.credited, false)
assert.equal(repeat.recoveredIndependent, false)
act(two, after, { action: 'confirm', temporaryGrading: 'strict' })
act(two, after, { action: 'hint', hintLevel: 2, hint: 'a key step' })
assert.throws(() => act(two, after, { action: 'restart' }))
const assisted = grade(two, { hintLevel: 0 })
assert.equal(assisted.hintLevel, 2)
assert.equal(assisted.correct, false)
assert.equal(assisted.credited, false)
assert.equal(ask(after).questions[1].hintLevel, 2)
assert.equal(db.prepare("SELECT learned FROM cards WHERE id='2'").get().learned, 0)
assert.equal(countsForGoal({ correct: false }), false)
assert.equal(countsForGoal({ correct: null }), false)
assert.equal(countsForGoal({ correct: true, verdict: 'partial' }), false)
assert.equal(countsForGoal({ correct: true, credited: true, hintLevel: 1 }), false)
assert.equal(countsForGoal({ correct: true }), true)
db.exec("INSERT INTO cards VALUES ('3','fresh','answer','note',9,1,NULL)")
const next = selectKnowledgeQuestions(db, { take: 1, wantNew: 0, wantReview: 1, day: after })
assert.equal(next.questions[0].itemId, '3', 'an uncredited item takes priority over a weaker item counted today')
const safe = present(db, { questions: [{ itemId: '3', prompt: 'practice', options: [
  { text: 'option', correct: true, reason: 'private' }, 'other' ], solution: 'private', sources: [{ title: 'source', answer: 'private' }] }] }, after)
assert.deepEqual(safe.questions[0].options, ['option', 'other'])
assert.doesNotMatch(JSON.stringify(safe), /private/)
assert.equal(present(db, { questions: [] }, after, 'always').confirmGrading, false)
db.close()
console.log('Grading, 04:00 restart, pending hints, submission handoff and retry tests passed')
