import { lookupAttempt, settle, submissionTime } from './study-attempts.mjs'
import { scoreKnowledgeAnswer } from './study-knowledge.mjs'

const JOURNAL = 'lp_native_answer_events'
const TOKEN = /^[a-zA-Z0-9_-]{1,80}$/

function knowledgeTransaction(conn, operation) {
  conn.exec('BEGIN IMMEDIATE')
  try {
    const result = operation()
    conn.exec('COMMIT')
    return result
  } catch (error) {
    try { conn.exec('ROLLBACK') } catch { /* The next recovery checks the durable event. */ }
    throw error
  }
}

// The workspace commits a score and its event together. An intent recorded in
// the planner beforehand tells a restarted host exactly which file to recover.
// Applying the event and completing its receipt is one planner transaction.
export function createNativeStudyAnswers(db, { write, findTask, withKnowledge, applyScore, targetForDay }) {
  db.exec(`CREATE TABLE IF NOT EXISTS native_study_answer_receipts (
    task_id TEXT NOT NULL REFERENCES study_tasks(id) ON DELETE CASCADE,
    answer_id TEXT NOT NULL,
    workspace_path TEXT,
    item_id TEXT NOT NULL,
    verdict TEXT NOT NULL,
    answered_at TEXT NOT NULL,
    study_day TEXT NOT NULL,
    target_new INTEGER NOT NULL,
    target_review INTEGER NOT NULL,
    result TEXT,
    PRIMARY KEY (task_id, answer_id)
  );
  CREATE INDEX IF NOT EXISTS native_study_answer_pending ON native_study_answer_receipts(task_id, answered_at)
    WHERE result IS NULL;`)

  const read = db.prepare('SELECT * FROM native_study_answer_receipts WHERE task_id=? AND answer_id=?')
  const pending = db.prepare('SELECT * FROM native_study_answer_receipts WHERE task_id=? AND result IS NULL ORDER BY answered_at,rowid')
  const allPending = db.prepare('SELECT DISTINCT task_id FROM native_study_answer_receipts WHERE result IS NULL ORDER BY task_id')
  const insert = db.prepare(`INSERT INTO native_study_answer_receipts
    (task_id,answer_id,workspace_path,item_id,verdict,answered_at,study_day,target_new,target_review)
    VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(task_id,answer_id) DO NOTHING`)
  const complete = db.prepare(`UPDATE native_study_answer_receipts
    SET result=?, workspace_path=NULL, answered_at=?, study_day=?, target_new=?, target_review=? WHERE task_id=? AND answer_id=?`)
  const cancel = db.prepare('DELETE FROM native_study_answer_receipts WHERE task_id=? AND answer_id=? AND result IS NULL')
  const reported = new Set()

  function workspaceEvent(conn, receipt) {
    if (!conn.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(JOURNAL)) return null
    const row = conn.prepare(`SELECT item_id, verdict, payload FROM ${JOURNAL} WHERE task_id=? AND answer_id=?`)
      .get(receipt.task_id, receipt.answer_id)
    if (!row) return null
    const event = JSON.parse(row.payload)
    const score = event?.score
    if (row.item_id !== receipt.item_id || row.verdict !== receipt.verdict ||
        !score || String(score.itemId) !== receipt.item_id || score.verdict !== receipt.verdict ||
        typeof score.isNew !== 'boolean' || typeof score.mastered !== 'boolean' ||
        ![true, false, null].includes(score.correct) || !Number.isInteger(score.poolNew) || !Number.isInteger(score.poolReview) ||
        !Number.isFinite(Date.parse(event.answeredAt)) || !/^\d{4}-\d{2}-\d{2}$/.test(event.studyDay) ||
        !Number.isInteger(event.targetNew) || !Number.isInteger(event.targetReview)) {
      throw new Error('学习答题记录无法核对，请保留原学习目录 / Invalid native study answer journal')
    }
    return event
  }

  function apply(task, receipt, event, now) {
    return write(() => {
      const saved = read.get(task.id, receipt.answer_id)
      if (!saved) throw new Error('答题记录不存在 / Answer receipt not found')
      if (saved.result !== null) return JSON.parse(saved.result)
      const result = applyScore(task, {
        ...saved, answered_at: event.answeredAt, study_day: event.studyDay,
        target_new: event.targetNew, target_review: event.targetReview,
      }, event.score, now)
      complete.run(JSON.stringify(result), event.answeredAt, event.studyDay, event.targetNew, event.targetReview, task.id, saved.answer_id)
      return result
    })
  }

  function recoverTask(task, now) {
    for (const receipt of pending.all(task.id)) {
      const original = { ...task, workspace_path: receipt.workspace_path }
      let event
      let originalError
      try {
        event = withKnowledge(original, (conn) => workspaceEvent(conn, receipt))
      } catch (error) {
        originalError = error
      }
      if (!event && original.workspace_path !== task.workspace_path) {
        // A renamed folder may contain the original journal. A different file
        // without that event cannot prove that the first transaction rolled back.
        event = withKnowledge(task, (conn) => workspaceEvent(conn, receipt))
      }
      if (!event) {
        if (originalError) throw originalError
        // Hold the same workspace lock as grading while retiring an intent.
        // Another host may have written the event since our first read.
        event = withKnowledge(original, (conn) => knowledgeTransaction(conn, () => {
          const committed = workspaceEvent(conn, receipt)
          if (!committed) cancel.run(task.id, receipt.answer_id)
          return committed
        }))
      }
      if (event) apply(task, receipt, event, now)
    }
    reported.delete(task.id)
  }

  return {
    transact(task, operation) {
      return withKnowledge(task, (conn) => knowledgeTransaction(conn, () => operation(conn)))
    },
    recover(now) {
      for (const { task_id } of allPending.all()) {
        const task = findTask(task_id)
        if (!task) continue
        try {
          recoverTask(task, now)
        } catch (error) {
          if (!reported.has(task_id)) {
            reported.add(task_id)
            console.warn('[life-planner] study answer recovery pending', error?.code || error?.name || '')
          }
        }
      }
    },
    recoverTask,
    record(task, itemId, verdict, token, now, day, target, allowNew, input = {}) {
      if (!['correct', 'incorrect', 'partial'].includes(verdict)) throw new Error('invalid answer verdict')
      if (token !== undefined && (typeof token !== 'string' || !TOKEN.test(token))) throw new Error('invalid answerId')
      const answerId = token ?? this.transact(task, conn => lookupAttempt(conn, itemId, null, day).id)
      const id = String(itemId)
      const getReceipt = () => {
        const row = read.get(task.id, answerId)
        if (row && (row.item_id !== id || row.verdict !== verdict)) {
          throw new Error('该答题编号已用于另一条答案 / answerId already used for a different answer')
        }
        return row
      }
      const existing = getReceipt()
      if (existing?.result != null) return JSON.parse(existing.result)
      recoverTask(task, now)
      const recovered = getReceipt()
      if (recovered?.result != null) return JSON.parse(recovered.result)
      if (!allowNew) throw new Error('学习任务还在未来安排，不能记录新答案')
      const replay = this.transact(task, conn => {
        const row = lookupAttempt(conn, id, answerId, day)
        if (!row.result) return null
        // A detached external round was already imported during handoff.
        if (!conn.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(JOURNAL) ||
            !conn.prepare(`SELECT 1 FROM ${JOURNAL} WHERE task_id=? AND answer_id=?`).get(task.id, answerId)) {
          return JSON.parse(row.result)
        }
        return null
      })
      if (replay) return replay
      const remember = () => insert.run(task.id, answerId, task.workspace_path, id, verdict, now.toISOString(), day, target.newTarget, target.reviewTarget)
      remember()
      const event = withKnowledge(task, (conn) => knowledgeTransaction(conn, () => {
        if (!getReceipt()) remember()
        const receipt = getReceipt()
        conn.exec(`CREATE TABLE IF NOT EXISTS ${JOURNAL} (
          task_id TEXT NOT NULL, answer_id TEXT NOT NULL, item_id TEXT NOT NULL, verdict TEXT NOT NULL, payload TEXT NOT NULL,
          PRIMARY KEY (task_id, answer_id)
        )`)
        // A workspace file can outlive a planner backup. Reuse the original
        // event and its date if that backup does not contain this receipt.
        const prior = workspaceEvent(conn, receipt)
        if (prior) return prior
        const attempt = lookupAttempt(conn, id, answerId, receipt.study_day)
        if (attempt.result) throw new Error('Attempt was already settled by another workspace')
        const submitted = submissionTime(attempt, receipt.study_day, receipt.answered_at)
        const goal = submitted.day === receipt.study_day ? null : targetForDay(task, submitted.day)
        const result = {
          score: settle(conn, attempt, submitted.day, input, task.grading,
            (policy, level) => scoreKnowledgeAnswer(conn, id, verdict, policy, new Date(submitted.at), level)),
          answeredAt: submitted.at, studyDay: submitted.day,
          targetNew: goal?.newTarget ?? receipt.target_new, targetReview: goal?.reviewTarget ?? receipt.target_review,
        }
        conn.prepare(`INSERT INTO ${JOURNAL} VALUES (?,?,?,?,?)`).run(task.id, answerId, id, verdict, JSON.stringify(result))
        return result
      }))
      return apply(task, getReceipt(), event, now)
    },
  }
}
