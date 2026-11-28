import { DatabaseSync } from 'node:sqlite'
import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scoreKnowledgeAnswer, selectKnowledgeQuestions, studyQuestionTable } from './study-knowledge.mjs'
import { KIT, entry, knowledgeFile, readWorkspaceSettings, sourceDetails, studyDayInZone, trimText } from './study-workspace-protocol.mjs'

const root = realpathSync(join(dirname(fileURLToPath(import.meta.url)), '..'))
const settings = readWorkspaceSettings(root)
if (!settings?.active) throw new Error('This workspace is disconnected. Reconnect it in DSH before studying.')
const [command = 'status', first, second] = process.argv.slice(2)
const now = new Date()
const at = now.toISOString()
const today = studyDayInZone(now, settings.timeZone)
const template = settings.template
const maxInput = 8 * 1024 * 1024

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
  'CREATE TABLE IF NOT EXISTS lp_external_round_answers (round_id TEXT NOT NULL, item_id TEXT NOT NULL, PRIMARY KEY(round_id,item_id));')

function transaction(run) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = run()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

function journal(kind, data) {
  db.prepare('INSERT INTO lp_external_journal(workspace_id,at,kind,payload) VALUES (?,?,?,?)')
    .run(settings.id, at, kind, JSON.stringify(data))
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
  const result = { answeredNew: base?.answeredNew ?? 0, answeredReview: base?.answeredReview ?? 0 }
  const events = db.prepare("SELECT at,payload FROM lp_external_journal WHERE workspace_id=? AND seq>? AND kind='answer'")
    .iterate(settings.id, settings.cursor)
  for (const row of events) {
    if (studyDayInZone(new Date(row.at), settings.timeZone) !== today) continue
    const data = JSON.parse(row.payload)
    for (const answer of data.answers) result[answer.isNew ? 'answeredNew' : 'answeredReview']++
  }
  return result
}

function status() {
  return {
    title: settings.title, day: today, grading: settings.grading, template, ...progress(),
    target: settings.day === today ? settings.goal : settings.defaults,
    history: settings.history, weeklyMinutes: settings.week,
    shelf: settings.shelf, scheduled: settings.scheduled, importedThrough: settings.cursor,
  }
}

function stableId(group, label) {
  return createHash('sha256').update(group + '\0' + label).digest('hex').slice(0, 32)
}

function addItems(values) {
  if (!Array.isArray(values) || !values.length || values.length > 500) throw new Error('Provide 1–500 knowledge items')
  const main = setup()
  db.exec("CREATE TABLE IF NOT EXISTS item_provenance (kind TEXT NOT NULL, item_id TEXT NOT NULL, shelf_id TEXT NOT NULL, locator TEXT NOT NULL, detail TEXT NOT NULL, PRIMARY KEY(kind,item_id,shelf_id,locator));")
  const source = db.prepare('INSERT OR REPLACE INTO item_provenance VALUES (?,?,?,?,?)')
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
    const id = trimText(input.id, 160) || stableId(table, label)
    if (table === 'chapters') {
      db.prepare('INSERT INTO chapters(id,title) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title').run(id, label)
      ids.push(id)
      continue
    }
    const [labelKey, answerKey, extraKey] = keys[table]
    const cols = db.prepare('PRAGMA table_info(' + table + ')').all().map((row) => row.name)
    const previous = db.prepare('SELECT id FROM ' + table + ' WHERE id=? OR ' + labelKey + '=? ORDER BY id=? DESC LIMIT 1').get(id, label, id)
    const itemId = previous?.id ?? id
    const fields = new Map([[labelKey, label], [answerKey, answer]])
    if (cols.includes(extraKey) && (input.extra !== undefined || input.chapterId !== undefined)) {
      fields.set(extraKey, trimText(input.extra ?? input.chapterId, 4000))
    }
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
    for (const detail of sourceDetails(input.sources)) {
      source.run(table, String(itemId), detail.shelfId || '', JSON.stringify([detail.path, detail.url, detail.file, detail.pdfPage, detail.bookPage, detail.section]), JSON.stringify(detail))
    }
    if (table === 'questions' && Array.isArray(input.pointIds) && tables().includes('question_points')) {
      const link = db.prepare('INSERT OR IGNORE INTO question_points(question_id,point_id) SELECT ?,id FROM points WHERE id=?')
      for (const pointId of input.pointIds.slice(0, 50)) link.run(itemId, String(pointId))
    }
    ids.push(String(itemId))
  }
  return { ids }
}

