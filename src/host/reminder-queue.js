const MAX_ATTEMPTS = 3
const LIFETIME = 24 * 60 * 60 * 1000
const DELIVERY_LEASE = 60 * 1000

export const isPeriodicReminder = (rule) => ['daily', 'weekly', 'monthly'].includes(rule?.freq)

// Find the latest scheduled time so a closed app only catches up once.
export function latestPeriodicReminder(item, now) {
  const { freq, interval, monthDay } = item.recurrence
  const anchor = new Date(item.startAt || item.dueAt || item.createdAt)
  if (!item.startAt && !item.dueAt) anchor.setHours(19, 30, 0, 0)
  if (!Number.isFinite(anchor.getTime()) || anchor > now) return null

  const configuredInterval = Math.trunc(Number(interval))
  const step = Number.isSafeInteger(configuredInterval) && configuredInterval > 0 ? configuredInterval : 1
  if (freq === 'monthly') {
    const months = (now.getFullYear() - anchor.getFullYear()) * 12 + now.getMonth() - anchor.getMonth()
    const date = Math.min(31, Math.max(1, Math.trunc(Number(monthDay)) || anchor.getDate()))
    const atMonth = (offset) => {
      const at = new Date(anchor)
      at.setMonth(anchor.getMonth() + offset + 1, 0)
      at.setDate(Math.min(date, at.getDate()))
      return at
    }
    const offset = Math.floor(months / step) * step
    const current = atMonth(offset)
    const latest = current > now ? atMonth(offset - step) : current
    return latest >= anchor ? latest.getTime() : null
  }

  // Calendar days keep the same local time across daylight-saving changes.
  const day = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / LIFETIME
  const period = freq === 'weekly' ? 7 * step : step
  const offset = Math.floor((day(now) - day(anchor)) / period) * period
  const atDay = (days) => {
    const at = new Date(anchor)
    at.setDate(anchor.getDate() + days)
    return at
  }
  const current = atDay(offset)
  const latest = current > now ? atDay(offset - period) : current
  return latest >= anchor ? latest.getTime() : null
}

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
  const panelEnabled = () => readSettings().panelNotify !== false
  const sendable = db.prepare(`SELECT n.*,i.title AS current_title ${ELIGIBLE}
    AND n.created_at>=? AND n.host_notified=0 AND n.host_attempts<? AND n.claim_until<=?
    ORDER BY (n.kind='study') DESC, n.host_attempts, n.created_at LIMIT 1`)
  const waiting = db.prepare(`SELECT 1 ${ELIGIBLE} AND n.item_id=? AND n.kind IS NOT 'study'
    AND n.delivered_at IS NULL AND n.host_notified=0 AND (n.host_attempts<? OR n.claim_until>?) AND n.created_at>=? LIMIT 1`)
  const insert = db.prepare(`INSERT INTO notifications
    (id,item_id,title,due_at,kind,priority,created_at,host_notified,delivered_at) VALUES (?,?,?,?,?,?,?,?,?)`)
  const superseded = db.prepare(`DELETE FROM notifications WHERE item_id=? AND kind IS NOT 'study'
    AND host_notified=0 AND claim_until<=? AND (host_attempts>=? OR (delivered_at IS NULL AND created_at<?))`)
  const pending = db.prepare(`SELECT n.*,i.title AS current_title ${ELIGIBLE}
    AND ((? AND n.delivered_at IS NULL) OR (? AND n.host_notified=0 AND n.host_attempts>=? AND n.created_at>=?))
    ORDER BY n.created_at DESC LIMIT 50`)
  const forget = db.prepare('DELETE FROM notifications WHERE item_id=? AND (delivered_at IS NULL OR host_notified=0)')
  const live = db.prepare(`SELECT n.id ${ELIGIBLE} AND n.id=?`)
  const acknowledged = db.prepare('UPDATE notifications SET delivered_at=? WHERE id=? AND delivered_at IS NULL')
  const claimNative = db.prepare(`UPDATE notifications SET claim_until=?,host_attempts=host_attempts+1
    WHERE id=? AND claim_until<=? AND host_notified=0 AND host_attempts<?`)
  const claimBrowser = db.prepare(`UPDATE notifications SET claim_until=?
    WHERE id=? AND claim_until<=? AND host_notified=0 AND host_attempts>=? AND created_at>=?`)
  const finish = db.prepare('UPDATE notifications SET host_notified=?,claim_until=0 WHERE id=? AND claim_until=?')

  return {
    waiting(id, now) {
      const [after, at] = bounds(now)
      return Boolean(waiting.get(at, id, MAX_ATTEMPTS, now.getTime(), after))
    },
    enqueue(item, now, kind) {
      const { systemNotify, panelNotify } = readSettings()
      if (systemNotify === false && panelNotify === false) return
      if (kind !== 'study') superseded.run(item.id, now.getTime(), MAX_ATTEMPTS, bounds(now)[0])
      const at = now.toISOString()
      insert.run(newId('note'), item.id, item.title, item.dueAt || null, kind, item.priority ?? null, at,
        Number(systemNotify === false), panelNotify === false ? at : null)
    },
    // Retire the muted channel only. Re-enabling it must not replay a backlog.
    mutePending(patch, at) {
      if (patch.panelNotify === false) db.prepare('UPDATE notifications SET delivered_at=? WHERE delivered_at IS NULL').run(at)
      if (patch.systemNotify === false) db.prepare('UPDATE notifications SET host_notified=1,claim_until=0 WHERE host_notified=0').run()
    },
    async deliver(now) {
      if (!send || closed || sending || !enabled()) return
      const [after, at] = bounds(now)
      const stamp = now.getTime()
      const row = sendable.get(at, after, MAX_ATTEMPTS, stamp)
      if (!row) return
      const claim = stamp + DELIVERY_LEASE
      if (!claimNative.run(claim, row.id, stamp, MAX_ATTEMPTS).changes) return
      sending = row.id
      const title = row.kind === 'study' ? '学习任务开始' : row.kind === 'long' ? '长期计划提醒' : '近期任务提醒'
      const detail = [row.current_title, row.due_at && new Date(row.due_at).toLocaleString(),
        row.priority != null && `P${row.priority}`].filter(Boolean).join(' · ')
      try {
        const delivered = (await send(title, detail, row.id)).sent
        if (!closed) finish.run(Number(delivered), row.id, claim)
      } catch (error) {
        if (!closed) finish.run(0, row.id, claim)
        console.error('[life-planner] system notification failed', error)
      } finally {
        sending = null
      }
    },
    pending(now = new Date()) {
      const system = enabled()
      const panel = panelEnabled()
      const [after, at] = bounds(now)
      return pending.all(at, Number(panel), Number(system), MAX_ATTEMPTS, after).map((row) => ({
        id: row.id, itemId: row.item_id, title: row.current_title, dueAt: row.due_at,
        kind: row.kind || (row.due_at ? 'short' : 'long'), priority: row.priority,
        hostNotified: Boolean(row.host_notified), inAppPending: panel && !row.delivered_at,
        browserFallback: system && row.created_at >= after && !row.host_notified && row.host_attempts >= MAX_ATTEMPTS && row.claim_until <= now.getTime(),
        createdAt: row.created_at,
      }))
    },
    acknowledge(ids, at) {
      if (!panelEnabled()) return []
      return ids.filter((id) => live.get(at, id) && acknowledged.run(at, id).changes > 0)
    },
    claimSystem(id, now = new Date()) {
      const [after, at] = bounds(now)
      if (!enabled() || !live.get(at, id)) return null
      const stamp = now.getTime()
      const token = stamp + DELIVERY_LEASE
      return claimBrowser.run(token, id, stamp, MAX_ATTEMPTS, after).changes ? token : null
    },
    finishSystem(id, token, delivered) { return finish.run(Number(delivered), id, token).changes > 0 },
    acknowledgeSystem(id) {
      db.prepare('UPDATE notifications SET host_notified=1 WHERE id=? AND host_attempts>=? AND claim_until=0').run(id, MAX_ATTEMPTS)
    },
    forget(id) { forget.run(id) },
    close() { closed = true },
  }
}
