import { gradingDecision, pendingItems } from './study-attempts.mjs'
// Shared SQLite study rules. Also copied into external study workspaces.
/** Tool result kind for the item pool behind a study task. */
function bankKind(table) {
  if (table === 'cards') return 'list'
  if (table === 'questions') return 'bank'
  return 'tree'
}

const STUDY_QUESTION_TABLES = ['questions', 'cards', 'points']

export function studyQuestionTable(tables, eligible = () => true) {
  return STUDY_QUESTION_TABLES.find((table) => tables.includes(table) && eligible(table))
}

export function clampMastery(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return 4
  return Math.min(10, Math.max(0, Math.round(number)))
}


function safeJson(text, fallback) {
  try { return JSON.parse(text) ?? fallback } catch { return fallback }
}

function dailyQuestionRows(conn, { table, tables, baseColumns, hasLearned, take, wantNew, wantReview, day }) {
  // Prefer items which can still count today. A focused request is never
  // reordered, and exhausted pools remain available for additional practice.
  const rank = day && tables.includes('lp_attempts') ? `EXISTS (SELECT 1 FROM lp_attempts a
    WHERE a.item=CAST(${table}.id AS TEXT) AND a.day=? AND
      (a.level>0 OR json_extract(a.result,'$.alreadyCounted')=1)) ASC, ` : ''
  const fetch = (where, order, limit, alreadyPicked = []) => {
    if (limit <= 0) return []
    const exclude = alreadyPicked.map(() => '?').join(',')
    const eligible = exclude ? where + ' AND id NOT IN (' + exclude + ')' : where
    return conn
      .prepare(`SELECT ${baseColumns} FROM ${table} WHERE ${eligible} ORDER BY ${rank}${order} LIMIT ?`)
      .all(...alreadyPicked.map((row) => row.id), ...(rank ? [day] : []), limit)
  }
  const newRows = hasLearned
    ? fetch('proficiency < 10 AND learned = 0', 'RANDOM()', wantNew)
    : []
  // Questions are ordered by the weakest knowledge point they cover.
  const reviewOrder =
    table === 'questions' && tables.includes('question_points') && tables.includes('points')
      ? "COALESCE((SELECT MIN(p.proficiency) FROM question_points qp JOIN points p ON p.id = qp.point_id WHERE qp.question_id = questions.id), proficiency) ASC, RANDOM()"
      : 'proficiency ASC, RANDOM()'
  const reviewRows = hasLearned
    ? fetch('proficiency < 10 AND learned = 1', reviewOrder, wantReview)
    : // Legacy knowledge base: one pool, weakest first.
      fetch('proficiency < 10', reviewOrder, take)
  // Fill a shortfall from the other pool so a round is never short.
  const room = Math.max(0, take - newRows.length - reviewRows.length)
  if (room > 0 && hasLearned) {
    reviewRows.push(...fetch('proficiency < 10 AND learned = 1', reviewOrder, room, reviewRows))
  }
  const roomNew = Math.max(0, take - newRows.length - reviewRows.length)
  if (roomNew > 0 && hasLearned) {
    newRows.push(...fetch('proficiency < 10 AND learned = 0', 'RANDOM()', roomNew, newRows))
  }
  return [...newRows, ...reviewRows].slice(0, take)
}

function requestedQuestionRows(conn, table, baseColumns, itemIds) {
  if (!Array.isArray(itemIds) || itemIds.length < 1 || itemIds.length > 20 ||
      itemIds.some((id) => typeof id !== 'string' || !id.trim())) {
    throw new Error('Provide 1–20 existing item IDs for a focused round')
  }
  const read = conn.prepare(`SELECT ${baseColumns} FROM ${table} WHERE id=? AND proficiency < 10`)
  return [...new Set(itemIds)].map((id) => read.get(id)).filter(Boolean)
}