function nextRound(count) {
  const existing = db.prepare('SELECT id,questions FROM lp_external_rounds WHERE workspace_id=? AND finished=0').get(settings.id)
  if (existing) {
    const answered = new Set(db.prepare('SELECT item_id FROM lp_external_round_answers WHERE round_id=?').all(existing.id).map((row) => row.item_id))
    return { roundId: existing.id, resumed: true, questions: JSON.parse(existing.questions).filter((question) => !answered.has(String(question.itemId))) }
  }
  if (settings.scheduled && (!settings.scheduledAt || Date.parse(settings.scheduledAt) > now.getTime())) {
    throw new Error('This task is scheduled for later. Start it in DSH before asking new questions.')
  }
  if (!studyQuestionTable(tables())) return { questions: [], needsMaterials: true }
  const take = Math.max(1, Math.min(20, Math.trunc(Number(count)) || 5))
  const current = status()
  const wantNew = Math.max(0, Math.min(take, current.target.newTarget - current.answeredNew))
  const wantReview = Math.max(0, Math.min(take - wantNew, current.target.reviewTarget - current.answeredReview))
  const result = selectKnowledgeQuestions(db, { take, wantNew, wantReview, grading: settings.grading })
  if (!result.questions.length) return result
  const id = randomUUID()
  db.prepare('INSERT INTO lp_external_rounds (id,workspace_id,questions) VALUES (?,?,?)').run(id, settings.id, JSON.stringify(result.questions))
  return { ...result, roundId: id }
}

function recordAnswers(roundId, input) {
  const round = db.prepare('SELECT * FROM lp_external_rounds WHERE id=? AND workspace_id=?').get(roundId, settings.id)
  if (!round) throw new Error('Unknown round')
  if (!Array.isArray(input) || !input.length || input.length > 20) throw new Error('Provide 1–20 graded answers')
  const questions = new Map(JSON.parse(round.questions).map((question) => [String(question.itemId), question]))
  const recorded = []
  const writeAnswer = db.prepare('INSERT OR IGNORE INTO lp_external_round_answers VALUES (?,?)')
  for (const answer of input) {
    const id = String(answer?.itemId ?? '')
    const question = questions.get(id)
    if (!question) throw new Error('Answer item does not belong to this round: ' + id)
    if (!['correct', 'incorrect', 'partial'].includes(answer.verdict)) throw new Error('Unknown grading verdict')
    if (round.finished || !writeAnswer.run(roundId, id).changes) continue
    const score = scoreKnowledgeAnswer(db, question.itemId, answer.verdict, settings.grading, now)
    const detail = { itemId: id, isNew: score.isNew, correct: score.correct, mastered: score.mastered }
    if (score.correct !== true && !score.mastered) {
      const options = (question.options || []).map((option, index) => (index + 1) + '. ' + option)
      detail.mistake = {
        question: [question.prompt, ...options].join('\n'),
        answer: String(question.answer),
        reason: trimText(answer.reason, 4000),
        memoryTip: trimText(answer.memoryTip, 4000),
        source: trimText(question.source, 1000),
        sources: sourceDetails([...(question.sources || []), ...(Array.isArray(answer.sources) ? answer.sources : [])]),
      }
    }
    recorded.push({ ...detail, poolNewEmpty: score.poolNew === 0, poolReviewEmpty: score.poolReview === 0 })
  }
  if (recorded.length) journal('answer', { roundId, answers: recorded })
  const count = db.prepare('SELECT count(*) AS n FROM lp_external_round_answers WHERE round_id=?').get(roundId).n
  const finished = count === questions.size
  if (finished) db.prepare('UPDATE lp_external_rounds SET finished=1 WHERE id=?').run(roundId)
  return { recorded: recorded.length, finished, progress: progress() }
}

function weekPlan(values) {
  if (!Array.isArray(values) || !values.length || values.length > 7) throw new Error('Provide up to seven study days')
  journal('week', { days: values })
  return { queued: values.length }
}

const actions = {
  status,
  claim: () => {
    const agent = trimText(first, 80)
    if (!agent) throw new Error('Give the name of the working app, e.g. Codex or Antigravity')
    journal('agent', { agent })
    return { agent }
  },
  add: () => addItems(readInput(first)),
  next: () => nextRound(first),
  answer: () => recordAnswers(first, readInput(second)),
  finish: () => {
    journal('finish', {})
    return { day: today, queued: true }
  },
  week: () => weekPlan(readInput(first)),
}
try {
  if (!Object.hasOwn(actions, command)) throw new Error('Commands: status, claim, add, next, answer, finish, week')
  const result = command === 'status' ? status() : transaction(actions[command])
  console.log(JSON.stringify(result))
} finally {
  db.close()
}
