import { randomUUID } from 'node:crypto'
import { sourceDetails } from './study-workspace-protocol.mjs'

// Rules in order: L1, L2, L3, L4, partial. The lowest outcome wins.
export const presets = { lenient: '+++0+', neutral: '+0--0', strict: '0----' }
export function validPolicy(value) {
  return typeof value === 'string' && (Object.hasOwn(presets, value) || /^custom:[+0-]{5}$/.test(value))
}
export function gradingDecision(verdict, level, policy) {
  if (!validPolicy(policy) || !Number.isInteger(level) || level < 0 || level > 4 ||
      !['correct', 'partial', 'incorrect'].includes(verdict)) throw new Error('Invalid grading input')
  const rules = presets[policy] ?? policy.slice(7)
  const outcomes = [level ? rules[level - 1] : '+', verdict === 'partial' ? rules[4] : verdict === 'correct' ? '+' : '-']
  return outcomes.includes('-') ? false : outcomes.includes('0') ? null : true
}

// Call only inside the knowledge database write transaction. The workspace
// travels with the course, including when the managing application changes.
function init(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS lp_attempts (
    id TEXT PRIMARY KEY, item TEXT NOT NULL, day TEXT NOT NULL,
    level INTEGER NOT NULL DEFAULT 0, hint TEXT, response TEXT, policy TEXT, options TEXT, started TEXT,
    result TEXT, closed INTEGER NOT NULL DEFAULT 0, submitted_at TEXT);
    CREATE UNIQUE INDEX IF NOT EXISTS lp_attempt_open ON lp_attempts(item) WHERE closed=0;
    CREATE INDEX IF NOT EXISTS lp_attempt_history ON lp_attempts(item,day);
    CREATE TABLE IF NOT EXISTS lp_hint_log (
      attempt TEXT NOT NULL, day TEXT NOT NULL, level INTEGER NOT NULL, hint TEXT NOT NULL,
      UNIQUE(attempt,day,level,hint));
    CREATE TABLE IF NOT EXISTS lp_policy_ack (policy TEXT PRIMARY KEY)`)
  if (!db.prepare('PRAGMA table_info(lp_attempts)').all().some(c => c.name === 'submitted_at'))
    db.exec('ALTER TABLE lp_attempts ADD COLUMN submitted_at TEXT')
}

export function pendingItems(db, limit, day) {
  init(db)
  return db.prepare(`SELECT item FROM lp_attempts WHERE closed=0 AND (response IS NOT NULL OR level>0 OR day=?)
    ORDER BY response IS NOT NULL DESC, level DESC, rowid LIMIT ?`).all(day, limit).map(row => row.item)
}

function open(db, item, day, restart = false) {
  const row = db.prepare('SELECT * FROM lp_attempts WHERE item=? AND closed=0').get(item)
  if (row && !restart) return row
  if (row) db.prepare('UPDATE lp_attempts SET closed=1 WHERE id=?').run(row.id)
  const earlier = db.prepare('SELECT level,hint FROM lp_attempts WHERE item=? AND day=? ORDER BY level DESC,rowid DESC LIMIT 1').get(item, day)
  const id = randomUUID()
  db.prepare('INSERT INTO lp_attempts(id,item,started,day,level,hint) VALUES(?,?,?,?,?,?)')
    .run(id, item, day, day, earlier?.level ?? 0, earlier?.hint ?? null)
  return db.prepare('SELECT * FROM lp_attempts WHERE id=?').get(id)
}

function visible(row, day) {
  return { answerId: row.id, hintLevel: row.level, startedDay: row.started, canRestart: row.day < day && !row.response,
    hasResponse: Boolean(row.response), temporaryGrading: !row.response && row.policy || undefined,
    ...(row.response ? { submittedDay: row.day, submittedGrading: row.policy } : {}) }
}

// A continuing attempt can span more than one study day. Moving its current
// day must not erase the earlier hints when calculating recovery.
function priorHelp(db, item, day) {
  return db.prepare(`SELECT count(*) AS n, max(day) AS latest FROM (
    SELECT day FROM lp_attempts WHERE item=? AND day<? AND level>0
    UNION SELECT h.day FROM lp_attempts a JOIN lp_hint_log h ON h.attempt=a.id WHERE a.item=? AND h.day<?
  )`).get(item, day, item, day)
}

function optionText(option) {
  if (typeof option === 'string' || typeof option === 'number') return String(option)
  const label = option?.text ?? option?.label ?? option?.content ?? option?.value
  return typeof label === 'string' || typeof label === 'number' ? String(label) : ''
}

export function present(db, result, day, ask = 'first') {
  init(db)
  const policy = validPolicy(result.grading) ? result.grading : 'neutral'
  const presented = { ...result, grading: policy, studyDay: day, resetsAt: '04:00',
    rules: presets[policy] ?? policy.slice(7),
    confirmGrading: ask === 'always' || (ask === 'first' && !db.prepare('SELECT 1 FROM lp_policy_ack WHERE policy=?').get(policy)),
    questions: result.questions.map(q => {
      const item = String(q.itemId)
      const previous = db.prepare('SELECT id FROM lp_attempts WHERE item=? AND closed=0').get(item)
      const assistedDays = priorHelp(db, item, day).n
      const row = open(db, item, day)
      const options = (row.options ? JSON.parse(row.options) : q.options ?? []).map(optionText)
      if (!row.options) db.prepare('UPDATE lp_attempts SET options=? WHERE id=?').run(JSON.stringify(options), row.id)
      return { itemId: q.itemId, prompt: q.prompt, source: q.source, sources: sourceDetails(q.sources),
        isNew: q.isNew, assistedDays, options, ...visible(row, day), resumed: Boolean(previous) }
    }) }
  if (!presented.questions.some(q => !q.hasResponse)) presented.confirmGrading = false
  return presented
}

export function lookupAttempt(db, itemId, token, day) {
  init(db)
  const item = String(itemId)
  const row = token == null
    ? db.prepare('SELECT * FROM lp_attempts WHERE item=? ORDER BY rowid DESC LIMIT 1').get(item)
    : db.prepare('SELECT * FROM lp_attempts WHERE id=? AND item=?').get(token, item)
  if (token != null && !row) throw new Error('Invalid answerId for this item. Resume the question first.')
  if (row?.closed && !row.result) throw new Error('Attempt replaced. Resume the question first.')
  return row ?? open(db, item, day)
}

export function updateAttempt(db, row, day, input, policy, reference, now = new Date()) {
  if (row.closed) throw new Error('Attempt already settled')
  const { action, hintLevel, hint, response, temporaryGrading } = input
  if (action === 'restart') {
    if (row.day >= day || row.response) throw new Error('同一学习日无法清除提示，凌晨 04:00 后可重新独立尝试')
    const replacement = open(db, row.item, day, true)
    db.prepare('UPDATE lp_attempts SET options=? WHERE id=?').run(row.options, replacement.id)
    return visible(replacement, day)
  }
  if (action === 'confirm') {
    if (row.response) throw new Error('Grading is fixed once the answer is submitted')
    if (temporaryGrading != null && !validPolicy(temporaryGrading)) throw new Error('Invalid grading policy')
    db.prepare('INSERT OR IGNORE INTO lp_policy_ack VALUES(?)').run(policy)
    db.prepare('UPDATE lp_attempts SET policy=? WHERE id=?').run(temporaryGrading ?? null, row.id)
    return { grading: temporaryGrading ?? policy }
  }
  if (action === 'previousHint') {
    const history = db.prepare(`SELECT h.day,h.level,h.hint FROM lp_hint_log h
      JOIN lp_attempts a ON a.id=h.attempt WHERE a.item=? AND (a.id=? OR h.day=?)
      ORDER BY h.rowid`).all(row.item, row.id, row.day)
    return { hint: row.hint, hintLevel: row.level, history }
  }
  if (action === 'resumeSubmission') {
    if (!row.response) throw new Error('No submitted response')
    if (!reference) throw new Error('Question no longer available')
    return { response: row.response, answer: reference.answer, extra: reference.extra, hintLevel: row.level,
      submittedDay: row.day, grading: row.policy || policy }
  }
  if (action === 'hint') {
    if (row.response) throw new Error('Grade the submitted answer before giving feedback')
    if (!Number.isInteger(hintLevel) || hintLevel < 1 || hintLevel > 4 || typeof hint !== 'string' || !hint.trim() || hint.length > 4000)
      throw new Error('Provide hintLevel 1–4 and hint text')
    db.prepare('INSERT OR IGNORE INTO lp_hint_log VALUES(?,?,?,?)').run(row.id, day, hintLevel, hint)
    db.prepare('UPDATE lp_attempts SET level=max(level,?),hint=?,day=? WHERE id=?').run(hintLevel, hint, day, row.id)
    return { hintLevel: Math.max(row.level, hintLevel) }
  }
  if (action !== 'submit' || typeof response !== 'string' || !response.trim() || response.length > 16000)
    throw new Error('Submit the learner response before requesting the reference')
  if (row.response && row.response !== response) throw new Error('Response already submitted')
  if (!reference) throw new Error('Question no longer available')
  const grading = row.policy || policy
  if (!row.response) {
    db.prepare('UPDATE lp_attempts SET response=?, submitted_at=?, day=?, policy=? WHERE id=?')
      .run(response, now.toISOString(), day, grading, row.id)
  }
  return { answer: reference.answer, extra: reference.extra, hintLevel: row.level, grading, submittedDay: row.response ? row.day : day }
}

// Legacy one-step grades have no submission timestamp. Keep their event day.
export function submissionTime(row, day, at) {
  return row.submitted_at ? { day: row.day, at: row.submitted_at } : { day, at }
}

export function countsForGoal(score) {
  if (score.correct !== true || (score.hintLevel ?? 0) !== 0) return false
  if (score.verdict != null && score.verdict !== 'correct') return false
  return score.credited == null || score.credited === true
}

export function settle(db, row, day, input, policy, score) {
  const current = db.prepare('SELECT * FROM lp_attempts WHERE id=?').get(row.id)
  if (current?.result) return JSON.parse(current.result)
  if (!current || current.closed) throw new Error('Attempt no longer active')
  row = current
  day = submissionTime(row, day).day
  const level = input.hintLevel ?? 0
  if (!Number.isInteger(level) || level < 0 || level > 4) throw new Error('Invalid hintLevel')
  const hintLevel = Math.max(row.level, level)
  if (input.action === 'grade' && !row.response) throw new Error('Submit the learner response before grading')
  const grading = row.policy || policy
  const previous = db.prepare('SELECT result FROM lp_attempts WHERE item=? AND day=? AND result IS NOT NULL ORDER BY rowid DESC LIMIT 1').get(row.item, day)
  const result = score(grading, hintLevel)
  const prior = previous && JSON.parse(previous.result)
  result.hintLevel = hintLevel
  result.answerId = row.id
  result.answeredDay = day
  result.credited = !prior?.alreadyCounted && result.verdict === 'correct' && hintLevel === 0
  result.alreadyCounted = Boolean(prior?.alreadyCounted || result.credited)
  const assisted = result.credited && priorHelp(db, row.item, day).latest
  result.recoveredIndependent = Boolean(assisted && !db.prepare(`SELECT 1 FROM lp_attempts
    WHERE item=? AND day>? AND day<? AND json_extract(result,'$.credited')=1 LIMIT 1`).get(row.item, assisted, day))
  db.prepare('UPDATE lp_attempts SET closed=1,level=?,day=?,result=? WHERE id=?')
    .run(hintLevel, day, JSON.stringify(result), row.id)
  return result
}
