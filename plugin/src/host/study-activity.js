const REPORT_WINDOW = 5 * 60 * 1000
const MAX_SPAN = 45 * 1000
const MAX_BATCH = 32
const EXTERNAL_REPORT_WINDOW = 24 * 60 * 60 * 1000
const EXTERNAL_MAX_SPAN = 2 * 60 * 60 * 1000
export const CHATGPT_STUDY_SESSION = 'life-planner-chatgpt-local'

export function createStudyActivity(db, write, studyDayKey) {
  db.exec(`CREATE TABLE IF NOT EXISTS study_activity_watermarks (
    session_id TEXT PRIMARY KEY, end_at INTEGER NOT NULL
  ); CREATE TABLE IF NOT EXISTS study_external_activity_intervals (
    session_id TEXT NOT NULL, started_at INTEGER NOT NULL, end_at INTEGER NOT NULL,
    PRIMARY KEY(session_id, started_at)
  ); CREATE INDEX IF NOT EXISTS study_external_activity_expiry ON study_external_activity_intervals(end_at);
  CREATE TABLE IF NOT EXISTS study_chatgpt_activity_exclusions (
    started_at INTEGER PRIMARY KEY, end_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS study_activity_overlap (
    day TEXT NOT NULL, hour INTEGER NOT NULL, seconds REAL NOT NULL, external_seconds REAL NOT NULL,
    PRIMARY KEY(day, hour)
  );`)
  const readEnd = db.prepare('SELECT end_at FROM study_activity_watermarks WHERE session_id=?')
  const saveEnd = db.prepare(`INSERT INTO study_activity_watermarks (session_id,end_at) VALUES (?,?)
    ON CONFLICT(session_id) DO UPDATE SET end_at=excluded.end_at`)
  const add = db.prepare(`INSERT INTO study_activity (session_id,day,hour,seconds,segments)
    VALUES (?,?,?,?,?) ON CONFLICT(session_id,day,hour) DO UPDATE SET
    seconds=seconds+excluded.seconds, segments=segments+excluded.segments`)
  const overlaps = db.prepare(`SELECT started_at,end_at FROM study_external_activity_intervals
    WHERE session_id=? AND end_at>? AND started_at<? ORDER BY started_at`)
  const otherSources = db.prepare(`SELECT session_id,started_at,end_at FROM study_external_activity_intervals
    WHERE session_id<>? AND end_at>? AND started_at<? ORDER BY started_at`)
  const adjustOverlap = db.prepare(`INSERT INTO study_activity_overlap(day,hour,seconds,external_seconds)
    VALUES (@day,@hour,MAX(0,@total),MAX(0,@external)) ON CONFLICT(day,hour)
    DO UPDATE SET seconds=MAX(0,seconds+@total), external_seconds=MAX(0,external_seconds+@external)`)
  const adjustments = db.prepare('SELECT * FROM study_activity_overlap WHERE day BETWEEN ? AND ?')
  const remember = db.prepare('INSERT INTO study_external_activity_intervals VALUES (?,?,?)')
  const expire = db.prepare('DELETE FROM study_external_activity_intervals WHERE end_at<=?')
  const forget = db.prepare('DELETE FROM study_external_activity_intervals WHERE session_id=? AND started_at=?')
  const excluded = db.prepare('SELECT started_at,end_at FROM study_chatgpt_activity_exclusions WHERE end_at>? AND started_at<?')
  const exclude = db.prepare(`INSERT INTO study_chatgpt_activity_exclusions VALUES (?,?)
    ON CONFLICT(started_at) DO UPDATE SET end_at=MAX(end_at,excluded.end_at)`)
  const clearOldExclusions = db.prepare('DELETE FROM study_chatgpt_activity_exclusions WHERE end_at<=?')
  const subtract = db.prepare(`UPDATE study_activity SET seconds=MAX(0,seconds-?) WHERE session_id=? AND day=? AND hour=?`)
  const removeEmpty = db.prepare('DELETE FROM study_activity WHERE session_id=? AND seconds<=0')

  function splitHours(from, to, visit) {
    for (let cursor = from; cursor < to;) {
      const date = new Date(cursor)
      const intoHour = date.getMinutes() * 60000 + date.getSeconds() * 1000 + date.getMilliseconds()
      const end = Math.min(to, cursor + 3600000 - intoHour)
      visit(studyDayKey(date), date.getHours(), (end - cursor) / 1000, cursor === from)
      cursor = end
    }
  }

  // Keep each source's own time. When adding a second or third source to a
  // moment already covered, deduct that moment exactly once from the total.
  // Corrections reverse the deduction only where another source still exists.
  function addSpan(sessionId, from, to, startsSegment, removing = false) {
    const others = otherSources.all(sessionId, from, to)
    const signed = (seconds) => removing ? -seconds : seconds
    let cursor = from
    let externalCursor = from
    for (const other of others) {
      const end = Math.min(to, other.end_at)
      splitHours(Math.max(cursor, other.started_at), end, (day, hour, seconds) =>
        adjustOverlap.run({ day, hour, total: signed(seconds), external: 0 }))
      cursor = Math.max(end, cursor)
      if (sessionId.startsWith('external-study:') && other.session_id.startsWith('external-study:')) {
        splitHours(Math.max(externalCursor, other.started_at), end, (day, hour, seconds) =>
          adjustOverlap.run({ day, hour, total: 0, external: signed(seconds) }))
        externalCursor = Math.max(end, externalCursor)
      }
    }
    splitHours(from, to, (day, hour, seconds, first) => {
      if (removing) subtract.run(seconds, sessionId, day, hour)
      else add.run(sessionId, day, hour, seconds, Number(startsSegment && first))
    })
    if (!removing) remember.run(sessionId, from, to)
  }

  return {
    adjustments: (first, last) => adjustments.all(first, last),
    recordExternal(sessionId, spans, now, { panel = false, removal = false } = {}) {
      if (!Array.isArray(spans) || !spans.length || spans.length > MAX_BATCH) throw new Error('invalid study activity batch (expected 1–32 spans)')
      const at = now.getTime()
      const earliest = at - EXTERNAL_REPORT_WINDOW
      return write(() => {
        expire.run(earliest)
        if (sessionId === CHATGPT_STUDY_SESSION) clearOldExclusions.run(earliest)
        // Older builds kept only a high-water mark. Preserve that boundary
        // for already counted history, then track exact overlap for new reports.
        const legacyEnd = readEnd.get(sessionId)?.end_at || 0
        const results = spans.map((span) => {
          const from = span?.from
          const to = span?.to
          if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || to <= from) return { status: 'invalid' }
          if (to - from > EXTERNAL_MAX_SPAN) return { status: 'too_long' }
          if (from < earliest) return { status: 'too_old' }
          if (from >= at || to > at + 2000) return { status: 'future' }
          const end = Math.min(at, to)
          if (removal) {
            let seconds = 0
            for (const current of overlaps.all(sessionId, from, end)) {
              const low = Math.max(current.started_at, from)
              const high = Math.min(current.end_at, end)
              forget.run(sessionId, current.started_at)
              if (current.started_at < low) remember.run(sessionId, current.started_at, low)
              if (high < current.end_at) remember.run(sessionId, high, current.end_at)
              addSpan(sessionId, low, high, false, true)
              seconds += (high - low) / 1000
            }
            exclude.run(from, end)
            removeEmpty.run(sessionId)
            return seconds ? { status: 'removed', seconds } : { status: 'duplicate' }
          }
          let cursor = Math.max(legacyEnd, from)
          let milliseconds = 0
          if (cursor >= end) return { status: 'duplicate' }
          const append = (start, stop) => {
            if (stop <= start) return
            addSpan(sessionId, start, stop, milliseconds === 0 && start === from)
            milliseconds += stop - start
          }
          const covered = overlaps.all(sessionId, cursor, end)
          if (panel) covered.push(...excluded.all(cursor, end))
          covered.sort((left, right) => left.started_at - right.started_at)
          for (const existing of covered) {
            append(cursor, existing.started_at)
            cursor = Math.max(cursor, existing.end_at)
          }
          append(cursor, end)
          return milliseconds ? { status: 'recorded', seconds: milliseconds / 1000 } : { status: 'duplicate' }
        })
        const recordedSeconds = results.reduce((sum, result) => sum + (result.seconds || 0), 0)
        return { recorded: !removal && recordedSeconds > 0, recordedSeconds: removal ? 0 : recordedSeconds,
          ...(removal ? { removedSeconds: recordedSeconds } : {}), spans: results, limits: {
          maxSpanSeconds: EXTERNAL_MAX_SPAN / 1000, maxAgeSeconds: EXTERNAL_REPORT_WINDOW / 1000, maxBatch: MAX_BATCH,
        } }
      })
    },
    record(sessionId, spans, now, startsSegment = true) {
      if (!Array.isArray(spans) || spans.length > MAX_BATCH) throw new Error('invalid study activity batch')
      const at = now.getTime()
      const valid = spans.filter((span) => {
        const from = span?.from
        const to = span?.to
        return Number.isSafeInteger(from) && Number.isSafeInteger(to) && to > from && to - from <= MAX_SPAN &&
          from >= at - REPORT_WINDOW && to <= at + 2000
      }).sort((a, b) => a.from - b.from || a.to - b.to)
      return write(() => {
        expire.run(at - EXTERNAL_REPORT_WINDOW)
        const savedEnd = readEnd.get(sessionId)?.end_at || 0
        let end = savedEnd
        for (const span of valid) {
          const from = Math.max(end, span.from)
          const to = Math.min(at, span.to)
          if (to <= from) continue
          addSpan(sessionId, from, to, startsSegment && span.from > end)
          end = to
        }
        if (end > savedEnd) saveEnd.run(sessionId, end)
        return { recorded: end > savedEnd }
      })
    },
  }
}
