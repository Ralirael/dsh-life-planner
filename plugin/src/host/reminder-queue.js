const MAX_ATTEMPTS = 3
const LIFETIME = 24 * 60 * 60 * 1000

// Both delivery paths consult the live task. A reminder is a snapshot and
// must never be shown after its task moves to an incompatible state.
const ELIGIBLE = `FROM notifications n JOIN items i ON i.id=n.item_id
  WHERE i.deleted_at IS NULL AND i.archived_at IS NULL AND i.completed_at IS NULL
    AND (CASE WHEN n.kind='study' THEN EXISTS (
      SELECT 1 FROM study_tasks s WHERE s.item_id=i.id AND s.scheduled=0
    ) ELSE n.due_at IS i.due_at AND (i.start_at IS NULL OR i.start_at<=?) END)`

export function createReminderQueue(db, { readSettings, send, newId }) {
  let sending = null
  let closed = false
  const bounds = (now) => [new Date(now.getTime() - LIFETIME).toISOString(), now.toISOString()]
  const enabled = () => readSettings().systemNotify !== false
  const sendable = db.prepare(`SELECT n.*,i.title AS current_title ${ELIGIBLE}
    AND n.created_at>=? AND n.host_notified=0 AND n.host_attempts<?
    ORDER BY (n.kind='study') DESC, n.host_attempts, n.created_at LIMIT 1`)
  const waiting = db.prepare(`SELECT 1 ${ELIGIBLE} AND n.item_id=? AND n.kind IS NOT 'study'
    AND n.delivered_at IS NULL AND n.host_notified=0 AND n.host_attempts<? AND n.created_at>=? LIMIT 1`)
  const insert = db.prepare(`INSERT INTO notifications
    (id,item_id,title,due_at,kind,priority,created_at) VALUES (?,?,?,?,?,?,?)`)
  const superseded = db.prepare(`DELETE FROM notifications WHERE item_id=? AND kind IS NOT 'study'
    AND host_notified=0 AND (host_attempts>=? OR (delivered_at IS NULL AND created_at<?))`)
  const pending = db.prepare(`SELECT n.*,i.title AS current_title ${ELIGIBLE}
    AND (n.delivered_at IS NULL OR (? AND n.host_notified=0 AND n.host_attempts>=? AND n.created_at>=?))
    ORDER BY n.created_at DESC LIMIT 50`)
  const forget = db.prepare('DELETE FROM notifications WHERE item_id=? AND (delivered_at IS NULL OR host_notified=0)')
  const acknowledged = db.prepare('UPDATE notifications SET delivered_at=? WHERE id=?')
  const sent = db.prepare('UPDATE notifications SET host_notified=1 WHERE id=?')
  const attempt = db.prepare('UPDATE notifications SET host_attempts=host_attempts+1 WHERE id=?')

  return {
    waiting(id, now) {
      const [after, at] = bounds(now)
      return Boolean(waiting.get(at, id, MAX_ATTEMPTS, after))
    },
    enqueue(item, now, kind) {
      if (kind !== 'study') superseded.run(item.id, MAX_ATTEMPTS, bounds(now)[0])
      insert.run(newId('note'), item.id, item.title, item.dueAt || null, kind, item.priority ?? null, now.toISOString())
    },
    async deliver(now) {
      if (!send || closed || sending || !enabled()) return
      const [after, at] = bounds(now)
      const row = sendable.get(at, after, MAX_ATTEMPTS)
      if (!row) return
      sending = row.id
      attempt.run(row.id)
      const title = row.kind === 'study' ? '学习任务开始' : row.kind === 'long' ? '长期计划提醒' : '近期任务提醒'
      const detail = [row.current_title, row.due_at && new Date(row.due_at).toLocaleString(),
        row.priority != null && `P${row.priority}`].filter(Boolean).join(' · ')
      try {
        if ((await send(title, detail)).sent && !closed) sent.run(row.id)
      } catch (error) {
        console.error('[life-planner] system notification failed', error)
      } finally {
        sending = null
      }
    },
    pending(now = new Date()) {
      const system = enabled()
      const [after, at] = bounds(now)
      return pending.all(at, Number(system), MAX_ATTEMPTS, after).map((row) => ({
        id: row.id, itemId: row.item_id, title: row.current_title, dueAt: row.due_at,
        kind: row.kind || (row.due_at ? 'short' : 'long'), priority: row.priority,
        hostNotified: Boolean(row.host_notified), inAppPending: !row.delivered_at,
        browserFallback: system && row.created_at >= after && !row.host_notified && row.host_attempts >= MAX_ATTEMPTS && sending !== row.id,
        createdAt: row.created_at,
      }))
    },
    acknowledge(ids, at) {
      for (const id of ids || []) acknowledged.run(at, id)
    },
    acknowledgeSystem(id) {
      db.prepare('UPDATE notifications SET host_notified=1 WHERE id=? AND host_attempts>=?').run(id, MAX_ATTEMPTS)
    },
    forget(id) { forget.run(id) },
    close() { closed = true },
  }
}