export function selectKnowledgeQuestions(conn, { take, wantNew, wantReview, grading, itemIds, day, resume }) {
  const tables = conn.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((row) => row.name)
  const table = studyQuestionTable(tables)
  if (!table) throw new Error('knowledge.db needs a questions, cards or points table before questions can be asked')
  const columns = conn.prepare(`PRAGMA table_info(${table})`).all().map((row) => row.name)
  const hasLearned = columns.includes('learned')
  const label = table === 'cards' ? 'front' : table === 'questions' ? 'prompt' : 'title'
  const detail = table === 'cards' ? 'back' : table === 'questions' ? 'answer' : 'detail'
  const extraName = table === 'cards' ? 'extra' : 'explanation'
  const extra = columns.includes(extraName) ? extraName : 'NULL'
  const optionColumn = table === 'questions' && columns.includes('options') ? 'options' : 'NULL'
  const sourceColumn = columns.includes('source') ? 'source' : 'NULL'
  const baseColumns = `id, ${label} AS prompt, ${detail} AS answer, ${extra} AS extra, ${optionColumn} AS optionsRaw,
    proficiency, ${sourceColumn} AS source, ${hasLearned ? 'learned = 0' : '0'} AS isNew`
  let rows = itemIds === undefined
    ? dailyQuestionRows(conn, { table, tables, baseColumns, hasLearned, take, wantNew, wantReview, day })
    : requestedQuestionRows(conn, table, baseColumns, itemIds)
  if (resume && day && itemIds === undefined && tables.includes('lp_attempts')) {
    const pending = pendingItems(conn, take, day)
    if (pending.length) {
      const resumed = requestedQuestionRows(conn, table, baseColumns, pending)
      rows = [...resumed, ...rows.filter(row => !pending.includes(String(row.id)))].slice(0, take)
    }
  }
  const count = (where) => conn.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get().n
  const poolNew = hasLearned ? count('proficiency < 10 AND learned = 0') : 0
  const poolReview = count(`proficiency < 10${hasLearned ? ' AND learned = 1' : ''}`)
  const pickOptions = conn.prepare(
    `SELECT DISTINCT ${detail} AS answer FROM ${table} WHERE id<>? AND ${detail}<>? ORDER BY RANDOM() LIMIT 3`,
  )
  const sources = tables.includes('item_provenance') ?
    conn.prepare('SELECT detail FROM item_provenance WHERE kind=? AND item_id=? ORDER BY shelf_id, locator') : null
  return {
    kind: bankKind(table),
    grading,
    poolNew,
    poolReview,
    questions: rows.map((row) => ({
      itemId: row.id,
      prompt: row.prompt,
      answer: row.answer || '',
      extra: row.extra || '',
      source: row.source || '',
      sources: (sources?.all(table, String(row.id)) || []).map((entry) => safeJson(entry.detail, null)).filter(Boolean),
      isNew: Boolean(row.isNew),
      options:
        table === 'cards'
          ? shuffledOptions(row, pickOptions)
          : table === 'questions'
            ? (Array.isArray(safeJson(row.optionsRaw, [])) ? safeJson(row.optionsRaw, []) : [])
            : [],
    })),
  }
}

function shuffledOptions(row, pickOptions) {
  const options = pickOptions.all(row.id, row.answer).map((entry) => entry.answer)
  if (options.length === 0) return []
  options.splice(Math.floor(Math.random() * (options.length + 1)), 0, row.answer)
  return options
}

function applyMastery(conn, table, row, correct, hasLearned, at) {
  const previous = clampMastery(row.proficiency)
  const locked = previous === 0 && Date.parse(row.updated_at) + 3 * 86400000 > at.getTime()
  if (correct === null || (correct && locked)) {
    if (hasLearned) conn.prepare(`UPDATE ${table} SET learned=1 WHERE id=?`).run(row.id)
    return { next: previous, locked }
  }
  const next = clampMastery(previous + (correct ? 1 : -1))
  conn.prepare(`UPDATE ${table} SET proficiency=?, updated_at=?${hasLearned ? ', learned=1' : ''} WHERE id=?`)
    .run(next, at.toISOString(), row.id)
  return { next, locked }
}

export function scoreKnowledgeAnswer(conn, itemId, verdict, grading, at = new Date(), hintLevel = 0) {
  const correct = gradingDecision(verdict, hintLevel, grading)
  const neutral = correct === null
  const independent = verdict === 'correct' && hintLevel === 0
  const tables = conn.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((row) => row.name)
  const table = studyQuestionTable(tables)
  if (!table) throw new Error('知识库里没有 questions、cards 或 points 表')
  const columns = conn.prepare(`PRAGMA table_info(${table})`).all().map((row) => row.name)
  const hasLearned = columns.includes('learned')
  const label = table === 'cards' ? 'front' : table === 'questions' ? 'prompt' : 'title'
  const row = conn
    .prepare(
      `SELECT id, ${label} AS label, proficiency, updated_at${hasLearned ? ', learned' : ''} FROM ${table} WHERE id=?`,
    )
    .get(itemId)
  if (!row) throw new Error(`item not found: ${itemId}`)
  const isNew = hasLearned ? Number(row.learned) === 0 : false
  const { next, locked } = applyMastery(conn, table, row, correct, hasLearned && independent, at)
  // A question additionally moves the knowledge points it covers, so the
  // outline reflects what the answers showed.
  if (table === 'questions' && !neutral && tables.includes('question_points') && tables.includes('points')) {
    const links = conn.prepare('SELECT point_id FROM question_points WHERE question_id=?').all(itemId)
    if (links.length > 0) {
      const pointColumns = conn.prepare('PRAGMA table_info(points)').all().map((entry) => entry.name)
      const pointLearned = pointColumns.includes('learned')
      const readPoint = conn.prepare('SELECT id,proficiency,updated_at FROM points WHERE id=?')
      for (const link of links) {
        const point = readPoint.get(link.point_id)
        if (point) applyMastery(conn, 'points', point, correct, pointLearned && independent, at)
      }
    }
  }
  const newPool = hasLearned
    ? conn.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE proficiency < 10 AND learned = 0`).get().n
    : 0
  const reviewPool = conn
    .prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE proficiency < 10${hasLearned ? ' AND learned = 1' : ''}`)
    .get().n
  return { itemId, label: row.label, correct: neutral ? null : correct, verdict, grading, isNew, locked: Boolean(locked), mastered: next >= 10, poolNew: newPool, poolReview: reviewPool }
}
