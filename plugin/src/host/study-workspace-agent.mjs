import { DatabaseSync } from 'node:sqlite'
import { createHash, randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { present, lookupAttempt, updateAttempt, settle, submissionTime, countsForGoal } from './study-attempts.mjs'
import { scoreKnowledgeAnswer, selectKnowledgeQuestions, studyQuestionTable } from './study-knowledge.mjs'
import { KIT, entry, knowledgeFile, readGroupSettings, readWorkspaceSettings, requireHabitSummary, sourceDetails, studyDayInZone, trimText, validWeekEntry } from './study-workspace-protocol.mjs'
import { studyToolClient } from './study-tool-client.mjs'

const script = fileURLToPath(import.meta.url)
const hostCourseRoot = basename(script) === 'study-workspace-agent.mjs' ? process.env.LP_STUDY_COURSE_ROOT : undefined
const root = realpathSync(hostCourseRoot || join(dirname(script), '..'))
const settings = readWorkspaceSettings(root)
if (!settings?.active) throw new Error('This workspace is disconnected. Reconnect it in Life Planner before studying.')
const [command = 'status', first, second] = process.argv.slice(2)
const now = new Date()
const at = now.toISOString()
const today = studyDayInZone(now, settings.timeZone)
const template = settings.template
const maxInput = 8 * 1024 * 1024
const holder = trimText(process.env.LP_STUDY_HOLDER, 100)
const leaseMs = 20 * 60000
const groupRoot = process.env.LP_STUDY_GROUP_ROOT
const viaGroup = Boolean(groupRoot && !relative(dirname(root), groupRoot))
const restricted = () => entry(root, [KIT, 'dsh-only.json'], 'file', 1024)
function checkHostAccess() {
  const path = restricted()
  if (!path) return false
  const { fingerprint } = JSON.parse(readFileSync(path, 'utf8'))
  const proof = createHash('sha256').update(process.env.LP_STUDY_HOST_KEY || '').digest('hex')
  const parent = dirname(root)
  const fromHost = proof === fingerprint
  if (fromHost || viaGroup) {
    const group = readGroupSettings(parent)
    if (group?.active && !relative(parent, group.root) &&
        group.tasks.some((task) => task.workspaceId === settings.id && task.folder === basename(root) && !task.missing)) return false
  }
  if (fromHost) return true
  throw new Error('This course is available through the Life Planner parent study conversation only, unless its parent folder is shared.')
}
checkHostAccess()
if (['habits', 'tools', 'call', 'result'].includes(command)) {
  if (settings.activeRoot && relative(root, settings.activeRoot)) throw new Error('This is no longer the active study workspace.')
  const result = command === 'habits' ? requireHabitSummary(settings, today) :
    await studyToolClient(root, settings, command, [first, second])
  console.log(JSON.stringify(result))
  process.exit(0)
}

function readInput(value) {
  if (value === '-') {
    const input = readFileSync(0, 'utf8')
    if (Buffer.byteLength(input) > maxInput) throw new Error('JSON input is too large')
    return JSON.parse(input)
  }
  if (!value) throw new Error('Pass a JSON file path under the workspace or - for standard input')
  const name = relative(root, resolve(root, value))
  if (!name || isAbsolute(name) || name === '..' || name.startsWith('..' + sep)) throw new Error('Use a file inside the workspace')
  return JSON.parse(readFileSync(entry(root, name.split(sep), 'file', maxInput), 'utf8'))
}

const learning = entry(root, ['learning'], 'directory') || join(root, 'learning')
mkdirSync(learning, { recursive: true })
const db = new DatabaseSync(knowledgeFile(root) || join(learning, 'knowledge.db'))
db.exec('PRAGMA busy_timeout=2500; PRAGMA trusted_schema=OFF')
db.exec('CREATE TABLE IF NOT EXISTS lp_external_journal (' +
  'seq INTEGER PRIMARY KEY AUTOINCREMENT, workspace_id TEXT NOT NULL, at TEXT NOT NULL, kind TEXT NOT NULL, payload TEXT NOT NULL);' +
  'CREATE INDEX IF NOT EXISTS lp_external_journal_workspace ON lp_external_journal(workspace_id,seq);' +
  'CREATE TABLE IF NOT EXISTS lp_external_rounds (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, questions TEXT NOT NULL, finished INTEGER NOT NULL DEFAULT 0);' +
  'CREATE TABLE IF NOT EXISTS lp_external_round_answers (round_id TEXT NOT NULL, item_id TEXT NOT NULL, PRIMARY KEY(round_id,item_id));' +
  'CREATE TABLE IF NOT EXISTS lp_study_lease (workspace_id TEXT PRIMARY KEY, holder TEXT NOT NULL, expires INTEGER NOT NULL);')

const currentLease = () => db.prepare('SELECT holder,expires FROM lp_study_lease WHERE workspace_id=?').get(settings.id)
function renewLease(token) {
  const expires = Date.now() + leaseMs
  db.prepare('INSERT INTO lp_study_lease VALUES (?,?,?) ON CONFLICT(workspace_id) DO UPDATE SET holder=excluded.holder,expires=excluded.expires')
    .run(settings.id, token, expires)
  return { holder: token, expiresAt: new Date(expires).toISOString() }
}

function checkWriter(grouped, parentOnly) {
  if ((!grouped && !parentOnly) || ['claim', 'acquire', 'release'].includes(command)) return
  const lease = currentLease()
  if (!holder || lease?.holder !== holder || lease.expires <= Date.now()) {
    throw new Error('Acquire this course before modifying it; another agent may have the current turn.')
  }
  renewLease(holder)
}

function transaction(run) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const current = readWorkspaceSettings(root)
    if (!current?.active || current.id !== settings.id || (current.activeRoot && resolve(current.activeRoot) !== root)) {
      throw new Error('This is no longer the active study workspace.')
    }
    const parentOnly = checkHostAccess()
    checkWriter(current.grouped || current.shared, parentOnly)
    const result = run(parentOnly, current)
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

function journal(kind, data, recordedAt = at) {
  db.prepare('INSERT INTO lp_external_journal(workspace_id,at,kind,payload) VALUES (?,?,?,?)')
    .run(settings.id, recordedAt, kind, JSON.stringify(data))
}

function tables() {
  return db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((row) => row.name)
}

function setup() {
  const selected = studyQuestionTable(tables())
  if (selected) return selected
  if (template === 'list' || template === 'word-bank') {
    db.exec("CREATE TABLE cards (id TEXT PRIMARY KEY, front TEXT NOT NULL, back TEXT NOT NULL, extra TEXT DEFAULT '', proficiency INTEGER NOT NULL DEFAULT 4, learned INTEGER DEFAULT 0, source TEXT DEFAULT '', section TEXT DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT);")
    return 'cards'
  }
  db.exec("CREATE TABLE chapters (id TEXT PRIMARY KEY, title TEXT NOT NULL, ord INTEGER DEFAULT 0, source TEXT DEFAULT '');" +
    "CREATE TABLE points (id TEXT PRIMARY KEY, chapter_id TEXT, title TEXT NOT NULL, detail TEXT DEFAULT '', proficiency INTEGER NOT NULL DEFAULT 4, learned INTEGER DEFAULT 0, source TEXT DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT);")
  if (!['bank', 'outline-bank', 'question-bank'].includes(template)) return 'points'
  db.exec("CREATE TABLE questions (id TEXT PRIMARY KEY, prompt TEXT NOT NULL, answer TEXT NOT NULL, options TEXT DEFAULT '[]', explanation TEXT DEFAULT '', " +
    "proficiency INTEGER NOT NULL DEFAULT 4, learned INTEGER DEFAULT 0, source TEXT DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT);" +
    'CREATE TABLE question_points (question_id TEXT NOT NULL, point_id TEXT NOT NULL, PRIMARY KEY(question_id,point_id));')
  return 'questions'
}

function progress() {
  const base = settings.day === today ? settings.progress : null
  const target = settings.day === today ? settings.goal : settings.defaults
  const result = { answeredNew: base?.answeredNew ?? 0, answeredReview: base?.answeredReview ?? 0,
    doneToday: Boolean(settings.history?.history?.find((row) => row.day === today)?.done) }
  const events = db.prepare("SELECT at,kind,payload FROM lp_external_journal WHERE workspace_id=? AND seq>? AND kind IN ('answer','finish') ORDER BY seq")
    .iterate(settings.id, settings.cursor)
  for (const row of events) {
    if (studyDayInZone(new Date(row.at), settings.timeZone) !== today) continue
    if (row.kind === 'finish') { result.doneToday = true; continue }
    for (const answer of JSON.parse(row.payload).answers) {
      if (!countsForGoal(answer)) continue
      result[answer.isNew ? 'answeredNew' : 'answeredReview']++
      if ((result.answeredNew >= target.newTarget || answer.poolNewEmpty) &&
          (result.answeredReview >= target.reviewTarget || answer.poolReviewEmpty)) result.doneToday = true
    }
  }
  return result
}

function status() {
  const lease = currentLease()
  return {
    title: settings.title, day: today, grading: settings.grading, template, ...progress(),
    target: settings.day === today ? settings.goal : settings.defaults,
    history: settings.history, weeklyMinutes: settings.week,
    shelf: settings.shelf, scheduled: Boolean(isScheduledForLater()), importedThrough: settings.cursor,
    pendingEvents: db.prepare('SELECT COUNT(*) AS n FROM lp_external_journal WHERE workspace_id=? AND seq>?')
      .get(settings.id, settings.cursor).n,
    occupiedUntil: lease?.expires > Date.now() ? new Date(lease.expires).toISOString() : null,
    grouped: Boolean(settings.grouped),
    shared: Boolean(settings.shared),
    habitsShared: settings.habits?.day === today,
    toolsShared: Boolean(settings.toolGrant),
    planningShared: Boolean(settings.planningGrant),
    profileShared: Boolean(settings.profileGrant),
  }
}

function stableId(group, label) {
  return createHash('sha256').update(group + '\0' + label).digest('hex').slice(0, 32)
}

function workspaceSources(entries) {
  return sourceDetails(entries).map((detail) => {
    const shelf = settings.shelf?.find((item) => item.id === detail.shelfId)
    if (!shelf) return detail
    return { ...detail, title: shelf.title || detail.title, path: shelf.path,
      url: shelf.kind === 'url' ? shelf.path : detail.url }
  })
}

function addItems(values) {
  if (!Array.isArray(values) || !values.length || values.length > 500) throw new Error('Provide 1–500 knowledge items')
  const main = setup()
  db.exec("CREATE TABLE IF NOT EXISTS item_provenance (kind TEXT NOT NULL, item_id TEXT NOT NULL, shelf_id TEXT NOT NULL, locator TEXT NOT NULL, detail TEXT NOT NULL, PRIMARY KEY(kind,item_id,shelf_id,locator));")
  const source = db.prepare('INSERT OR REPLACE INTO item_provenance VALUES (?,?,?,?,?)')
  const previousTitle = db.prepare("SELECT CASE WHEN json_valid(detail) THEN json_extract(detail, '$.title') END AS title FROM item_provenance WHERE kind=? AND item_id=? AND shelf_id='' AND locator=?")
  const ids = []
  for (const input of values) {
    const table = ({ chapter: 'chapters', point: 'points', question: 'questions', card: 'cards' })[input?.kind] ?? main
    if (!tables().includes(table)) throw new Error('This knowledge template does not support ' + table)
    const label = trimText(input.prompt ?? input.title, 10000)
    const answer = trimText(input.answer ?? input.detail, 10000)
    if (!label || (['cards', 'questions'].includes(table) && !answer)) throw new Error('Provide the complete prompt and answer')
    const keys = {
      cards: ['front', 'back', 'extra'], points: ['title', 'detail', 'chapter_id'], questions: ['prompt', 'answer', 'explanation'],
    }
    const explicitId = trimText(input.id, 160)
    if (table === 'chapters') {
      const id = explicitId || stableId(table, label)
      db.prepare('INSERT INTO chapters(id,title) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title').run(id, label)
      ids.push(id)
      continue
    }
    const [labelKey, answerKey, extraKey] = keys[table]
    const cols = db.prepare('PRAGMA table_info(' + table + ')').all().map((row) => row.name)
    const scoped = table === 'points' && cols.includes('chapter_id')
    const chapter = scoped ? trimText(input.chapterId ?? input.extra, 4000) : ''
    const id = explicitId || stableId(table, scoped ? chapter + '\0' + label : label)
    const byId = explicitId ? db.prepare('SELECT id FROM ' + table + ' WHERE id=?').get(explicitId) : null
    const previous = byId || (scoped
      ? db.prepare("SELECT id FROM points WHERE title=? AND COALESCE(chapter_id,'')=? LIMIT 1").get(label, chapter)
      : db.prepare('SELECT id FROM ' + table + ' WHERE ' + labelKey + '=? LIMIT 1').get(label))
    const itemId = previous?.id ?? id
    const fields = new Map([[labelKey, label], [answerKey, answer]])
    if (scoped && (input.chapterId !== undefined || input.extra !== undefined)) fields.set(extraKey, chapter)
    else if (!scoped && cols.includes(extraKey) && input.extra !== undefined) fields.set(extraKey, trimText(input.extra, 4000))
    if (cols.includes('options') && Array.isArray(input.options)) {
      fields.set('options', JSON.stringify(input.options.slice(0, 16).map((opt) => trimText(opt, 3000))))
    }
    const names = [...fields.keys()]
    if (previous) {
      db.prepare('UPDATE ' + table + ' SET ' + names.map((name) => name + '=?').join(',') + ' WHERE id=?')
        .run(...fields.values(), itemId)
    } else {
      if (cols.includes('created_at')) fields.set('created_at', at)
      db.prepare('INSERT INTO ' + table + ' (id,' + [...fields.keys()].join(',') + ') VALUES (?,' + [...fields].map(() => '?').join(',') + ')')
        .run(itemId, ...fields.values())
    }
    for (const detail of workspaceSources(input.sources)) {
      const locator = [detail.path, detail.url, detail.file, detail.pdfPage, detail.bookPage, detail.section]
      if (!detail.shelfId && !detail.path && !detail.url && !detail.file && detail.title) {
        const old = previousTitle.get(table, String(itemId), JSON.stringify(locator))
        if (old?.title !== detail.title) locator.push(detail.title)
      }
      source.run(table, String(itemId), detail.shelfId || '', JSON.stringify(locator), JSON.stringify(detail))
    }
    if (table === 'questions' && Array.isArray(input.pointIds) && tables().includes('question_points')) {
      const link = db.prepare('INSERT OR IGNORE INTO question_points(question_id,point_id) SELECT ?,id FROM points WHERE id=?')
      for (const pointId of input.pointIds.slice(0, 50)) link.run(itemId, String(pointId))
    }
    ids.push(String(itemId))
  }
  return { ids }
}

function isScheduledForLater() {
  return settings.scheduled && (!settings.scheduledAt || Date.parse(settings.scheduledAt) > now.getTime())
}

function showRound(roundId, result, all = result.questions) {
  const safe = present(db, { grading: settings.grading, ...result }, today, settings.askGrading)
  for (const [index, q] of result.questions.entries()) {
    q.answerId = safe.questions[index].answerId
    q.options = safe.questions[index].options
  }
  db.prepare('UPDATE lp_external_rounds SET questions=? WHERE id=?').run(JSON.stringify(all), roundId)
  return { ...safe, roundId }
}

function nextRound(count, itemIds, mix = {}) {
  if (isScheduledForLater()) throw new Error('This task is scheduled for later. Start it in Life Planner before asking questions.')
  const existing = db.prepare('SELECT id,questions FROM lp_external_rounds WHERE workspace_id=? AND finished=0').get(settings.id)
  if (existing) {
    const answered = new Set(db.prepare('SELECT item_id FROM lp_external_round_answers WHERE round_id=?').all(existing.id).map((row) => row.item_id))
    const all = JSON.parse(existing.questions)
    // A course can be detached, graded in the native host and shared again.
    // Never assign a fresh attempt to a settled question in the old round.
    const settled = tables().includes('lp_attempts') && db.prepare('SELECT closed FROM lp_attempts WHERE id=? AND item=?')
    const remaining = all.filter(q => {
      if (answered.has(String(q.itemId))) return false
      if (!q.answerId || !settled || !settled.get(q.answerId, String(q.itemId))?.closed) return true
      db.prepare('INSERT OR IGNORE INTO lp_external_round_answers VALUES (?,?)').run(existing.id, String(q.itemId))
      return false
    })
    if (remaining.length) return showRound(existing.id, { resumed: true, questions: remaining }, all)
    db.prepare('UPDATE lp_external_rounds SET finished=1 WHERE id=?').run(existing.id)
  }
  if (!studyQuestionTable(tables())) return { questions: [], needsMaterials: true }
  const take = Math.max(1, Math.min(20, Math.trunc(Number(count)) || 5))
  const current = status()
  const wantNew = Math.max(0, Math.min(take, Number.isInteger(mix.newCount) ? mix.newCount : current.target.newTarget - current.answeredNew))
  const wantReview = Math.max(0, Math.min(take - wantNew, Number.isInteger(mix.reviewCount) ? mix.reviewCount : current.target.reviewTarget - current.answeredReview))
  const result = selectKnowledgeQuestions(db, { take, wantNew, wantReview, grading: settings.grading, itemIds,
    day: today, resume: mix.newCount == null && mix.reviewCount == null })
  if (!result.questions.length) return result
  const id = randomUUID()
  db.prepare('INSERT INTO lp_external_rounds (id,workspace_id,questions) VALUES (?,?,?)').run(id, settings.id, JSON.stringify(result.questions))
  return showRound(id, result)
}

function recordSources(entries) {
  if (!Array.isArray(entries) || entries.length < 1 || entries.length > 200) throw new Error('Provide 1–200 citations.')
  db.exec(`CREATE TABLE IF NOT EXISTS item_provenance (
    kind TEXT NOT NULL, item_id TEXT NOT NULL, shelf_id TEXT NOT NULL, locator TEXT NOT NULL, detail TEXT NOT NULL,
    PRIMARY KEY (kind,item_id,shelf_id,locator)
  ); CREATE INDEX IF NOT EXISTS item_provenance_item ON item_provenance(kind,item_id)`)
  const insert = db.prepare('INSERT OR REPLACE INTO item_provenance VALUES (?,?,?,?,?)')
  for (const item of entries) {
    const kind = item?.kind || item?.table
    const id = trimText(item?.itemId, 160)
    if (!['cards', 'points', 'questions'].includes(kind) || !tables().includes(kind) ||
        !id || !db.prepare('SELECT 1 FROM ' + kind + ' WHERE id=?').get(id)) throw new Error('The cited knowledge item was not found.')
    const [detail] = workspaceSources([item.source || item])
    if (!detail) throw new Error('Provide a verified shelf item or source locator.')
    const locator = detail.shelfId ? [detail.file, detail.pdfPage, detail.bookPage, detail.section] :
      [detail.path, detail.url, detail.file, detail.pdfPage, detail.bookPage, detail.section]
    insert.run(kind, id, detail.shelfId || '', JSON.stringify(locator), JSON.stringify(detail))
  }
  return { count: entries.length }
}

function recordAnswers(roundId, input) {
  const round = db.prepare('SELECT * FROM lp_external_rounds WHERE id=? AND workspace_id=?').get(roundId, settings.id)
  if (!round) throw new Error('Unknown round')
  if (!Array.isArray(input) || !input.length || input.length > 20) throw new Error('Provide 1–20 graded answers')
  const questions = new Map(JSON.parse(round.questions).map((question) => [String(question.itemId), question]))
  const recorded = []
  const results = []
  const writeAnswer = db.prepare('INSERT OR IGNORE INTO lp_external_round_answers VALUES (?,?)')
  for (const answer of input) {
    const id = String(answer?.itemId ?? '')
    const question = questions.get(id)
    if (!question) throw new Error('Answer item does not belong to this round: ' + id)
    const token = answer.answerId ?? question.answerId
    if (answer.answerId && question.answerId && answer.answerId !== question.answerId) throw new Error('Stale answerId')
    if (db.prepare('SELECT 1 FROM lp_external_round_answers WHERE round_id=? AND item_id=?').get(roundId, id)) {
      if (token) results.push(JSON.parse(lookupAttempt(db, id, token, today).result))
      continue
    }
    if (round.finished || isScheduledForLater()) throw new Error('Round closed or scheduled for later')
    const row = lookupAttempt(db, id, token, today)
    if (answer.action && answer.action !== 'grade') {
      const outcome = updateAttempt(db, row, today, answer, settings.grading, question, now)
      if (answer.action === 'restart') {
        question.answerId = outcome.answerId
        db.prepare('UPDATE lp_external_rounds SET questions=? WHERE id=?').run(JSON.stringify([...questions.values()]), roundId)
      }
      results.push({ itemId: id, ...outcome })
      continue
    }
    const verdict = answer.verdict ?? (typeof answer.correct === 'boolean' ? (answer.correct ? 'correct' : 'incorrect') : undefined)
    if (!['correct', 'incorrect', 'partial'].includes(verdict)) throw new Error('Unknown grading verdict')
    if (!writeAnswer.run(roundId, id).changes) continue
    const submitted = submissionTime(row, today, at)
    const score = settle(db, row, submitted.day, answer, settings.grading,
      (policy, level) => scoreKnowledgeAnswer(db, question.itemId, verdict, policy, new Date(submitted.at), level))
    results.push(score)
    if (row.result) continue
    const { label, ...summary } = score
    const detail = { ...summary, itemId: id }
    if (score.correct !== true && !score.mastered) {
      const options = (question.options || []).map((option, index) => (index + 1) + '. ' + option)
      detail.mistake = {
        question: trimText(answer.presentedQuestion, 60000) || [question.prompt, ...options].join('\n'),
        answer: String(question.answer),
        reason: trimText(answer.reason, 4000),
        memoryTip: trimText(answer.memoryTip, 4000),
        source: trimText(question.source, 1000),
        sources: workspaceSources([...(question.sources || []), ...(Array.isArray(answer.sources) ? answer.sources : [])]),
      }
    }
    recorded.push({ submitted, detail: { ...detail, poolNewEmpty: score.poolNew === 0, poolReviewEmpty: score.poolReview === 0 } })
  }
  // A batch can straddle 04:00. The importer and offline progress both use
  // the event timestamp to select the day's targets and completion mirror.
  const byDay = new Map()
  for (const { submitted, detail } of recorded) {
    if (!byDay.has(submitted.day)) byDay.set(submitted.day, { at: submitted.at, answers: [] })
    const batch = byDay.get(submitted.day)
    if (submitted.at > batch.at) batch.at = submitted.at
    batch.answers.push(detail)
  }
  for (const batch of byDay.values()) journal('answer', { roundId, answers: batch.answers }, batch.at)
  const count = db.prepare('SELECT count(*) AS n FROM lp_external_round_answers WHERE round_id=?').get(roundId).n
  const finished = Boolean(round.finished) || count === questions.size
  if (finished && !round.finished) db.prepare('UPDATE lp_external_rounds SET finished=1 WHERE id=?').run(roundId)
  return { recorded: recorded.length, results, finished, progress: progress() }
}

function endRound(roundId) {
  const round = db.prepare('SELECT finished,questions FROM lp_external_rounds WHERE id=? AND workspace_id=?').get(roundId, settings.id)
  if (!round) throw new Error('Unknown round')
  if (round.finished) return { closed: true, skipped: 0 }
  const answered = db.prepare('SELECT COUNT(*) AS n FROM lp_external_round_answers WHERE round_id=?').get(roundId).n
  if (tables().includes('lp_attempts')) {
    const skip = db.prepare('UPDATE lp_attempts SET closed=1 WHERE id=? AND closed=0 AND response IS NULL')
    for (const q of JSON.parse(round.questions)) if (q.answerId) skip.run(q.answerId)
  }
  db.prepare('UPDATE lp_external_rounds SET finished=1 WHERE id=?').run(roundId)
  return { closed: true, skipped: JSON.parse(round.questions).length - answered }
}

function weekPlan(values) {
  if (!Array.isArray(values) || !values.length || values.length > 7) throw new Error('Provide up to seven study days')
  if (!values.every(validWeekEntry) || new Set(values.map((row) => row.day)).size !== values.length) {
    throw new Error('Provide distinct calendar dates with 0–720 whole minutes per day')
  }
  journal('week', { days: values.map(({ day, minutes, note }) => ({ day, minutes, note: trimText(note, 240) })) })
  return { queued: values.length }
}

function runProgram() {
  const current = readWorkspaceSettings(root)
  const parent = dirname(root)
  const fromGroup = process.env.LP_STUDY_GROUP_ROOT && !relative(parent, process.env.LP_STUDY_GROUP_ROOT)
    ? readGroupSettings(parent) : null
  const groupAuthorized = fromGroup?.active && fromGroup.toolGrant && !relative(parent, fromGroup.root) &&
    fromGroup.tasks.some((task) => task.workspaceId === current?.id && task.folder === basename(root) && !task.missing)
  if (!current?.toolGrant && !groupAuthorized) throw new Error('Enable study tools for this workspace first.')
  const filename = relative(root, resolve(root, first || ''))
  if (!filename || isAbsolute(filename) || filename.startsWith('..' + sep) || filename.split(sep).includes(KIT) || !filename.endsWith('.mjs')) {
    throw new Error('Pass a .mjs file inside the course workspace.')
  }
  const program = entry(root, filename.split(sep), 'file', maxInput)
  if (!program) throw new Error('Study program file not found.')
  // Validate and renew the same course lease. Release the SQLite transaction
  // before launching the local program so it can open the knowledge database.
  transaction(() => {})
  const env = { ...process.env, LP_WORKSPACE: root }
  delete env.LP_STUDY_HOST_KEY
  if (process.versions.electron) env.ELECTRON_RUN_AS_NODE = '1'
  const started = Date.now()
  const result = spawnSync(process.execPath, [program], { cwd: root, env, windowsHide: true,
    encoding: 'utf8', timeout: Math.max(1000, Math.min(120000, Math.trunc(Number(second)) || 120000)), maxBuffer: maxInput })
  return {
    exitCode: result.status, durationMs: Date.now() - started, error: result.error?.message || '',
    stdout: String(result.stdout || '').slice(0, 8000), stderr: String(result.stderr || '').slice(0, 8000),
  }
}

const actions = {
  status,
  acquire: (parentOnly, current) => {
    const lease = currentLease()
    // A direct entry may be closed while its previous holder is still waiting.
    const replacesExternalLease = lease && ((parentOnly && !lease.holder.startsWith('dsh:')) ||
      (restricted() && lease.holder.startsWith('direct:')))
    if (lease?.expires > Date.now() && !replacesExternalLease) {
      if (lease.holder !== holder) throw new Error('This course is in use by another agent.')
      return renewLease(holder)
    }
    const prefix = parentOnly ? 'dsh:' : current.grouped && !viaGroup && !hostCourseRoot ? 'direct:' : ''
    return renewLease(prefix + randomUUID())
  },
  release: () => {
    const released = holder && db.prepare('DELETE FROM lp_study_lease WHERE workspace_id=? AND holder=?').run(settings.id, holder).changes
    return { released: Boolean(released) }
  },
  claim: () => {
    const agent = trimText(first, 80)
    if (!agent) throw new Error('Give the name of the working app, e.g. Codex or Antigravity')
    journal('agent', { agent })
    return { agent }
  },
  add: () => addItems(readInput(first)),
  next: () => nextRound(first, undefined, second ? readInput(second) || {} : {}),
  pick: () => nextRound(undefined, readInput(first)),
  sources: () => recordSources(readInput(first)),
  answer: () => recordAnswers(first, readInput(second)),
  'end-round': () => endRound(first),
  finish: () => {
    if (isScheduledForLater()) throw new Error('This task is scheduled for later. Start it in Life Planner before finishing today.')
    journal('finish', {})
    return { day: today, queued: true }
  },
  week: () => weekPlan(readInput(first)),
}
try {
  if (!Object.hasOwn(actions, command) && command !== 'run') throw new Error('Commands: ' + [...Object.keys(actions), 'run', 'habits', 'tools', 'call', 'result'].join(', '))
  const result = command === 'status' ? status() : command === 'run' ? runProgram() : transaction(actions[command])
  console.log(JSON.stringify(result))
} finally {
  db.close()
}
