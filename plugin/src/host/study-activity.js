const REPORT_WINDOW = 5 * 60 * 1000
const MAX_SPAN = 45 * 1000
const MAX_BATCH = 32

export function createStudyActivity(db, write, studyDayKey) {
  db.exec(`CREATE TABLE IF NOT EXISTS study_activity_watermarks (
    session_id TEXT PRIMARY KEY, end_at INTEGER NOT NULL
  )`)
  const readEnd = db.prepare('SELECT end_at FROM study_activity_watermarks WHERE session_id=?')
  const saveEnd = db.prepare(`INSERT INTO study_activity_watermarks (session_id,end_at) VALUES (?,?)
    ON CONFLICT(session_id) DO UPDATE SET end_at=excluded.end_at`)
  const add = db.prepare(`INSERT INTO study_activity (session_id,day,hour,seconds,segments)
    VALUES (?,?,?,?,?) ON CONFLICT(session_id,day,hour) DO UPDATE SET
    seconds=seconds+excluded.seconds, segments=segments+excluded.segments`)

  function addSpan(sessionId, from, to, startsSegment) {
    for (let cursor = from; cursor < to;) {
      const date = new Date(cursor)
      const intoHour = date.getMinutes() * 60000 + date.getSeconds() * 1000 + date.getMilliseconds()
      const end = Math.min(to, cursor + 3600000 - intoHour)
      add.run(sessionId, studyDayKey(date), date.getHours(), (end - cursor) / 1000, Number(startsSegment && cursor === from))
      cursor = end
    }
  }

  return {
    addSpan,
    record(sessionId, spans, now) {
      if (!Array.isArray(spans) || spans.length > MAX_BATCH) throw new Error('invalid study activity batch')
      const at = now.getTime()
      const valid = spans.filter((span) => {
        const from = span?.from
        const to = span?.to
        return Number.isSafeInteger(from) && Number.isSafeInteger(to) && to > from && to - from <= MAX_SPAN &&
          from >= at - REPORT_WINDOW && to <= at + 2000
      }).sort((a, b) => a.from - b.from || a.to - b.to)
      return write(() => {
        const savedEnd = readEnd.get(sessionId)?.end_at || 0
        let end = savedEnd
        for (const span of valid) {
          const from = Math.max(end, span.from)
          const to = Math.min(at, span.to)
          if (to <= from) continue
          addSpan(sessionId, from, to, span.from > end)
          end = to
        }
        if (end > savedEnd) saveEnd.run(sessionId, end)
        return { recorded: end > savedEnd }
      })
    },
  }
}
