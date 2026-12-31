/**
 * Host half of dsh-life-planner (v0.1 slice).
 *
 * Data lives in a local SQLite database (`node:sqlite`, built into Node 24, so
 * still no native dependency). The page reads and writes through the JSON route
 * below; the tools stay registered once with a per-step `when` condition, so a
 * session sees them only while its header switch is on.
 */

import { DatabaseSync, backup } from 'node:sqlite'
import z from '@deepseek-ai/schemastery'
import { spawn, spawnSync } from 'node:child_process'
import { closeSync, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readSync, readFileSync, readdirSync, renameSync, rmdirSync, unlinkSync, cpSync, writeFileSync, chmodSync, statSync, rmSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, extname, isAbsolute, join, relative as relativePath, resolve, sep, toNamespacedPath } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { createHash, randomUUID } from 'node:crypto'
import { fetchCalendarContext, deepSeekAdvice } from './src/host/daily-advice.js'
import { calendarAdvice, calendarWithWeather, mergeCalendarDays, shouldRefreshCalendar, shouldRetryWeather } from './src/host/calendar-advice.js'
import { validPolicy, present, countsForGoal, lookupAttempt, updateAttempt } from './src/host/study-attempts.mjs'
import { clampMastery, selectKnowledgeQuestions, studyQuestionTable } from './src/host/study-knowledge.mjs'
import { chooseStudyFolder, createExternalStudy, externalPresetSamples, readAgentSample, ExternalStudyInputError } from './src/host/external-study.mjs'
import { createExternalStudyPermissions } from './src/host/external-study-permissions.mjs'
import { createExternalStudyRequests } from './src/host/external-study-requests.mjs'
import { createExternalStudyTools, safeStudyPath } from './src/host/external-study-tools.mjs'
import { createStudyProfile, PROFILE_KINDS, StudyProfileInputError } from './src/host/study-profile.mjs'
import { createStudyGroups } from './src/host/study-groups.mjs'
import { groupCourseSchema, groupCourseToolNames, manageGroupCourse } from './src/host/study-course-tools.mjs'
import { WORKSPACE_ID, sourceDetails, trimText, validStudyDate, validWeekEntry } from './src/host/study-workspace-protocol.mjs'
import { macNotificationScript, sendWindowsToast } from './src/host/system-notifications.js'
import { createReminderQueue, isPeriodicReminder, latestPeriodicReminder } from './src/host/reminder-queue.js'
import { APPEARANCE_KEYS, BACKUP_REQUEST_LIMIT, PlannerBackupError, exportBackup, prepareBackup, validateImportedTaskGraph } from './src/host/planner-backup.js'
import { createNativeStudyAnswers } from './src/host/native-study-answers.js'
import { CHATGPT_STUDY_SESSION, createStudyActivity } from './src/host/study-activity.js'
import { isPlanningTool } from './src/host/planning-tool-names.mjs'
import { localPlannerWriter, registerLocalInstallation } from './src/host/local-installations.mjs'

export const inject = ['tools']

/**
 * Plugin-level switches live here so the plugin manager renders them; changing
 * them reloads the plugin, i.e. they are deliberately restart-time settings.
 */
export const Config = z.object({
  studyMode: z
    .boolean()
    .default(true)
    .description('学习模式（任务规划的子功能）：关闭后不再向会话提供 study_* 工具，学习功能整体停用'),
  studyPanel: z
    .boolean()
    .default(true)
    .description('学习页：关闭后学习页拉不到数据（子功能开关，重启生效）'),
})

let runtimeConfig = { studyMode: true, studyPanel: true, studyDailyMinutes: 60 }
let runtimeHost = 'dsh'

const HOME = process.env.DSH_HOME || join(homedir(), '.dsh')
let DATA_DIR, STUDY_WORKSPACES_DIR, DB_FILE, LEGACY_JSON, LEGACY_PLAN, BACKUP_DIR, BACKGROUND_DIR, BACKGROUND_IMAGES
function usePlannerPaths(dataDir, workspacesDir) {
  DATA_DIR = dataDir
  STUDY_WORKSPACES_DIR = workspacesDir
  DB_FILE = join(dataDir, 'data.db')
  LEGACY_JSON = join(dataDir, 'data.json')
  LEGACY_PLAN = join(dataDir, 'plan.md')
  BACKUP_DIR = join(dataDir, 'backups')
  BACKGROUND_DIR = join(dataDir, 'backgrounds')
  BACKGROUND_IMAGES = join(BACKGROUND_DIR, 'images')
}
usePlannerPaths(join(HOME, 'life-planner'), join(HOME, 'life-planner-workspaces'))
const MAX_BACKUPS = 20
const API_PREFIX = '/life-planner/api'
const TRASH_RESTORE_MS = 5 * 60000

/** Any kind other than the two container kinds behaves like a task. */
// One node type only: everything in the tree is a task. The kind column stays
// for old rows but is normalised to 'task' on startup.
function defaultStatus() {
  return 'todo'
}

function isTaskLike() {
  return true
}

/** Mastery is a 0-10 scale; anything else falls back to the initial 4. */
// Knowledge-base types: list (cards), tree (points), bank (questions + points).
const TEMPLATE_ALIASES = {
  list: 'list',
  'word-bank': 'list',
  tree: 'tree',
  outline: 'tree',
  bank: 'bank',
  'outline-bank': 'bank',
  'question-bank': 'bank',
  custom: 'custom',
  ingest: 'ingest',
  teaching: 'teaching',
}

const TEMPLATE_FILES = {
  list: 'word-bank.md',
  tree: 'outline.md',
  bank: 'outline-bank.md',
  custom: 'custom.md',
  ingest: 'ingest.md',
  teaching: 'teaching.md',
}

function normalizeTemplate(name) {
  return TEMPLATE_ALIASES[String(name || '')] || ''
}

/** Review spacing is derived from the mastery value after each completion. */
function reviewIntervalDays(mastery) {
  const value = clampMastery(mastery)
  if (value >= 10) return 0
  if (value <= 2) return 1
  if (value <= 4) return 2
  if (value <= 6) return 3
  if (value <= 8) return 5
  return 7
}

/** Null means "no more reviews": the topic is mastered. */
function scheduleReview(mastery, from = new Date()) {  const days = reviewIntervalDays(mastery)
  if (days <= 0) return null
  const next = new Date(from)
  next.setDate(next.getDate() + days)
  return next.toISOString()
}

/** Study days roll over at 04:00, matching most people's waking schedule. */
function studyDayKey(now = new Date()) {
  const date = new Date(now)
  if (date.getHours() < 4) date.setDate(date.getDate() - 1)
  return dayKeyOf(date)
}

function shiftDay(key, days) {
  const date = new Date(`${key}T12:00:00`)
  date.setDate(date.getDate() + days)
  return dayKeyOf(date)
}

function studyTaskState(row, now) {
  if (row.last_done_day === studyDayKey(now)) return 'done'
  if (row.scheduled && (!row.scheduled_at || Date.parse(row.scheduled_at) > now.getTime())) return 'todo'
  return 'doing'
}

/** Local calendar day key for plan rows. */
function dayKeyOf(date) {
  const value = new Date(date)
  const pad = (number) => String(number).padStart(2, '0')
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
}

const nowIso = () => new Date().toISOString()

/** Priorities are 0-9; 0-2 reads as low, 3-6 as medium, 7-9 as high. */
function clampPriority(value, fallback = 5) {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(9, Math.max(0, Math.round(number)))
}

/** Importers and the legacy JSON may still speak in the three words. */
function normalizePriority(value) {
  if (value === undefined || value === null || value === '') return null
  if (typeof value === 'string') {
    const word = value.trim().toLowerCase()
    if (word === 'high') return 8
    if (word === 'medium') return 5
    if (word === 'low') return 1
  }
  return clampPriority(value)
}

function newId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS items (
    id           TEXT PRIMARY KEY,
    kind         TEXT NOT NULL,
    title        TEXT NOT NULL,
    parent_id    TEXT,
    ord          INTEGER NOT NULL DEFAULT 0,
    note         TEXT NOT NULL DEFAULT '',
    status       TEXT,
    priority     TEXT,
    depends_on   TEXT NOT NULL DEFAULT '[]',
    due_at       TEXT,
    recurrence   TEXT,
    completed_at TEXT,
    completion_note TEXT,
    archived_at  TEXT,
    deleted_at   TEXT,
    created_at   TEXT NOT NULL,
    updated_at   TEXT,
    last_notified_at TEXT,
    defer_started_at TEXT,
    tags         TEXT NOT NULL DEFAULT '[]',
    task_type    TEXT,
    start_at     TEXT,
    location     TEXT
  );
  CREATE INDEX IF NOT EXISTS items_parent ON items(parent_id);
  CREATE INDEX IF NOT EXISTS items_due ON items(due_at);
  CREATE TABLE IF NOT EXISTS plan (
    id            TEXT PRIMARY KEY,
    title         TEXT NOT NULL,
    body_markdown TEXT NOT NULL DEFAULT '',
    updated_at    TEXT
  );
  CREATE TABLE IF NOT EXISTS session_flags (
    session_id TEXT PRIMARY KEY,
    enabled    INTEGER NOT NULL,
    planning_enabled INTEGER
  );
  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  -- The Web shell gets a fresh port (and therefore a fresh origin) on every
  -- launch, so appearance and saved skins must live here, not in localStorage.
  CREATE TABLE IF NOT EXISTS ui_state (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS notifications (
    id            TEXT PRIMARY KEY,
    item_id       TEXT NOT NULL,
    title         TEXT NOT NULL,
    due_at        TEXT,
    kind          TEXT,
    priority      TEXT,
    host_notified INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL,
    delivered_at  TEXT
  );
  CREATE TABLE IF NOT EXISTS trash (
    id          TEXT PRIMARY KEY,
    payload     TEXT NOT NULL,
    deleted_at  TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS subjects (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    note        TEXT NOT NULL DEFAULT '',
    exam_date   TEXT,
    created_at  TEXT NOT NULL,
    updated_at  TEXT
  );
  CREATE TABLE IF NOT EXISTS topics (
    id          TEXT PRIMARY KEY,
    subject_id  TEXT,
    title       TEXT NOT NULL,
    mastery     TEXT NOT NULL DEFAULT 'new',
    review_at   TEXT,
    lock_until  TEXT,
    mastered_at TEXT,
    note        TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL,
    updated_at  TEXT
  );
  CREATE TABLE IF NOT EXISTS study_plan (
    id          TEXT PRIMARY KEY,
    date        TEXT NOT NULL,
    subject_id  TEXT,
    topic_id    TEXT,
    title       TEXT NOT NULL DEFAULT '',
    kind        TEXT NOT NULL DEFAULT 'learn',
    minutes     INTEGER NOT NULL DEFAULT 30,
    done_at     TEXT,
    task_id     TEXT,
    created_at  TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS shelf_items (
    id          TEXT PRIMARY KEY,
    kind        TEXT NOT NULL,
    path        TEXT NOT NULL,
    title       TEXT NOT NULL DEFAULT '',
    tags        TEXT NOT NULL DEFAULT '[]',
    note        TEXT NOT NULL DEFAULT '',
    fetched_at  TEXT,
    listing     TEXT NOT NULL DEFAULT '[]',
    listing_truncated INTEGER NOT NULL DEFAULT 0,
    manual      INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS study_tasks (
    id             TEXT PRIMARY KEY,
    title          TEXT NOT NULL,
    workspace_path TEXT NOT NULL,
    template       TEXT NOT NULL DEFAULT 'word-bank',
    summary        TEXT NOT NULL DEFAULT '{}',
    item_id        TEXT,
    session_id     TEXT,
    last_done_day  TEXT,
    daily_target   INTEGER NOT NULL DEFAULT 15,
    daily_new      INTEGER NOT NULL DEFAULT 5,
    daily_review   INTEGER NOT NULL DEFAULT 10,
    created_at     TEXT NOT NULL,
    updated_at     TEXT
  );
  CREATE TABLE IF NOT EXISTS study_day_progress (
    task_id        TEXT NOT NULL,
    day            TEXT NOT NULL,
    answered       INTEGER NOT NULL DEFAULT 0,
    correct        INTEGER NOT NULL DEFAULT 0,
    answered_new   INTEGER NOT NULL DEFAULT 0,
    answered_review INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (task_id, day)
  );
  CREATE TABLE IF NOT EXISTS study_day_targets (
    task_id       TEXT NOT NULL,
    day           TEXT NOT NULL,
    target        INTEGER NOT NULL,
    target_new    INTEGER,
    target_review INTEGER,
    note          TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (task_id, day)
  );
  CREATE TABLE IF NOT EXISTS study_time_targets (
    day      TEXT PRIMARY KEY,
    minutes  INTEGER NOT NULL,
    note     TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS study_habits (
    day         TEXT PRIMARY KEY,
    started_at  TEXT,
    ended_at    TEXT,
    minutes     INTEGER NOT NULL DEFAULT 0,
    segments    INTEGER NOT NULL DEFAULT 1,
    updated_at  TEXT
  );
  CREATE TABLE IF NOT EXISTS study_activity (
    session_id TEXT NOT NULL,
    day        TEXT NOT NULL,
    hour       INTEGER NOT NULL,
    seconds    INTEGER NOT NULL DEFAULT 0,
    segments   INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (session_id, day, hour)
  );
  CREATE TABLE IF NOT EXISTS completion_events (
    kind       TEXT NOT NULL,
    item_id    TEXT NOT NULL,
    day        TEXT NOT NULL,
    at         TEXT NOT NULL,
    on_time    INTEGER,
    PRIMARY KEY (kind, item_id, day)
  );
  CREATE TABLE IF NOT EXISTS study_task_materials (
    task_id   TEXT NOT NULL,
    shelf_id  TEXT NOT NULL,
    PRIMARY KEY (task_id, shelf_id)
  );
  CREATE TABLE IF NOT EXISTS daily_tips (
    day         TEXT PRIMARY KEY,
    text        TEXT NOT NULL,
    created_at  TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS study_materials (
    plan_id     TEXT NOT NULL,
    shelf_id    TEXT NOT NULL,
    PRIMARY KEY (plan_id, shelf_id)
  );
  CREATE TABLE IF NOT EXISTS mistakes (
    id          TEXT PRIMARY KEY,
    subject_id  TEXT,
    topic_id    TEXT,
    question    TEXT NOT NULL,
    answer      TEXT NOT NULL DEFAULT '',
    reason      TEXT NOT NULL DEFAULT '',
    source      TEXT NOT NULL DEFAULT '',
    tags        TEXT NOT NULL DEFAULT '[]',
    review_at   TEXT,
    task_id     TEXT,
    item_id     TEXT,
    created_at  TEXT NOT NULL
  );
`

/** Reading JSON from a row must never take the whole list down. */
function safeJson(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback
  try {
    const parsed = JSON.parse(value)
    return parsed === null || parsed === undefined ? fallback : parsed
  } catch {
    return fallback
  }
}

function rowToItem(row) {
  if (!row) return undefined
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    parentId: row.parent_id || null,
    order: row.ord,
    boardOrder: row.board_order ?? undefined,
    recurrenceSourceId: row.recurrence_source_id ?? undefined,
    note: row.note || '',
    status: row.status || undefined,
    priority: row.priority === null || row.priority === undefined ? undefined : Number(row.priority),
    dependsOn: safeJson(row.depends_on, []),
    dueAt: row.due_at || undefined,
    recurrence: safeJson(row.recurrence, undefined),
    completedAt: row.completed_at || undefined,
    completionNote: row.completion_note || undefined,
    archivedAt: row.archived_at || undefined,
    deletedAt: row.deleted_at || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at || row.created_at,
    lastNotifiedAt: row.last_notified_at || undefined,
    deferStartedAt: row.defer_started_at || undefined,
    tags: safeJson(row.tags, []),
    taskType: row.task_type || undefined,
    startAt: row.start_at || undefined,
    location: row.location || undefined,
  }
}

/** Tags arrive as an array or a comma separated string; keep them short and unique. */
function normalizeTags(value) {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : []
  const out = []
  for (const entry of list) {
    const tag = String(entry || '').trim().slice(0, 24)
    if (tag && !out.includes(tag)) out.push(tag)
    if (out.length >= 20) break
  }
  return out
}

const ITEM_COLUMNS =
  'id, kind, title, parent_id, ord, note, status, priority, depends_on, due_at, recurrence, completed_at, completion_note, archived_at, deleted_at, created_at, updated_at, last_notified_at, defer_started_at, tags, task_type, start_at, location'

const DEFAULT_SETTINGS = {
  weekdayWindows: '10:00-13:00,19:00-02:00',
  weekendWindows: '10:00-02:00',
  leadTaskDays: 3,
  leadProjectDays: 8,
  notifyGapMinutes: 3,
  nonUrgentQuotaPerWindow: 2,
  maxDeferHours: 48,
  archiveAfterDays: 30,
  deleteAfterDays: 90,
  longTermReminderHours: 12,
  studyDailyMinutes: 60,
  maxRemindersPerWindow: 6,
  systemNotify: true,
  panelNotify: true,
  notificationHost: 'auto',
  dailyAdvice: true,
  gradingDefault: 'neutral', gradingPrompt: 'first',
  adviceRegion: '',
  calendarAutoRefresh: true,
  adviceRegionLocked: false,
  kindLabels: {},
  kinds: [
    { id: 'area', label: '领域' },
    { id: 'project', label: '项目' },
    { id: 'task', label: '任务' },
  ],
  taskTypes: ['学习', '工作', '生活', '其他'],
  tags: [],
  colorOverrides: {},
}

const DEV = process.env.LIFE_PLANNER_DEV === '1'

/**
 * The page can be closed while the Desktop app keeps running; only the
 * Electron main process can still raise a desktop notification then.
 * Resolved once, and absent outside Electron.
 */
let systemNotifier = null
let electronShell = null
try {
  // ESM has no `require`; Electron is reachable through createRequire instead.
  const electron = createRequire(import.meta.url)('electron')
  if (electron && typeof electron.Notification === 'function') systemNotifier = electron.Notification
  if (electron && electron.shell) electronShell = electron.shell
} catch {
  systemNotifier = null
  electronShell = null
}

/**
 * Reveal a shelf entry in the desktop: folders open in Explorer, files are
 * selected in their folder, pages open in the default browser.
 */
function openShelfTarget(item) {
  if (item.kind === 'url') {
    if (electronShell && typeof electronShell.openExternal === 'function') {
      electronShell.openExternal(item.path)
      return true
    }
    if (process.platform === 'win32') {
      // Never route a URL through cmd: `&`/`|`/`^` would be interpreted, and a
      // query string would break the launch. rundll32 hands it to the browser.
      if (!/^https?:\/\//i.test(String(item.path || ''))) return false
      return spawnDetached('rundll32.exe', ['url.dll,FileProtocolHandler', item.path], { windowsHide: true })
    }
    return spawnDetached(process.platform === 'darwin' ? 'open' : 'xdg-open', [item.path])
  }
  if (item.kind === 'file' && electronShell && typeof electronShell.showItemInFolder === 'function') {
    electronShell.showItemInFolder(item.path)
    return true
  }
  if (electronShell && typeof electronShell.openPath === 'function') {
    electronShell.openPath(item.path)
    return true
  }
  // The plugin host is not the Electron renderer, so shell out as a fallback.
  if (process.platform === 'win32') {
    const args = item.kind === 'file' ? [`/select,${item.path}`] : [item.path]
    return spawnDetached('explorer.exe', args)
  }
  if (process.platform === 'darwin') {
    return spawnDetached('open', item.kind === 'file' ? ['-R', item.path] : [item.path])
  }
  return spawnDetached('xdg-open', [item.path])
}

const BACKGROUND_MIME = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
}

/** Backgrounds live beside the database so a skin export stays small. */
const BACKGROUND_AREAS = ['planning', 'study']
const BACKGROUND_CHUNK_SIZE = 36 * 1024
const legacyBackgroundCache = new Map()
const PLUGIN_DIR = dirname(fileURLToPath(import.meta.url))
/** Bundled default background, used when the appearance asks for it. */
const DEFAULT_BACKGROUND = join(PLUGIN_DIR, 'assets', 'default-background.webp')
const DEFAULT_BACKGROUND_URL = `${API_PREFIX}/background?area=default&v=1`

function requireBackgroundArea(area) {
  const value = String(area || '')
  if (!BACKGROUND_AREAS.includes(value)) throw new Error(`unknown background area: ${value}`)
  return value
}

function backgroundFile(area) {
  if (!BACKGROUND_AREAS.includes(String(area || ''))) return null
  if (!existsSync(BACKGROUND_DIR)) return null
  for (const ext of Object.keys(BACKGROUND_MIME)) {
    const file = join(BACKGROUND_DIR, `${area}.${ext}`)
    if (existsSync(file)) return file
  }
  return null
}

function backgroundUrl(area) {
  const file = backgroundFile(area)
  if (!file) return null
  return `${API_PREFIX}/background?area=${area}&v=${Math.round(statSync(file).mtimeMs)}`
}

function backgroundAssetPath(name) {
  const match = /^([a-f0-9]{64})\.([a-z]+)$/.exec(String(name || ''))
  return match && Object.hasOwn(BACKGROUND_MIME, match[2]) ? join(BACKGROUND_IMAGES, name) : null
}

const backupImages = {
  legacy(area) {
    const source = backgroundFile(area)
    return source && { buffer: readFileSync(source), ext: extname(source).slice(1) }
  },
  asset(name) {
    const source = backgroundAssetPath(name)
    return source && existsSync(source) ? readFileSync(source) : null
  },
}

function saveBackgroundAsset(buffer, ext) {
  const name = createHash('sha256').update(buffer).digest('hex') + '.' + ext
  mkdirSync(BACKGROUND_IMAGES, { recursive: true })
  const target = backgroundAssetPath(name)
  if (!existsSync(target)) {
    const temporary = join(BACKGROUND_IMAGES, randomUUID() + '.tmp')
    try {
      writeFileSync(temporary, buffer, { flag: 'wx' })
      renameSync(toNamespacedPath(temporary), toNamespacedPath(target))
    } finally {
      if (existsSync(temporary)) unlinkSync(temporary)
    }
  }
  return `${API_PREFIX}/background?asset=${name}`
}

function validSkinChoice(choice) {
  return typeof choice === 'string' &&
    (/^builtin:[a-z][a-z0-9-]{0,31}$/.test(choice) || /^user:[^\u0000-\u001f]{1,24}$/u.test(choice))
}

function legacyBackgroundAsset(area) {
  const file = backgroundFile(area)
  if (!file) return null
  const stat = statSync(file)
  const previous = legacyBackgroundCache.get(file)
  if (previous?.mtime === stat.mtimeMs && previous.size === stat.size) return previous.url
  let url
  try {
    url = saveBackgroundAsset(readFileSync(file), extname(file).slice(1))
  } catch {
    return null
  }
  legacyBackgroundCache.set(file, { mtime: stat.mtimeMs, size: stat.size, url })
  return url
}

function saveBackgroundImage(rawArea, dataUrl, forPreset = false) {
  const area = requireBackgroundArea(rawArea)
  const match = /^data:image\/([a-zA-Z+]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl || ''))
  if (!match) throw new Error('不支持的图片数据')
  const raw = match[1].toLowerCase()
  const ext = raw === 'jpeg' ? 'jpg' : raw
  if (!BACKGROUND_MIME[ext]) throw new Error(`不支持的图片类型：${ext}`)
  const buffer = Buffer.from(match[2], 'base64')
  if (forPreset) return { area, url: saveBackgroundAsset(buffer, ext) }
  mkdirSync(BACKGROUND_DIR, { recursive: true })
  for (const previous of Object.keys(BACKGROUND_MIME)) {
    const file = join(BACKGROUND_DIR, `${area}.${previous}`)
    if (existsSync(file)) unlinkSync(file)
  }
  const target = join(BACKGROUND_DIR, `${area}.${ext}`)
  writeFileSync(target, buffer)
  return { area, path: target, url: `${API_PREFIX}/background?area=${area}&v=${Date.now()}` }
}

function clearBackgroundImage(rawArea) {
  const area = requireBackgroundArea(rawArea)
  for (const ext of Object.keys(BACKGROUND_MIME)) {
    const file = join(BACKGROUND_DIR, `${area}.${ext}`)
    if (existsSync(file)) unlinkSync(file)
  }
  return { area, cleared: true }
}

function openBackgroundFolder() {
  mkdirSync(BACKGROUND_DIR, { recursive: true })
  if (process.platform === 'win32') spawnDetached('explorer.exe', [BACKGROUND_DIR])
  else if (process.platform === 'darwin') spawnDetached('open', [BACKGROUND_DIR])
  else spawnDetached('xdg-open', [BACKGROUND_DIR])
  return { dir: BACKGROUND_DIR }
}

/** Locate the `pdftotext` binary; TeX Live ships one on Windows. */function findPdfToText() {
  const envPath = process.env.DSH_PDFTOTEXT
  if (envPath && existsSync(envPath)) return envPath
  const lookup = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['pdftotext'], {
    encoding: 'utf8',
    windowsHide: true,
  })
  if (lookup.status === 0 && String(lookup.stdout || '').trim()) return 'pdftotext'
  const direct = [
    'D:\\Program Files (x86)\\texlive\\2026\\bin\\windows\\pdftotext.exe',
    '/usr/bin/pdftotext',
    '/usr/local/bin/pdftotext',
    // Homebrew used to live in /usr/local; Apple Silicon installs under /opt.
    '/opt/homebrew/bin/pdftotext',
    '/opt/local/bin/pdftotext',
  ]
  for (const candidate of direct) {
    if (existsSync(candidate)) return candidate
  }
  try {
    const base = 'D:\\Program Files (x86)\\texlive'
    if (existsSync(base)) {
      for (const year of readdirSync(base)) {
        const path = join(base, year, 'bin', 'windows', 'pdftotext.exe')
        if (existsSync(path)) return path
      }
    }
  } catch {
    // No TeX Live install; fall through to null.
  }
  return null
}

function spawnDetached(command, args, options = {}) {
  try {
    const child = spawn(command, args, { detached: true, stdio: 'ignore', ...options })
    child.on('error', () => {})
    child.unref()
    return true
  } catch {
    return false
  }
}

async function hostNotify(title, body, reminderId) {
  const tag = reminderId ? 'lp' + createHash('sha256').update(reminderId).digest('hex').slice(0, 12) : undefined
  if (process.platform === 'win32') return sendWindowsToast(title, body, spawn, runtimeHost, tag)
  if (systemNotifier) {
    try {
      const toast = new systemNotifier({ title, body, silent: false })
      toast.show()
      return { sent: true }
    } catch {
      // Fall through to the platform notifier.
    }
  }
  return { sent: await platformNotify(title, body) }
}

/**
 * The DSH desktop Host runs under `ELECTRON_RUN_AS_NODE`, so `require('electron')`
 * is unavailable there, so desktop hosts need a platform notifier.
 * macOS still has a native notifier on every install: `osascript` posts a user
 * notification through Notification Center without extra permissions.
 */
const OSASCRIPT = '/usr/bin/osascript'

function notificationCommand(command, args, env = process.env) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: 'ignore', windowsHide: true, timeout: 10000, env })
    child.once('error', () => resolve(false))
    child.once('exit', (code) => resolve(code === 0))
  })
}

function platformNotify(title, body) {
  if (process.platform === 'linux') return notificationCommand('notify-send', ['--', title, body])
  if (process.platform !== 'darwin' || !existsSync(OSASCRIPT)) return false
  return notificationCommand(OSASCRIPT, ['-e', macNotificationScript(title, body)])
}

/**
 * macOS ships PDFKit but no `pdftotext`. JavaScript for Automation reaches
 * PDFKit through `ObjC`, which is real text extraction (embedded fonts, CID and
 * CJK included) with nothing to install.
 */
const PDFKIT_READER = `ObjC.import("PDFKit");
ObjC.import("Foundation");
function run(argv) {
  var doc = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(argv[0]));
  if (!doc) return "";
  var pages = [];
  for (var i = 0; i < Number(doc.pageCount); i++) {
    pages.push(ObjC.unwrap(doc.pageAtIndex(i).string) || "");
  }
  return JSON.stringify(pages);
}`

function pdfKitText(target) {
  if (process.platform !== 'darwin' || !existsSync(OSASCRIPT)) return null
  let result
  try {
    result = spawnSync(OSASCRIPT, ['-l', 'JavaScript', '-e', PDFKIT_READER, target], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      timeout: 120000,
      windowsHide: true,
    })
  } catch {
    return null
  }
  if (result.error || result.status !== 0) return null
  const pages = safeJson(result.stdout, null)
  return Array.isArray(pages) ? pages.join('\f') : null
}

/** PDF text plus the engine that produced it; throws when no engine works. */
function readPdfText(target) {
  const binary = findPdfToText()
  if (binary) {
    const result = spawnSync(binary, ['-layout', '-enc', 'UTF-8', target, '-'], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
    })
    if (result.error) throw new Error(`pdftotext failed: ${result.error.message}`)
    if (result.status !== 0) {
      throw new Error(`pdftotext exited with ${result.status}: ${String(result.stderr || '').slice(0, 400)}`)
    }
    return { text: String(result.stdout || ''), engine: 'pdftotext' }
  }
  const native = pdfKitText(target)
  if (native !== null) return { text: native, engine: 'pdfkit' }
  throw new Error(
    'PDF 取文不可用：macOS 用系统 PDFKit（本机 osascript 不可用），其它系统请安装 pdftotext（brew install poppler）',
  )
}

/** "10:00-13:00,19:00-02:00" -> list of minute ranges; an end before the start wraps past midnight. */
function parseWindows(text) {
  if (typeof text !== 'string') return null
  const ranges = []
  for (const part of text.split(',').map((range) => range.trim()).filter(Boolean)) {
    const match = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/.exec(part)
    if (!match) return null
    const [sh, sm, eh, em] = match.slice(1).map(Number)
    if (sh > 23 || eh > 23 || sm > 59 || em > 59) return null
    ranges.push({ start: sh * 60 + sm, end: eh * 60 + em })
  }
  return ranges
}


/** Reminder interval (minutes) for the time left until the deadline. */
function intervalMinutesLeft(msLeft) {
  const hours = msLeft / 3600000
  if (hours < 0) return 120
  if (hours > 168) return 4320
  if (hours > 72) return 1440
  if (hours > 24) return 720
  if (hours > 12) return 240
  if (hours > 3) return 120
  if (hours > 1) return 30
  return 10
}

/** Import a pre-SQLite `data.json` / `plan.md` once, then park the old files. */
function migrateLegacy(db) {
  if (!existsSync(LEGACY_JSON)) return false
  let parsed
  try {
    parsed = JSON.parse(readFileSync(LEGACY_JSON, 'utf8'))
  } catch {
    return false
  }
  const stamp = nowIso().replace(/[:.]/g, '-')
  const insert = db.prepare(
    `INSERT OR IGNORE INTO items (${ITEM_COLUMNS}) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  )
  db.exec('BEGIN')
  try {
    for (const item of Array.isArray(parsed.items) ? parsed.items : []) {
      insert.run(
        item.id,
        item.kind,
        item.title,
        item.parentId || null,
        item.order || 0,
        item.note || '',
        item.status || null,
        normalizePriority(item.priority),
        JSON.stringify(item.dependsOn || []),
        item.dueAt || null,
        item.recurrence ? JSON.stringify(item.recurrence) : null,
        item.completedAt || null,
        item.completionNote || null,
        item.archivedAt || null,
        item.deletedAt || null,
        item.createdAt || nowIso(),
        item.updatedAt || item.createdAt || nowIso(),
        item.lastNotifiedAt || null,
        item.deferStartedAt || null,
        JSON.stringify(normalizeTags(item.tags)),
        item.taskType || null,
        item.startAt || null,
        item.location || null,
      )
    }
    const plan = parsed.plan || {}
    db.prepare('INSERT OR REPLACE INTO plan (id,title,body_markdown,updated_at) VALUES (?,?,?,?)').run(
      'plan',
      plan.title || '规划书',
      plan.bodyMarkdown || '',
      plan.updatedAt || null,
    )
    for (const [sessionId, enabled] of Object.entries(parsed.sessionToolFlags || {})) {
      if (enabled === true) {
        db.prepare('INSERT OR REPLACE INTO session_flags (session_id,enabled) VALUES (?,1)').run(sessionId)
      }
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  renameSync(LEGACY_JSON, `${LEGACY_JSON}.migrated-${stamp}`)
  if (existsSync(LEGACY_PLAN)) renameSync(LEGACY_PLAN, `${LEGACY_PLAN}.migrated-${stamp}`)
  return true
}

function createStore({ backupOnOpen = true } = {}) {
  mkdirSync(DATA_DIR, { recursive: true })
  const db = new DatabaseSync(DB_FILE)
  db.exec('PRAGMA busy_timeout = 5000')
  // Keep a rollback snapshot before the first launch with the new schema.
  const previous = db.prepare('PRAGMA table_info(items)').all()
  if (previous.length && !previous.some((column) => column.name === 'board_order')) {
    try {
      mkdirSync(BACKUP_DIR, { recursive: true })
      const stamp = nowIso().replace(/[:.]/g, '-')
      db.prepare('VACUUM INTO ?').run(join(BACKUP_DIR, `data-${stamp}-before-0.9.38.db`))
    } catch (error) {
      console.error('[life-planner] could not save the pre-upgrade database snapshot', error)
    }
  }
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA synchronous = NORMAL')
  db.exec('PRAGMA foreign_keys = ON')
  db.exec(SCHEMA)
  if (!db.prepare('PRAGMA table_info(session_flags)').all().some((column) => column.name === 'planning_enabled')) {
    db.exec('ALTER TABLE session_flags ADD COLUMN planning_enabled INTEGER')
  }
  // Older databases predate updated_at; adding it in place keeps the file.
  const columns = db.prepare('PRAGMA table_info(items)').all().map((column) => column.name)
  if (!columns.includes('updated_at')) db.exec('ALTER TABLE items ADD COLUMN updated_at TEXT')
  if (!columns.includes('last_notified_at')) db.exec('ALTER TABLE items ADD COLUMN last_notified_at TEXT')
  if (!columns.includes('defer_started_at')) db.exec('ALTER TABLE items ADD COLUMN defer_started_at TEXT')
  if (!columns.includes('tags')) db.exec("ALTER TABLE items ADD COLUMN tags TEXT NOT NULL DEFAULT '[]'")
  if (!columns.includes('task_type')) db.exec('ALTER TABLE items ADD COLUMN task_type TEXT')
  if (!columns.includes('start_at')) db.exec('ALTER TABLE items ADD COLUMN start_at TEXT')
  if (!columns.includes('location')) db.exec('ALTER TABLE items ADD COLUMN location TEXT')
  if (!columns.includes('board_order')) db.exec('ALTER TABLE items ADD COLUMN board_order INTEGER')
  if (!columns.includes('recurrence_source_id')) db.exec('ALTER TABLE items ADD COLUMN recurrence_source_id TEXT')
  db.exec('CREATE INDEX IF NOT EXISTS items_recurrence_source ON items(recurrence_source_id)')
  const subjectColumns = db.prepare('PRAGMA table_info(subjects)').all().map((column) => column.name)
  if (!subjectColumns.includes('exam_date')) db.exec('ALTER TABLE subjects ADD COLUMN exam_date TEXT')
  if (!subjectColumns.includes('position')) db.exec('ALTER TABLE subjects ADD COLUMN position INTEGER')
  const topicColumns = db.prepare('PRAGMA table_info(topics)').all().map((column) => column.name)
  if (!topicColumns.includes('lock_until')) db.exec('ALTER TABLE topics ADD COLUMN lock_until TEXT')
  if (!topicColumns.includes('mastered_at')) db.exec('ALTER TABLE topics ADD COLUMN mastered_at TEXT')
  const shelfColumns = db.prepare('PRAGMA table_info(shelf_items)').all().map((column) => column.name)
  // One node type only: fold legacy area/project/custom rows into plain tasks.
  if (db.prepare("SELECT COUNT(*) AS n FROM items WHERE kind<>'task'").get().n > 0) {
    db.exec("UPDATE items SET kind='task', status=COALESCE(status,'todo') WHERE kind<>'task'")
  }  if (shelfColumns.length > 0 && !shelfColumns.includes('listing')) {
    db.exec("ALTER TABLE shelf_items ADD COLUMN listing TEXT NOT NULL DEFAULT '[]'")
  }
  if (shelfColumns.length > 0 && !shelfColumns.includes('manual')) {
    db.exec('ALTER TABLE shelf_items ADD COLUMN manual INTEGER NOT NULL DEFAULT 0')
  }
  if (shelfColumns.length > 0 && !shelfColumns.includes('listing_truncated')) {
    db.exec('ALTER TABLE shelf_items ADD COLUMN listing_truncated INTEGER NOT NULL DEFAULT 0')
  }
  const studyTaskColumns = db.prepare('PRAGMA table_info(study_tasks)').all().map((column) => column.name)
  if (!studyTaskColumns.includes('scheduled')) db.exec('ALTER TABLE study_tasks ADD COLUMN scheduled INTEGER NOT NULL DEFAULT 0')
  if (!studyTaskColumns.includes('scheduled_at')) db.exec('ALTER TABLE study_tasks ADD COLUMN scheduled_at TEXT')
  if (!studyTaskColumns.includes('grading')) db.exec("ALTER TABLE study_tasks ADD COLUMN grading TEXT NOT NULL DEFAULT 'neutral'")
  if (!studyTaskColumns.includes('subject_id')) {
    db.exec('BEGIN')
    try {
      db.exec('ALTER TABLE study_tasks ADD COLUMN subject_id TEXT REFERENCES subjects(id) ON DELETE SET NULL')
      if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='study_subject_tasks'").get()) {
        // A task may have had several links. Carry forward its most recent link
        // and retain the old relation table for recovery.
        db.exec(`UPDATE study_tasks SET subject_id=(
          SELECT link.subject_id FROM study_subject_tasks AS link JOIN subjects ON subjects.id=link.subject_id
          WHERE link.task_id=study_tasks.id ORDER BY link.rowid DESC LIMIT 1
        )`)
      }
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  if (studyTaskColumns.length > 0 && !studyTaskColumns.includes('session_id')) {
    db.exec('ALTER TABLE study_tasks ADD COLUMN session_id TEXT')
  }
  if (studyTaskColumns.length > 0 && !studyTaskColumns.includes('last_done_day')) {
    db.exec('ALTER TABLE study_tasks ADD COLUMN last_done_day TEXT')
  }
  if (studyTaskColumns.length > 0 && !studyTaskColumns.includes('daily_target')) {
    db.exec('ALTER TABLE study_tasks ADD COLUMN daily_target INTEGER NOT NULL DEFAULT 10')
  }
  const needsNew = studyTaskColumns.length > 0 && !studyTaskColumns.includes('daily_new')
  const needsReview = studyTaskColumns.length > 0 && !studyTaskColumns.includes('daily_review')
  if (needsNew) db.exec('ALTER TABLE study_tasks ADD COLUMN daily_new INTEGER NOT NULL DEFAULT 5')
  if (needsReview) db.exec('ALTER TABLE study_tasks ADD COLUMN daily_review INTEGER NOT NULL DEFAULT 10')
  if (needsNew || needsReview) {
    // Existing tasks only had one number: split it 1/3 new, 2/3 review.
    db.exec(
      'UPDATE study_tasks SET daily_new = MAX(1, CAST(daily_target * 0.34 AS INTEGER)), daily_review = MAX(1, daily_target - MAX(1, CAST(daily_target * 0.34 AS INTEGER)))',
    )
  }
  const progressColumns = db.prepare('PRAGMA table_info(study_day_progress)').all().map((column) => column.name)
  if (progressColumns.length > 0 && !progressColumns.includes('answered_new')) {
    db.exec('ALTER TABLE study_day_progress ADD COLUMN answered_new INTEGER NOT NULL DEFAULT 0')
  }
  if (progressColumns.length > 0 && !progressColumns.includes('answered_review')) {
    db.exec('ALTER TABLE study_day_progress ADD COLUMN answered_review INTEGER NOT NULL DEFAULT 0')
  }
  for (const column of ['tracked_attempts','independent_correct','hinted','hinted_correct','recovered_independent']) {
    if (!progressColumns.includes(column)) db.exec('ALTER TABLE study_day_progress ADD COLUMN ' + column + ' INTEGER NOT NULL DEFAULT 0')
  }
  const dayTargetColumns = db.prepare('PRAGMA table_info(study_day_targets)').all().map((column) => column.name)
  if (dayTargetColumns.length > 0 && !dayTargetColumns.includes('target_new')) {
    db.exec('ALTER TABLE study_day_targets ADD COLUMN target_new INTEGER')
  }
  if (dayTargetColumns.length > 0 && !dayTargetColumns.includes('target_review')) {
    db.exec('ALTER TABLE study_day_targets ADD COLUMN target_review INTEGER')
  }
  // One task per session: duplicates came from the same session registering
  // twice, so keep the richest row and make the database refuse a second one.
  try {
    const dupes = db
      .prepare(
        `SELECT session_id FROM study_tasks
          WHERE session_id IS NOT NULL AND session_id <> ''
          GROUP BY session_id HAVING COUNT(*) > 1`,
      )
      .all()
    for (const dupe of dupes) {
      const rows = db
        .prepare(
          "SELECT id FROM study_tasks WHERE session_id=? ORDER BY (item_id IS NOT NULL) DESC, (summary<>'{}') DESC, updated_at DESC",
        )
        .all(dupe.session_id)
      for (const extra of rows.slice(1)) {
        db.prepare('DELETE FROM study_tasks WHERE id=?').run(extra.id)
        db.prepare('DELETE FROM study_task_materials WHERE task_id=?').run(extra.id)
      }
    }
  } catch (error) {
    console.warn('[life-planner] could not dedupe study tasks', error)
  }
  // The guard is created separately so a failed clean-up can never skip it.
  try {
    db.exec(
      "CREATE UNIQUE INDEX IF NOT EXISTS ux_study_tasks_session ON study_tasks(session_id) WHERE session_id IS NOT NULL AND session_id <> ''",
    )
  } catch (error) {
    console.warn('[life-planner] could not create the study task session index', error)
  }
  // Mistakes remember which study task and which workspace item produced them.
  const mistakeColumns = db.prepare('PRAGMA table_info(mistakes)').all().map((column) => column.name)
  if (mistakeColumns.length > 0 && !mistakeColumns.includes('task_id')) {
    db.exec('ALTER TABLE mistakes ADD COLUMN task_id TEXT')
  }
  if (mistakeColumns.length > 0 && !mistakeColumns.includes('item_id')) {
    db.exec('ALTER TABLE mistakes ADD COLUMN item_id TEXT')
  }
  if (!mistakeColumns.includes('provenance')) db.exec("ALTER TABLE mistakes ADD COLUMN provenance TEXT NOT NULL DEFAULT '[]'")
  if (!mistakeColumns.includes('attempt_id')) db.exec('ALTER TABLE mistakes ADD COLUMN attempt_id TEXT')
  if (!mistakeColumns.includes('hint_level')) db.exec('ALTER TABLE mistakes ADD COLUMN hint_level INTEGER')
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS mistake_attempt ON mistakes(task_id,attempt_id) WHERE attempt_id IS NOT NULL')
  if (!mistakeColumns.includes('memory_tip')) db.exec("ALTER TABLE mistakes ADD COLUMN memory_tip TEXT NOT NULL DEFAULT ''")
  // Mastery moved from four words to a 0-10 number.
  db.exec(
    "UPDATE topics SET mastery = CASE mastery WHEN 'new' THEN '4' WHEN 'learning' THEN '5' WHEN 'review' THEN '3' WHEN 'mastered' THEN '10' ELSE mastery END WHERE mastery IN ('new','learning','review','mastered')",
  )
  const notificationColumns = db.prepare('PRAGMA table_info(notifications)').all().map((column) => column.name)
  if (!notificationColumns.includes('kind')) db.exec('ALTER TABLE notifications ADD COLUMN kind TEXT')
  if (!notificationColumns.includes('priority')) db.exec('ALTER TABLE notifications ADD COLUMN priority TEXT')
  if (!notificationColumns.includes('host_notified')) db.exec('ALTER TABLE notifications ADD COLUMN host_notified INTEGER NOT NULL DEFAULT 0')
  if (!notificationColumns.includes('host_attempts')) db.exec('ALTER TABLE notifications ADD COLUMN host_attempts INTEGER NOT NULL DEFAULT 0')
  if (!notificationColumns.includes('claim_until')) db.exec('ALTER TABLE notifications ADD COLUMN claim_until INTEGER NOT NULL DEFAULT 0')
  const adviceColumns = db.prepare('PRAGMA table_info(daily_tips)').all().map((column) => column.name)
  if (!adviceColumns.includes('source')) db.exec("ALTER TABLE daily_tips ADD COLUMN source TEXT NOT NULL DEFAULT 'legacy'")
  if (!adviceColumns.includes('model_attempted')) db.exec('ALTER TABLE daily_tips ADD COLUMN model_attempted INTEGER NOT NULL DEFAULT 0')
  if (!adviceColumns.includes('region')) db.exec("ALTER TABLE daily_tips ADD COLUMN region TEXT NOT NULL DEFAULT ''")
  // Priorities are 0-9 now; older rows hold the three words.
  db.exec(
    "UPDATE items SET priority = CASE priority WHEN 'high' THEN '8' WHEN 'medium' THEN '5' WHEN 'low' THEN '1' ELSE priority END WHERE priority IN ('high','medium','low')",
  )
  migrateLegacy(db)

  const itemReadColumns = ITEM_COLUMNS + ', board_order, recurrence_source_id'
  const allItems = () => db.prepare(`SELECT ${itemReadColumns} FROM items`).all().map(rowToItem)
  const getItem = (id) => rowToItem(db.prepare(`SELECT ${itemReadColumns} FROM items WHERE id = ?`).get(id))

  function isDone(item) {
    return Boolean(item && item.completedAt)
  }

  function studyMirror(row, item, now) {
    const state = studyTaskState(row, now)
    const startAt = state === 'todo' ? row.scheduled_at || undefined : undefined
    const dueAt = state === 'todo' ? undefined : new Date(studyDayKey(now) + 'T20:00:00').toISOString()
    const recordedToday = item.completedAt && studyDayKey(new Date(item.completedAt)) === studyDayKey(now)
    const completedAt = state === 'done' ? (recordedToday ? item.completedAt : row.updated_at || now.toISOString()) : undefined
    return { ...item, startAt, dueAt, completedAt, status: state === 'todo' ? 'todo' : 'doing', studyState: state }
  }

  function plannerIndex(now = new Date()) {
    const mirrors = new Map(db.prepare('SELECT * FROM study_tasks WHERE item_id IS NOT NULL').all().map((row) => [row.item_id, row]))
    const legacy = new Set(db.prepare('SELECT task_id FROM study_plan WHERE task_id IS NOT NULL').all().map((row) => row.task_id))
    const items = allItems().filter((item) => !item.deletedAt).map((item) => {
      const mirror = mirrors.get(item.id)
      if (mirror) return studyMirror(mirror, item, now)
      return legacy.has(item.id) ? { ...item, legacyStudy: true } : item
    })
    return { items, mirrors, now, ...buildIndex(items) }
  }

  function derive(item, index) {
    const done = isDone(item)
    const archived = Boolean(item.archivedAt)
    // A parent task waits for its own descendants; explicit prerequisites that
    // are descendants add nothing, so duplicate ids collapse below.
    const explicit = (item.dependsOn || []).filter((dep) => {
      const node = index.byId.get(dep)
      return node && !isDone(node)
    })
    const below = index.unfinishedIds.get(item.id) || []
    const blockedBy = item.studyState ? [] : Array.from(new Set([...explicit, ...below]))
    const blocked = !item.studyState && !done && (item.status === 'blocked' || blockedBy.length > 0)
    return {
      done, archived, blocked, blockedBy, deleted: Boolean(item.deletedAt),
      boardColumn: boardColumn(item, blocked, index.now),
      studyManaged: Boolean(item.studyState || item.legacyStudy),
      studyTask: Boolean(item.studyState),
    }
  }

  /** One pass over the tree: children lookup plus every unfinished descendant id. */
  function buildIndex(items) {
    const byId = new Map(items.map((entry) => [entry.id, entry]))
    const children = new Map()
    for (const item of items) {
      const key = item.parentId || null
      if (!children.has(key)) children.set(key, [])
      children.get(key).push(item)
    }
    const unfinishedIds = new Map()
    const visited = new Set()
    const walk = (item) => {
      const ids = []
      if (visited.has(item.id)) return ids
      visited.add(item.id)
      for (const child of children.get(item.id) || []) {
        const below = walk(child)
        if (!isDone(child)) ids.push(child.id)
        for (const id of below) ids.push(id)
      }
      unfinishedIds.set(item.id, ids)
      return ids
    }
    for (const root of children.get(null) || []) walk(root)
    // Orphans (a parent that no longer exists) still need an entry.
    for (const item of items) if (!unfinishedIds.has(item.id)) walk(item)
    return { byId, unfinishedIds, children }
  }

  function boardColumn(item, blocked, now) {
    if (item.studyState) return item.studyState
    if (isDone(item)) return 'done'
    if (blocked) return 'blocked'
    if (item.status === 'doing' || item.status === 'active') return 'doing'
    if (item.status === 'paused') return 'todo'
    return item.startAt && Date.parse(item.startAt) <= now.getTime() ? 'doing' : 'todo'
  }

  function boardCompare(a, b, now) {
    const overdue = (item) => Number(Boolean(item.dueAt && !isDone(item) && Date.parse(item.dueAt) < now))
    return (a.boardOrder ?? Infinity) - (b.boardOrder ?? Infinity) ||
      overdue(b) - overdue(a) || (b.priority ?? 5) - (a.priority ?? 5) ||
      (a.dueAt || '~').localeCompare(b.dueAt || '~') || a.id.localeCompare(b.id)
  }

  function validateParent(itemId, parentId, nextDependencies) {
    if (!parentId) return
    const parent = getItem(parentId)
    if (!parent) throw new Error(`parent not found: ${parentId}`)
    let cursor = parentId
    const seen = new Set()
    while (cursor && !seen.has(cursor)) {
      if (cursor === itemId) throw new Error('不能把节点移动到它自己或它的子节点下面')
      seen.add(cursor)
      const row = getItem(cursor)
      cursor = row ? row.parentId : null
    }
    if (wouldCycle(parentId, itemId, nextDependencies)) throw new Error('不能移动：父子任务和前置依赖会形成循环')
  }

  function view(item) {
    const index = plannerIndex()
    const current = index.byId.get(item.id) || item
    const merged = { ...item, ...current, derived: derive(current, index) }
    // Tool results must be lossless JSON: drop absent fields instead of
    // handing `undefined` to the harness.
    const out = {}
    for (const [key, value] of Object.entries(merged)) {
      if (value !== undefined) out[key] = value
    }
    return out
  }

  /**
   * Hard deletes must not leave dangling references behind: plan rows,
   * mistakes, notifications and study-task mirrors all point at item ids.
   */
  function purgeItemReferences(itemId) {
    const id = String(itemId || '')
    if (!id) return
    db.prepare('DELETE FROM notifications WHERE item_id=?').run(id)
    db.prepare('UPDATE mistakes SET item_id=NULL WHERE item_id=?').run(id)
    db.prepare('UPDATE study_plan SET task_id=NULL WHERE task_id=?').run(id)
    db.prepare('UPDATE study_tasks SET item_id=NULL WHERE item_id=?').run(id)
  }

  /** Every study-task method starts with the same lookup and error. */
  function requireStudyTaskRow(id) {
    const row = db.prepare('SELECT * FROM study_tasks WHERE id=?').get(id)
    if (!row) throw new Error(`study task not found: ${id}`)
    return row
  }

  function studyTaskAtWorkspace(path) {
    const exact = db.prepare('SELECT * FROM study_tasks WHERE workspace_path=?').get(path)
    if (exact) return exact
    const target = realpathSync(path)
    return db.prepare('SELECT * FROM study_tasks').all().find((task) => {
      try { return !relativePath(target, realpathSync(task.workspace_path)) } catch { return false }
    })
  }

  function policy(task) {
    return validPolicy(task.grading) ? task.grading : readSettings().gradingDefault
  }

  function requireConversationStudyTask(id) {
    const row = requireStudyTaskRow(id)
    if (studyGroups.member.get(id)) throw new Error('该任务由学习分组管理，请从分组工作区继续学习')
    if (externalStudy.forTask(id)?.shared) {
      const tool = runtimeHost === 'chatgpt' ? 'life_planner_course_round' : 'study_group_course'
      throw new Error(`该任务与外部 Agent 共用，请使用 ${tool} 获取占用后继续学习`)
    }
    if (externalStudy.isManaged(id)) throw new Error('该任务由外部工作区管理，请在对应文件夹中继续学习')
    return row
  }

  function practiceStats(rows) {
    const total = key => rows.reduce((sum, row) => sum + row[key], 0)
    return { attempts: total('tracked_attempts'), independentCorrect: total('independent_correct'),
      hinted: total('hinted'), hintedCorrect: total('hinted_correct'), recoveredIndependent: total('recovered_independent') }
  }

  function appendStudyProgress(taskId, day, score) {
    const { isNew, correct, credited, hintLevel, verdict } = score
    // Keep legacy events out of hint statistics. Only count a successful
    // answer, even if the pending event was written before the upgrade.
    const tracked = typeof credited === 'boolean'
    const count = countsForGoal(score)
    db.prepare('INSERT INTO study_day_progress (task_id,day,answered,correct,answered_new,answered_review)' +
      ' VALUES (?,?,1,?,?,?) ON CONFLICT(task_id,day) DO UPDATE SET' +
      ' answered=answered+1, correct=correct+excluded.correct,' +
      ' answered_new=answered_new+excluded.answered_new, answered_review=answered_review+excluded.answered_review')
      .run(taskId, day, Number(correct === true), Number(count && isNew), Number(count && !isNew))
    if (tracked) db.prepare(`UPDATE study_day_progress SET tracked_attempts=tracked_attempts+1,
      independent_correct=independent_correct+?, hinted=hinted+?, hinted_correct=hinted_correct+?,
      recovered_independent=recovered_independent+? WHERE task_id=? AND day=?`)
      .run(Number(hintLevel === 0 && verdict === 'correct'), Number(hintLevel > 0),
        Number(hintLevel > 0 && verdict === 'correct'), Number(Boolean(score.recoveredIndependent)), taskId, day)
  }

  function syncStudyMirror(row, now) {
    if (!row.item_id) return
    const item = getItem(row.item_id)
    if (!item) return
    const next = studyMirror(row, item, now)
    if (item.status === next.status && item.startAt === next.startAt &&
      item.dueAt === next.dueAt && item.completedAt === next.completedAt) return
    db.prepare('UPDATE items SET status=?, start_at=?, due_at=?, completed_at=?, updated_at=? WHERE id=?')
      .run(next.status, next.startAt ?? null, next.dueAt ?? null, next.completedAt ?? null, now.toISOString(), item.id)
  }

  function finishStudyDayAt(taskId, answeredAt, now = answeredAt, day = studyDayKey(answeredAt)) {
    const row = requireStudyTaskRow(taskId)
    write(() => {
      const stamp = answeredAt.toISOString()
      db.prepare('INSERT OR IGNORE INTO completion_events VALUES (?,?,?,?,?)').run('study', taskId, day, stamp, null)
      if (row.last_done_day && row.last_done_day >= day) return
      if (day === studyDayKey(now)) {
        // Offline work may arrive after the user deferred this task. Keep the
        // recorded progress without overriding their current schedule.
        if (studyTaskState(row, now) === 'todo') return
        db.prepare('UPDATE study_tasks SET last_done_day=?, scheduled=0, scheduled_at=NULL, updated_at=? WHERE id=?')
          .run(day, now.toISOString(), taskId)
        syncStudyMirror({ ...row, last_done_day: day, scheduled: 0, scheduled_at: null }, now)
        if (row.item_id) reminders.forget(row.item_id)
      } else {
        db.prepare('UPDATE study_tasks SET last_done_day=? WHERE id=?').run(day, taskId)
      }
    })
    return { taskId, day, doneToday: true }
  }

  function writeStudySchedule(row, future, scheduledAt, now) {
    db.prepare('UPDATE study_tasks SET scheduled=?, scheduled_at=?, updated_at=? WHERE id=?')
      .run(Number(future), scheduledAt, now.toISOString(), row.id)
    syncStudyMirror({ ...row, scheduled: future, scheduled_at: scheduledAt }, now)
    if (future) {
      studyGroups.deferCourse(row.id, now)
      if (row.item_id) reminders.forget(row.item_id)
    }
  }

  function refreshStudyTaskShare(id) {
    externalStudy.syncTask(id)
    if (studyGroups.member.get(id)) studyGroups.sync()
  }

  function visibleItems(now = new Date()) {
    const index = plannerIndex(now)
    return index.items.map((item) => ({ ...item, derived: derive(item, index) }))
  }

  function snapshot(now) {
    return { plan: readPlan(), items: visibleItems(now) }
  }

  function readPlan() {
    const row = db.prepare('SELECT title, body_markdown, updated_at FROM plan WHERE id = ?').get('plan')
    if (!row) {
    return { title: '规划书', updatedAt: '', bodyMarkdown: '' }
    }
    return { title: row.title, updatedAt: row.updated_at || '', bodyMarkdown: row.body_markdown || '' }
  }

  function wouldCycle(itemId, dependencyId, nextDependencies) {
    const index = buildIndex(allItems().filter((item) => !item.deletedAt))
    const seen = new Set()
    const stack = [dependencyId]
    while (stack.length > 0) {
      const current = stack.pop()
      if (current === itemId) return true
      if (seen.has(current)) continue
      seen.add(current)
      const node = index.byId.get(current)
      const prerequisites = current === dependencyId && Array.isArray(nextDependencies) ? nextDependencies : node?.dependsOn || []
      for (const next of prerequisites) stack.push(next)
      for (const child of index.children.get(current) || []) stack.push(child.id)
    }
    return false
  }

  const studyTrackers = new Map()
  let writeDepth = 0
  const write = (operation, immediate = false) => {
    // Reentrant transactions: an inner call joins the outer one with a savepoint
    // instead of failing with "cannot start a transaction within a transaction".
    const nested = writeDepth > 0
    const savepoint = `sp_${writeDepth}`
    if (nested) db.exec(`SAVEPOINT ${savepoint}`)
    else db.exec(immediate ? 'BEGIN IMMEDIATE' : 'BEGIN')
    writeDepth += 1
    try {
      const result = operation()
      if (nested) db.exec(`RELEASE ${savepoint}`)
      else db.exec('COMMIT')
      return result
    } catch (error) {
      try {
        if (nested) db.exec(`ROLLBACK TO ${savepoint}; RELEASE ${savepoint}`)
        else db.exec('ROLLBACK')
      } catch {
        // The transaction may already be gone; the original error matters more.
      }
      throw error
    } finally {
      writeDepth -= 1
    }
  }

  function readSettings() {
    const rows = db.prepare('SELECT key, value FROM settings').all()
    const stored = {}
    for (const row of rows) {
      try {
        stored[row.key] = JSON.parse(row.value)
      } catch {
        stored[row.key] = row.value
      }
    }
    return { ...DEFAULT_SETTINGS, ...stored }
  }

  // Numeric settings are clamped here, not trusted from the page: a cleared
  // input used to save 0 and wipe everything immediately.
  const SETTING_LIMITS = {
    leadTaskDays: [0, 60],
    leadProjectDays: [0, 120],
    notifyGapMinutes: [1, 720],
    nonUrgentQuotaPerWindow: [0, 50],
    maxRemindersPerWindow: [1, 50],
    maxDeferHours: [0, 720],
    archiveAfterDays: [1, 3650],
    deleteAfterDays: [7, 3650],
    longTermReminderHours: [0, 720],
    studyDailyMinutes: [5, 600],
  }

  function saveSettings(patch) {
    const entries = []
    for (const [key, value] of Object.entries(patch || {})) {
      if (!Object.hasOwn(DEFAULT_SETTINGS, key)) continue
      if (key === 'gradingDefault' && !validPolicy(value)) throw new Error('Invalid grading default')
      if (key === 'gradingPrompt' && !['first','always','never'].includes(value)) throw new Error('Invalid grading prompt')
      if (key === 'adviceRegion') {
        if (typeof value === 'string') entries.push([key, value.trim().slice(0, 80)])
        continue
      }
      if (['calendarAutoRefresh', 'adviceRegionLocked', 'dailyAdvice', 'systemNotify', 'panelNotify'].includes(key) && typeof value !== 'boolean') continue
      if (key === 'notificationHost' && !['auto', 'dsh', 'chatgpt'].includes(value)) continue
      if (['weekdayWindows', 'weekendWindows'].includes(key) && !parseWindows(value)) {
        throw new Error('无效的提醒时段 / Invalid reminder window')
      }
      const limits = SETTING_LIMITS[key]
      if (limits) {
        const number = Number(value)
        if (!Number.isFinite(number)) continue
        entries.push([key, Math.min(limits[1], Math.max(limits[0], Math.round(number)))])
      } else {
        entries.push([key, value])
      }
    }
    write(() => {
      for (const [key, value] of entries) {
        db.prepare('INSERT OR REPLACE INTO settings (key,value) VALUES (?,?)').run(key, JSON.stringify(value))
      }
      if (patch.systemNotify === false || patch.panelNotify === false) reminders.mutePending(patch, nowIso())
    })
    return readSettings()
  }

  const reminders = createReminderQueue(db, { readSettings, send: DEV ? null : hostNotify, newId })

  function pushNotification(item, now, kind, budget) {
    write(() => {
      reminders.enqueue(item, now, kind)
      db.prepare('UPDATE items SET last_notified_at=?, defer_started_at=NULL WHERE id=?').run(now.toISOString(), item.id)
      store.saveUiState('reminder-budget', budget)
    })
  }

  /**
   * One scan drives three jobs: age-based archiving, age-based deletion, and at
   * most one reminder delivery (the caller runs it every minute).
   */
  function scan(now = new Date()) {
    const settings = readSettings()
    for (const [id, tracker] of studyTrackers) {
      if (now.getTime() - tracker.at > 60000) studyTrackers.delete(id)
    }
    const stampOf = (item) => new Date(item.updatedAt || item.createdAt).getTime()
    const archiveAfter = Math.max(1, Number(settings.archiveAfterDays) || DEFAULT_SETTINGS.archiveAfterDays)
    const deleteAfter = Math.max(7, archiveAfter, Number(settings.deleteAfterDays) || DEFAULT_SETTINGS.deleteAfterDays)
    const archiveCutoff = now.getTime() - archiveAfter * 86400000
    const deleteCutoff = now.getTime() - deleteAfter * 86400000

    // Study entries never remind: an overdue one simply slides to the current
    // study day, and the tutor raises it in conversation instead.
    const todayKey = studyDayKey(now)
    write(() => {
      const due = db.prepare('SELECT * FROM study_tasks WHERE scheduled=1 AND scheduled_at<=?')
        .all(now.toISOString())
      for (const task of due) {
        writeStudySchedule(task, false, null, now)
        if (task.item_id) reminders.enqueue({ id: task.item_id, title: task.title }, now, 'study')
      }
    })
    for (const row of db
      .prepare('SELECT id, task_id FROM study_plan WHERE done_at IS NULL AND date < ?')
      .all(todayKey)) {
      write(() => {
        db.prepare('UPDATE study_plan SET date=? WHERE id=?').run(todayKey, row.id)
        if (row.task_id) {
          db.prepare('UPDATE items SET due_at=? WHERE id=?').run(
            new Date(`${todayKey}T20:00:00`).toISOString(),
            row.task_id,
          )
        }
      })
    }
    const planTaskIds = new Set(
      db
        .prepare('SELECT task_id FROM study_plan WHERE task_id IS NOT NULL')
        .all()
        .map((row) => row.task_id),
    )
    // Study-conversation nodes are daily work: refresh their deadline, reopen them
    // for a new day, and never take part in overdue reminders.
    const studyRows = db.prepare('SELECT * FROM study_tasks WHERE item_id IS NOT NULL').all()
    const studyMirrorIds = new Set(studyRows.map((row) => row.item_id))
    for (const id of studyMirrorIds) planTaskIds.add(id)
    write(() => {
      for (const task of studyRows) syncStudyMirror(task, now)
    })

    const all = allItems()
    write(() => {
      for (const item of all) {
        if (studyMirrorIds.has(item.id)) continue
        if (item.archivedAt) {
          if (stampOf(item) < deleteCutoff) {
            db.prepare('DELETE FROM items WHERE id=?').run(item.id)
            purgeItemReferences(item.id)
          }
        } else if (item.completedAt && stampOf(item) < archiveCutoff) {
          db.prepare('UPDATE items SET archived_at=? WHERE id=?').run(now.toISOString(), item.id)
        }
      }
      db.prepare('DELETE FROM notifications WHERE delivered_at IS NOT NULL AND created_at < ?').run(
        new Date(now.getTime() - 30 * 86400000).toISOString(),
      )
      // The undo window is minutes; old trash rows only bloat the file.
      db.prepare('DELETE FROM trash WHERE deleted_at < ?').run(
        new Date(now.getTime() - 86400000).toISOString(),
      )
      db.prepare('DELETE FROM daily_tips WHERE day < ?').run(
        studyDayKey(new Date(now.getTime() - 30 * 86400000)),
      )
    })

    if (settings.systemNotify === false && settings.panelNotify === false) return
    const minutes = now.getHours() * 60 + now.getMinutes()
    const today = dayKeyOf(now)
    const yesterday = shiftDay(today, -1)
    const windows = (day) => parseWindows(day === 0 || day === 6 ? settings.weekendWindows : settings.weekdayWindows) || []
    const overnight = windows((now.getDay() + 6) % 7).find(({ start, end }) => end < start && minutes < end)
    const range = overnight || windows(now.getDay()).find(({ start, end }) => minutes >= start && (end < start || minutes < end))
    if (!range) return
    const key = `${overnight ? yesterday : today}-${range.start}-${range.end}`
    // The scheduler may move between apps mid-window. Carry the last send
    // and both quotas with the queue, even if the task has since been closed.
    const budget = store.readUiState('reminder-budget')
    const windowSent = budget?.key === key ? budget.nonUrgent : 0
    const windowTotal = budget?.key === key ? budget.total : 0
    const elapsed = now.getTime() - budget?.at
    const gap = Number(settings.notifyGapMinutes) * 60000
    if (elapsed >= 0 && elapsed < gap) return

    const candidates = []
    const longTermMs = Number(settings.longTermReminderHours) * 3600000
    const currentItems = allItems()
    const parents = new Set(currentItems.filter((item) => !item.archivedAt).map((item) => item.parentId))
    for (const item of currentItems) {
      if (!isTaskLike(item.kind) || item.completedAt || item.archivedAt) continue
      if (planTaskIds.has(item.id)) continue
      if (item.startAt && Date.parse(item.startAt) > now.getTime()) continue
      if (reminders.waiting(item.id, now)) continue
      const last = item.lastNotifiedAt ? new Date(item.lastNotifiedAt).getTime() : 0
      if (isPeriodicReminder(item.recurrence)) {
        const scheduledAt = latestPeriodicReminder(item, now)
        if (scheduledAt !== null && last < scheduledAt) {
          const due = Date.parse(item.dueAt)
          candidates.push({ item, due: Number.isFinite(due) ? due : Number.MAX_SAFE_INTEGER,
            urgent: Number.isFinite(due) && due - now.getTime() <= 3 * 86400000 })
        }
        continue
      }
      if (!item.dueAt) {
        if (longTermMs <= 0) continue
        // Long-term work has no deadline to count down; it recurs on its own
        // cadence and queues behind anything that is actually due.
        if (last && now.getTime() - last < longTermMs) continue
        candidates.push({ item, due: Number.MAX_SAFE_INTEGER, urgent: false })
        continue
      }
      const due = new Date(item.dueAt).getTime()
      if (Number.isNaN(due)) continue
      const remaining = due - now.getTime()
      const daysLeft = remaining / 86400000
      // A short task's lead is half the span it was given, not half of what is
      // left — using the remainder would push the first reminder to zero.
      const span = Math.max(60000, due - new Date(item.createdAt).getTime())
      const leadMinutes =
        item.remindLeadMinutes != null
          ? Number(item.remindLeadMinutes)
          : daysLeft <= 3
            ? Math.min(120, Math.max(15, Math.floor(span / 120000)))
            : (item.kind === 'project' || parents.has(item.id) ? Number(settings.leadProjectDays) : Number(settings.leadTaskDays)) * 1440
      if (remaining > leadMinutes * 60000) continue
      const interval = intervalMinutesLeft(remaining) * 60000
      if (last && now.getTime() - last < interval) continue
      candidates.push({ item, due, urgent: remaining <= 3 * 86400000 })
    }
    candidates.sort((a, b) => a.due - b.due)

    const quota = Number(settings.nonUrgentQuotaPerWindow)
    const cap = Math.max(1, Number(settings.maxRemindersPerWindow) || 6)
    const maxDefer = Number(settings.maxDeferHours) * 3600000
    const overdueDefer = (candidate) =>
      candidate.item.deferStartedAt &&
      now.getTime() - new Date(candidate.item.deferStartedAt).getTime() > maxDefer

    // A per-window ceiling applies to urgent reminders too: with many overdue
    // tasks the gap alone still produces a notification every few minutes.
    const chosen = candidates.find(
      (candidate) => windowTotal < cap && (candidate.urgent || windowSent < quota || overdueDefer(candidate)),
    )

    // Anything skipped for quota remembers when it started waiting, so the 48h
    // ceiling can promote it later.
    for (const candidate of candidates) {
      if (candidate === chosen || candidate.urgent || candidate.item.deferStartedAt) continue
      write(() =>
        db.prepare('UPDATE items SET defer_started_at=? WHERE id=?').run(now.toISOString(), candidate.item.id),
      )
    }

    if (!chosen) return
    pushNotification(chosen.item, now, chosen.item.dueAt ? 'short' : 'long', {
      key, at: now.getTime(), total: windowTotal + 1, nonUrgent: windowSent + Number(!chosen.urgent),
    })
  }

  let storeClosed = false
  const store = {
    close() {
      if (storeClosed) return
      storeClosed = true
      reminders.close()
      db.close()
    },
    snapshot,
    view,
    readPlan,
    allItems,
    getItem,
    /** A task's type is its top-level ancestor: 学习, 工作, 生活… */
    deriveTaskType(parentId) {
      let current = parentId
      let top = null
      let guard = 0
      while (current && guard < 64) {
        const row = db.prepare('SELECT id, title, parent_id FROM items WHERE id=?').get(current)
        if (!row) break
        top = row
        current = row.parent_id
        guard += 1
      }
      return top && top.title ? String(top.title).slice(0, 24) : undefined
    },

    addItem(input) {
      const kind = 'task'
      const title = String(input.title || '').trim()
      if (!title) throw new Error('title is required')
      const order = db
        .prepare('SELECT COUNT(*) AS n FROM items WHERE COALESCE(parent_id, \'\') = ?')
        .get(input.parentId || '').n
      const item = {
        id: newId(kind),
        kind,
        title,
        parentId: input.parentId || null,
        order,
        note: input.note || '',
        status: defaultStatus(kind),
        priority: isTaskLike(kind) ? clampPriority(input.priority) : undefined,
        dependsOn: [],
        dueAt: input.dueAt || undefined,
        startAt: input.startAt || undefined,
        location: input.location ? String(input.location).slice(0, 60) : undefined,
        recurrence: input.recurrence || undefined,
        tags: normalizeTags(input.tags),
        taskType: input.taskType
          ? String(input.taskType).slice(0, 24)
          : this.deriveTaskType(input.parentId),
        createdAt: nowIso(),
      }
      item.updatedAt = item.createdAt
      write(() => {
        db
          .prepare(`INSERT INTO items (${ITEM_COLUMNS}) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
          .run(
            item.id,
            item.kind,
            item.title,
            item.parentId,
            item.order,
            item.note,
            item.status || null,
            item.priority ?? null,
            '[]',
            item.dueAt || null,
            item.recurrence ? JSON.stringify(item.recurrence) : null,
            null,
            null,
            null,
            null,
            item.createdAt,
            item.createdAt,
            null,
            null,
            JSON.stringify(item.tags),
            item.taskType || null,
            item.startAt || null,
            item.location || null,
          )
        if (input.dependsOn !== undefined) item.dependsOn = this.depends(item.id, input.dependsOn).dependsOn
      })
      return item
    },
    updateItem(id, patch) {
      const item = getItem(id)
      if (!item) throw new Error(`item not found: ${id}`)
      const mirror = db.prepare('SELECT id FROM study_tasks WHERE item_id=?').get(id)
      const next = { ...item }
      for (const key of ['title', 'note', 'dueAt', 'parentId', 'status', 'kind']) {
        if (patch[key] !== undefined) next[key] = patch[key]
      }
      if (patch.priority !== undefined) {
        next.priority = normalizePriority(patch.priority)
      }
      if (patch.tags !== undefined) next.tags = normalizeTags(patch.tags)
      if (patch.startAt !== undefined) next.startAt = patch.startAt || undefined
      if (mirror) {
        next.status = item.status
        next.startAt = item.startAt
        next.dueAt = item.dueAt
      } else if (next.startAt !== item.startAt && patch.status === undefined && item.status !== 'blocked') {
        next.status = 'todo'
      }
      if (patch.location !== undefined) {
        next.location = patch.location ? String(patch.location).slice(0, 60) : undefined
      }
      if (patch.recurrence !== undefined) {
        next.recurrence = mirror ? item.recurrence : patch.recurrence && patch.recurrence.freq ? patch.recurrence : undefined
      }
      if (patch.taskType !== undefined) {
        next.taskType = patch.taskType ? String(patch.taskType).slice(0, 24) : undefined
      }
      // Category belongs to the task. An explicit edit or a category drop can change it.
      if (next.kind !== item.kind) {
        // A status belongs to a kind: a container has none, a task has 'todo'.
        next.status = defaultStatus(next.kind)
      }
      next.kind = 'task'
      if ((next.parentId || null) !== (item.parentId || null)) {
        validateParent(id, next.parentId, patch.dependsOn)
        // Reparenting appends to the new sibling list instead of keeping an
        // order number that may already belong to another child there.
        next.order = db
          .prepare("SELECT COUNT(*) AS n FROM items WHERE COALESCE(parent_id, '') = ?")
          .get(next.parentId || '').n
      }
      const stamp = nowIso()
      write(() => {
        db
          .prepare(
            `UPDATE items SET kind=?, title=?, note=?, status=?, priority=?, due_at=?, recurrence=?, start_at=?, location=?, parent_id=?, ord=?, updated_at=?, tags=?, task_type=? WHERE id=?`,
          )
          .run(
            next.kind,
            next.title,
            next.note || '',
            next.status || null,
            next.priority ?? null,
            next.dueAt || null,
            next.recurrence ? JSON.stringify(next.recurrence) : null,
            next.startAt || null,
            next.location || null,
            next.parentId || null,
            next.order || 0,
            stamp,
            JSON.stringify(normalizeTags(next.tags)),
            next.taskType || null,
            id,
          )
        if (mirror && next.title !== item.title) {
          db.prepare('UPDATE study_tasks SET title=?, updated_at=? WHERE id=?').run(next.title, stamp, mirror.id)
        }
        if (next.startAt !== item.startAt || (next.dueAt || null) !== (item.dueAt || null) ||
            JSON.stringify(next.recurrence) !== JSON.stringify(item.recurrence)) {
          reminders.forget(id)
          db.prepare('UPDATE items SET last_notified_at=NULL, defer_started_at=NULL WHERE id=?').run(id)
        }
        if (patch.dependsOn !== undefined) next.dependsOn = this.depends(id, patch.dependsOn).dependsOn
      })
      return { ...next, updatedAt: stamp }
    },
    /** Tasks referenced by a study conversation are managed there, not in the tree. */
    isPlanTask(id) {
      if (db.prepare('SELECT 1 AS hit FROM study_plan WHERE task_id=?').get(id)) return true
      return Boolean(db.prepare('SELECT 1 AS hit FROM study_tasks WHERE item_id=?').get(id))
    },
    complete(id, done, note, force, allowPlanTask = false) {
      const item = getItem(id)
      if (!item) throw new Error(`item not found: ${id}`)
      const managed = this.isPlanTask(id)
      if (!allowPlanTask && managed) {
        throw new Error('学习任务由学习进度管理，不能手动更改完成状态')
      }
      if (done) {
        // Completion is gated on the same structure the tree shows: unfinished
        // descendants and unfinished explicit prerequisites. The caller may
        // force it after showing the user what is still open.
        const index = plannerIndex()
        const below = index.unfinishedIds.get(id) || []
        const deps = (item.dependsOn || []).filter((dep) => {
          const node = index.byId.get(dep)
          return node && !isDone(node) && !below.includes(dep)
        })
        if (!force && (below.length > 0 || deps.length > 0)) {
          const describe = (ids) =>
            ids.map((entryId) => ({ id: entryId, title: (index.byId.get(entryId) || {}).title || '' }))
          return {
            blocked: true,
            item: view(item),
            blockers: { children: describe(below), depends: describe(deps) },
          }
        }
      }
      const completedAt = done ? nowIso() : null
      write(() => {
        db
          .prepare('UPDATE items SET completed_at=?, completion_note=?, updated_at=? WHERE id=?')
          .run(completedAt, done && note !== undefined ? note : null, nowIso(), id)
        if (done && !item.completedAt && !managed) {
          const onTime = item.dueAt ? Number(Date.parse(completedAt) <= Date.parse(item.dueAt)) : null
          db.prepare('INSERT OR IGNORE INTO completion_events VALUES (?,?,?,?,?)')
            .run('task', id, studyDayKey(new Date(completedAt)), completedAt, onTime)
        }
        if (done) reminders.forget(id)
      })
      // Return the stored completion note and timestamps.
      const stored = getItem(id)
      return stored ? { ...stored, derived: undefined } : { ...item, completedAt: completedAt || undefined }
    },
    archive(id) {
      const item = getItem(id)
      if (!item) throw new Error(`item not found: ${id}`)
      if (db.prepare('SELECT 1 FROM study_tasks WHERE item_id=?').get(id)) throw new Error('不能从规划归档学习任务')
      const archivedAt = nowIso()
      write(() => {
        db.prepare('UPDATE items SET archived_at=?, updated_at=? WHERE id=?').run(archivedAt, archivedAt, id)
        reminders.forget(id)
      })
      return { ...item, archivedAt }
    },
    restore(id) {
      const item = getItem(id)
      if (!item) throw new Error(`item not found: ${id}`)
      // A restored node rejoins its old parent, unless that parent is gone or
      // still archived — then it surfaces at the root instead of vanishing.
      const parent = item.parentId ? getItem(item.parentId) : null
      const nextParent = parent && !parent.archivedAt ? item.parentId : null
      const order = db
        .prepare("SELECT COUNT(*) AS n FROM items WHERE COALESCE(parent_id, '') = ? AND id <> ?")
        .get(nextParent || '', id).n
      const stamp = nowIso()
      write(() =>
        db
          .prepare('UPDATE items SET archived_at=NULL, parent_id=?, ord=?, updated_at=? WHERE id=?')
          .run(nextParent, order, stamp, id),
      )
      return { ...item, archivedAt: undefined, parentId: nextParent, order, updatedAt: stamp }
    },
    depends(id, dependsOn) {
      const item = getItem(id)
      if (!item) throw new Error(`item not found: ${id}`)
      if (!Array.isArray(dependsOn) && dependsOn != null) throw new Error('invalid dependencies')
      const next = []
      for (const dep of new Set(dependsOn || [])) {
        if (dep === id) throw new Error('依赖不能指向自己')
        if (!getItem(dep)) throw new Error(`前置任务不存在：${dep}`)
        if (wouldCycle(id, dep)) throw new Error(`不能添加循环依赖：${id} -> ${dep}`)
        next.push(dep)
      }
      write(() =>
        db.prepare('UPDATE items SET depends_on=?, updated_at=? WHERE id=?').run(JSON.stringify(next), nowIso(), id),
      )
      return { ...item, dependsOn: next }
    },
    move(id, parentId, beforeId, taskType) {
      const item = getItem(id)
      if (!item) throw new Error(`item not found: ${id}`)
      if (taskType != null && typeof taskType !== 'string') throw new Error('任务类别无效')
      const nextType = taskType === undefined ? item.taskType : taskType?.slice(0, 24) || undefined
      const changeType = nextType !== item.taskType
      if (changeType && nextType !== '学习' && db.prepare('SELECT 1 FROM study_tasks WHERE item_id=?').get(id)) {
        throw new Error('学习任务需保留在学习类别')
      }
      const nextParent = parentId || null
      if (nextParent === id) throw new Error('不能把节点移动到它自己下面')
      if (nextParent !== item.parentId) validateParent(id, nextParent)
      const siblings = db
        .prepare("SELECT id FROM items WHERE COALESCE(parent_id, '') = ? AND id <> ? ORDER BY ord, created_at")
        .all(nextParent || '', id)
        .map((row) => row.id)
      let at = beforeId ? siblings.indexOf(beforeId) : -1
      if (at < 0) at = siblings.length
      siblings.splice(at, 0, id)
      write(() => {
        db.prepare('UPDATE items SET parent_id=?, ord=? WHERE id=?').run(nextParent, at, id)
        if (changeType) {
          db.prepare('UPDATE items SET task_type=?, updated_at=? WHERE id=?').run(nextType || null, nowIso(), id)
        }
        siblings.forEach((siblingId, position) => {
          db.prepare('UPDATE items SET ord=? WHERE id=?').run(position, siblingId)
        })
      })
      return getItem(id)
    },
    deleteItem(id) {
      const item = getItem(id)
      if (!item) throw new Error(`item not found: ${id}`)
      if (db.prepare('SELECT 1 FROM study_tasks WHERE item_id=?').get(id)) throw new Error('不能从规划删除学习任务')
      const all = allItems()
      const children = all
        .filter((entry) => entry.parentId === id)
        .sort((a, b) => (a.order || 0) - (b.order || 0))
      const siblings = all
        .filter((entry) => (entry.parentId || null) === (item.parentId || null) && entry.id !== id)
        .sort((a, b) => (a.order || 0) - (b.order || 0))
        .map((entry) => entry.id)
      const at = Math.min(item.order || 0, siblings.length)
      // Deleting a node promotes its children into its own slot, so a subtree
      // never disappears by accident.
      const sequence = [...siblings.slice(0, at), ...children.map((child) => child.id), ...siblings.slice(at)]
      write(() => {
        for (const child of children) {
          db.prepare('UPDATE items SET parent_id=?, updated_at=? WHERE id=?').run(
            item.parentId || null,
            nowIso(),
            child.id,
          )
        }
        sequence.forEach((siblingId, position) => {
          db.prepare('UPDATE items SET ord=? WHERE id=?').run(position, siblingId)
        })
        for (const entry of all) {
          if (!entry.dependsOn || !entry.dependsOn.includes(id)) continue
          const nextDeps = entry.dependsOn.filter((dep) => dep !== id)
          db.prepare('UPDATE items SET depends_on=?, updated_at=? WHERE id=?').run(
            JSON.stringify(nextDeps),
            nowIso(),
            entry.id,
          )
        }
        db.prepare('DELETE FROM items WHERE id=?').run(id)
        // Nothing may keep pointing at the row that just disappeared.
        purgeItemReferences(id)
        // Keep the row for a short while so a mistaken delete can be undone.
        db.prepare('INSERT OR REPLACE INTO trash (id,payload,deleted_at) VALUES (?,?,?)').run(
          id,
          JSON.stringify(item),
          nowIso(),
        )
      })
      return { id, promoted: children.length }
    },
    listTrash(now = new Date()) {
      const cutoff = new Date(now.getTime() - TRASH_RESTORE_MS).toISOString()
      return db.prepare('SELECT id,payload,deleted_at FROM trash WHERE deleted_at>? ORDER BY deleted_at DESC, id')
        .all(cutoff).flatMap((row) => {
          const item = safeJson(row.payload, null)
          const deletedAt = Date.parse(row.deleted_at)
          if (!item?.title || !Number.isFinite(deletedAt)) return []
          return [{ id: row.id, title: item.title, deletedAt: row.deleted_at, expiresAt: deletedAt + TRASH_RESTORE_MS }]
        })
    },
    undelete(id) {
      const row = db.prepare('SELECT id,payload,deleted_at FROM trash WHERE id=?').get(id)
      if (!row) throw new Error('任务不存在，可能已恢复或超过撤销期限')
      const expiresAt = Date.parse(row.deleted_at) + TRASH_RESTORE_MS
      if (!Number.isFinite(expiresAt) || Date.now() >= expiresAt) {
        db.prepare('DELETE FROM trash WHERE id=?').run(id)
        throw new Error('不能撤销超过 5 分钟的删除')
      }
      const item = JSON.parse(row.payload)
      const existing = getItem(id)
      if (existing) {
        db.prepare('DELETE FROM trash WHERE id=?').run(id)
        return existing
      }
      if (item.parentId && !getItem(item.parentId)) item.parentId = null
      write(() => {
        db.prepare(
          `INSERT INTO items (${ITEM_COLUMNS}) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        ).run(
          item.id,
          item.kind,
          item.title,
          item.parentId || null,
          item.order || 0,
          item.note || '',
          item.status || null,
          item.priority ?? null,
          JSON.stringify(item.dependsOn || []),
          item.dueAt || null,
          item.recurrence ? JSON.stringify(item.recurrence) : null,
          item.completedAt || null,
          item.completionNote || null,
          item.archivedAt || null,
          item.deletedAt || null,
          item.createdAt || nowIso(),
          nowIso(),
          item.lastNotifiedAt || null,
          item.deferStartedAt || null,
          JSON.stringify(item.tags || []),
          item.taskType || null,
          item.startAt || null,
          item.location || null,
        )
        if (Number.isInteger(item.boardOrder)) db.prepare('UPDATE items SET board_order=? WHERE id=?').run(item.boardOrder, id)
        if (item.recurrenceSourceId) db.prepare('UPDATE items SET recurrence_source_id=? WHERE id=?').run(item.recurrenceSourceId, id)
        db.prepare('DELETE FROM trash WHERE id=?').run(id)
      })
      return item
    },
    reorder(id, direction) {
      const item = getItem(id)
      if (!item) throw new Error(`item not found: ${id}`)
      const siblings = db
        .prepare("SELECT id FROM items WHERE COALESCE(parent_id, '') = ? ORDER BY ord, created_at")
        .all(item.parentId || '')
        .map((row) => row.id)
      const index = siblings.indexOf(id)
      const target = direction === 'up' ? index - 1 : index + 1
      if (index < 0 || target < 0 || target >= siblings.length) return { ...item, reordered: false }
      const next = siblings.slice()
      next.splice(index, 1)
      next.splice(target, 0, id)
      write(() => next.forEach((siblingId, position) => {
        db.prepare('UPDATE items SET ord=? WHERE id=?').run(position, siblingId)
      }))
      return { ...item, order: target, reordered: true }
    },
    moveBoardItem({ id, column, anchorId, after, force }) {
      if (!['todo', 'doing', 'blocked', 'done'].includes(column)) throw new Error('invalid board column')
      let rescheduledTask
      const result = write(() => {
        const now = new Date()
        let index = plannerIndex(now)
        const item = index.byId.get(id)
        if (!item || item.archivedAt) throw new Error('task not found on the board')
        const previous = derive(item, index).boardColumn
        const target = index.byId.get(anchorId)
        if (anchorId && (!target || target.archivedAt || derive(target, index).boardColumn !== column)) {
          throw new Error('目标任务位置已无效，请重试')
        }
        if (anchorId === id) return { item: view(item), column: previous }
        if (column !== previous) {
          const mirror = index.mirrors.get(id)
          if (mirror) {
            if (previous === 'done' || !['todo', 'doing'].includes(column)) {
              throw new Error('不能手动更改学习任务的完成状态，学习任务可在待办和进行中之间移动')
            }
            writeStudySchedule(mirror, column === 'todo', null, now)
            rescheduledTask = mirror.id
          } else if ((column === 'done' || previous === 'done') && item.legacyStudy) {
            throw new Error('不能手动更改学习任务的完成状态')
          } else if (column === 'done') {
            const outcome = this.complete(id, true, undefined, force === true)
            if (outcome.blocked) return outcome
          } else {
            if (previous === 'done') this.complete(id, false)
            db.prepare('UPDATE items SET status=?, updated_at=? WHERE id=?').run(column === 'todo' ? 'paused' : column, now.toISOString(), id)
          }
          index = plannerIndex(now)
          if (derive(index.byId.get(id), index).boardColumn !== column) {
            throw new Error('不能移出被阻塞列，请先完成子任务或前置任务')
          }
        }
        const others = index.items.filter((entry) => entry.id !== id && !entry.archivedAt && derive(entry, index).boardColumn === column)
          .sort((a, b) => boardCompare(a, b, now.getTime()))
        const anchor = anchorId ? others.findIndex((entry) => entry.id === anchorId) : -1
        others.splice(anchor < 0 ? others.length : anchor + Number(after === true), 0, item)
        const update = db.prepare('UPDATE items SET board_order=? WHERE id=?')
        others.forEach((entry, position) => update.run(position, entry.id))
        return { item: view(getItem(id)), column }
      })
      if (rescheduledTask) refreshStudyTaskShare(rescheduledTask)
      return result
    },
    readSettings,
    saveSettings,
    shelfList() {
      return db
        .prepare('SELECT * FROM shelf_items ORDER BY created_at')
        .all()
        .map((row) => ({
          id: row.id,
          kind: row.kind,
          path: row.path,
          title: row.title,
          tags: safeJson(row.tags, []),
          note: row.note,
          fetchedAt: row.fetched_at || null,
          listing: safeJson(row.listing, []),
          truncated: Boolean(row.listing_truncated),
          manual: Boolean(row.manual),
        }))
    },

    /** Collect entries under a directory; recursive as designed. */
    scanDirectory(root) {
      try {
        const all = readdirSync(root, { recursive: true })
          .map((entry) => String(entry))
          .filter((entry) => !entry.endsWith('.DS_Store'))
        return { files: all.slice(0, 800), truncated: all.length > 800 }
      } catch {
        return { files: [], truncated: false }
      }
    },

    /**
     * One key per real file. An existing path is resolved first, so symlinks and
     * the on-disk casing collapse (`realpath` on macOS returns the stored case
     * even for a lowercase query, which is what makes APFS case-insensitive
     * dedupe work without lowercasing). Names compare in NFC because a
     * decomposed path and a composed one are the same file.
     */
    shelfKey(kind, path) {
      const raw = String(path || '').trim()
      if (!raw) return ''
      if (/^https?:/i.test(raw)) return `url:${raw.replace(/\/+$/, '')}`
      const separator = process.platform === 'win32'
      let key = raw
      if (existsSync(raw)) {
        try {
          key = realpathSync.native(raw)
        } catch {
          // Unresolvable paths keep the text the user gave.
        }
      }
      // A backslash is a legal filename character on POSIX, so only Windows gets
      // the separator rewrite; doing it everywhere would merge `a\b` into `a/b`.
      key = (separator ? key.replace(/[\\/]+/g, '/') : key).replace(/\/+$/, '')
      key = key.normalize('NFC')
      if (separator) key = key.toLowerCase()
      return `${kind}:${key}`
    },

    shelfAdd(input) {
      const path = String(input.path || '').trim()
      if (!path) throw new Error('path is required')
      const requested = String(input.kind || '').trim()
      let kind
      if (['file', 'dir', 'url'].includes(requested)) {
        kind = requested
      } else if (/^https?:/i.test(path)) {
        kind = 'url'
      } else if (existsSync(path)) {
        kind = statSync(path).isDirectory() ? 'dir' : 'file'
      } else {
        // Missing target: guess from the extension so a file still links correctly.
        kind = /\.[A-Za-z0-9]{1,8}$/.test(path) ? 'file' : 'dir'
      }
      // Reuse an existing entry with the same target instead of adding a twin.
      const key = this.shelfKey(kind, path)
      const twin = db
        .prepare('SELECT * FROM shelf_items')
        .all()
        .find((row) => this.shelfKey(row.kind, row.path) === key)
      if (twin) {
        const tags = normalizeTags([...(twin.tags ? JSON.parse(twin.tags) : []), ...normalizeTags(input.tags)])
        write(() => db.prepare('UPDATE shelf_items SET tags=? WHERE id=?').run(JSON.stringify(tags), twin.id))
        return {
          id: twin.id,
          kind: twin.kind,
          path: twin.path,
          title: twin.title,
          tags,
          note: twin.note,
          deduped: true,
        }
      }
      const scanned = kind === 'dir' ? this.scanDirectory(path) : { files: [], truncated: false }
      const listing = scanned.files
      const item = {
        id: newId('shelf'),
        kind,
        path,
        title: String(input.title || path.split(/[\\/]/).pop() || path).slice(0, 120),
        tags: normalizeTags(input.tags),
        note: String(input.note || ''),
        fetchedAt: kind === 'url' ? null : nowIso(),
        listing,
        truncated: scanned.truncated,
        createdAt: nowIso(),
      }
      write(() =>
        db
          .prepare(
            'INSERT INTO shelf_items (id,kind,path,title,tags,note,fetched_at,listing,listing_truncated,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
          )
          .run(
            item.id,
            item.kind,
            item.path,
            item.title,
            JSON.stringify(item.tags),
            item.note,
            item.fetchedAt,
            JSON.stringify(item.listing),
            item.truncated ? 1 : 0,
            item.createdAt,
          ),
      )
      return item
    },

    shelfRefresh(id) {
      const row = db.prepare('SELECT * FROM shelf_items WHERE id=?').get(id)
      if (!row) throw new Error(`shelf item not found: ${id}`)
      if (row.kind !== 'dir') return { id, listing: [] }
      const scanned = this.scanDirectory(row.path)
      write(() =>
        db
          .prepare('UPDATE shelf_items SET listing=?, listing_truncated=? WHERE id=?')
          .run(JSON.stringify(scanned.files), scanned.truncated ? 1 : 0, id),
      )
      return { id, listing: scanned.files, truncated: scanned.truncated }
    },

    shelfTag(id, tags) {
      const row = db.prepare('SELECT * FROM shelf_items WHERE id=?').get(id)
      if (!row) throw new Error(`shelf item not found: ${id}`)
      // A human-edited entry keeps its own name and tags; automatic tagging
      // must not overwrite them.
      if (row.manual) return { id, tags: safeJson(row.tags, []), skipped: true }
      write(() => db.prepare('UPDATE shelf_items SET tags=?, fetched_at=? WHERE id=?').run(
        JSON.stringify(normalizeTags(tags)),
        nowIso(),
        id,
      ))
      return { id, tags: normalizeTags(tags) }
    },

    /** Manual edit from the shelf panel: locks automatic title/tag updates. */
    shelfUpdate(id, patch) {
      const row = db.prepare('SELECT * FROM shelf_items WHERE id=?').get(id)
      if (!row) throw new Error(`shelf item not found: ${id}`)
      const title = patch.title !== undefined ? String(patch.title || '').slice(0, 120) : row.title
      const path = patch.path !== undefined ? String(patch.path || '').trim() || row.path : row.path
      const tags = patch.tags !== undefined ? normalizeTags(patch.tags) : safeJson(row.tags, [])
      const note = patch.note !== undefined ? String(patch.note || '') : row.note
      const manual = patch.manual !== undefined ? (patch.manual ? 1 : 0) : 1
      const moved = path !== row.path
      const listing = moved && row.kind === 'dir' ? this.scanDirectory(path) : null
      write(() =>
        db
          .prepare('UPDATE shelf_items SET title=?, path=?, tags=?, note=?, manual=?, listing=?, listing_truncated=? WHERE id=?')
          .run(title, path, JSON.stringify(tags), note, manual,
            listing ? JSON.stringify(listing.files) : row.listing, listing ? Number(listing.truncated) : row.listing_truncated, id),
      )
      if (moved || title !== row.title) {
        for (const task of db.prepare('SELECT task_id FROM study_task_materials WHERE shelf_id=?').all(id)) externalStudy.syncTask(task.task_id)
      }
      return { id, title, path, tags, note, manual: Boolean(manual) }
    },

    shelfGet(id) {
      const row = db.prepare('SELECT * FROM shelf_items WHERE id=?').get(id)
      if (!row) return undefined
      return {
        id: row.id,
        kind: row.kind,
        path: row.path,
        title: row.title,
        tags: safeJson(row.tags, []),
        note: row.note,
        fetchedAt: row.fetched_at || null,
        listing: safeJson(row.listing, []),
        manual: Boolean(row.manual),
      }
    },

    shelfOpen(id) {
      const item = this.shelfGet(id)
      if (!item) throw new Error(`shelf item not found: ${id}`)
      // A missing target silently does nothing in Explorer, so report it
      // instead of pretending the open succeeded.
      if (item.kind !== 'url' && !existsSync(item.path)) {
        return { id, kind: item.kind, path: item.path, opened: false, reason: 'missing' }
      }
      return { id, kind: item.kind, path: item.path, opened: openShelfTarget(item) }
    },

    shelfDelete(id) {
      const tasks = db.prepare('SELECT task_id FROM study_task_materials WHERE shelf_id=?').all(id)
      write(() => {
        db.prepare('DELETE FROM shelf_items WHERE id=?').run(id)
        db.prepare('DELETE FROM study_materials WHERE shelf_id=?').run(id)
        db.prepare('DELETE FROM study_task_materials WHERE shelf_id=?').run(id)
      })
      for (const task of tasks) externalStudy.syncTask(task.task_id)
      return { id, deleted: true }
    },

    linkMaterials(planId, shelfIds) {
      write(() => {
        db.prepare('DELETE FROM study_materials WHERE plan_id=?').run(planId)
        const insert = db.prepare('INSERT OR IGNORE INTO study_materials (plan_id,shelf_id) VALUES (?,?)')
        for (const shelfId of shelfIds || []) insert.run(planId, shelfId)
      })
      return { planId, shelfIds: shelfIds || [] }
    },

    mistakeList() {
      const tasks = new Map(
        db.prepare('SELECT id, title FROM study_tasks').all().map((row) => [row.id, row.title]),
      )
      return db
        .prepare('SELECT * FROM mistakes ORDER BY created_at DESC')
        .all()
        .map((row) => ({
          id: row.id,
          subjectId: row.subject_id || null,
          topicId: row.topic_id || null,
          question: row.question,
          answer: row.answer,
          reason: row.reason,
          source: row.source,
          sources: safeJson(row.provenance, []),
          hintLevel: row.hint_level,
          memoryTip: row.memory_tip || '',
          tags: safeJson(row.tags, []),
          reviewAt: row.review_at || null,
          taskId: row.task_id || null,
          taskTitle: row.task_id ? tasks.get(row.task_id) || row.task_id : null,
          itemId: row.item_id || null,
          createdAt: row.created_at,
        }))
    },

    addMistake(input, provenance, createdAt) {
      const question = String(input.question || '').trim()
      if (!question) throw new Error('question is required')
      let hintLevel = null
      if (input.answerId) {
        if (!input.taskId || input.itemId == null) throw new Error('An answerId requires taskId and itemId')
        const prior = db.prepare('SELECT id,item_id FROM mistakes WHERE task_id=? AND attempt_id=?').get(input.taskId, input.answerId)
        if (prior && String(prior.item_id) !== String(input.itemId)) throw new Error('Answer does not belong to this item')
        if (prior) return { id: prior.id, repeated: true }
        const receipt = db.prepare('SELECT result FROM native_study_answer_receipts WHERE task_id=? AND answer_id=? AND item_id=?')
          .get(input.taskId, input.answerId, String(input.itemId))
        if (!receipt?.result && !createdAt) throw new Error('No graded answer for this task and item')
        hintLevel = receipt?.result ? JSON.parse(receipt.result).hintLevel : input.hintLevel
      }
      const recorded = provenance ?? input.sources ?? (input.taskId && input.itemId ? this.studyItemSources(input.taskId, input.itemId) : [])
      const sources = sourceDetails(recorded).map((citation) => {
        const shelf = citation.shelfId ? this.shelfGet(citation.shelfId) : null
        return shelf ? { ...citation, title: citation.title || shelf.title,
          path: citation.path || (shelf.kind === 'url' ? '' : shelf.path), url: citation.url || (shelf.kind === 'url' ? shelf.path : '') } : citation
      })
      const mistake = {
        id: newId('mistake'),
        subjectId: input.subjectId || null,
        topicId: input.topicId || null,
        question,
        answer: String(input.answer || ''),
        reason: String(input.reason || ''),
        source: String(input.source || ''),
        sources,
        memoryTip: String(input.memoryTip || '').slice(0, 4000),
        tags: normalizeTags(input.tags),
        reviewAt: input.reviewAt || null,
        taskId: input.taskId || null,
        itemId: input.itemId ? String(input.itemId) : null,
        createdAt: createdAt || nowIso(),
      }
      write(() =>
        db
          .prepare(
            'INSERT INTO mistakes (id,subject_id,topic_id,question,answer,reason,source,tags,review_at,task_id,item_id,created_at,provenance,memory_tip,attempt_id,hint_level) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
          )
          .run(
            mistake.id,
            mistake.subjectId,
            mistake.topicId,
            mistake.question,
            mistake.answer,
            mistake.reason,
            mistake.source,
            JSON.stringify(mistake.tags),
            mistake.reviewAt,
            mistake.taskId,
            mistake.itemId,
            mistake.createdAt,
            JSON.stringify(mistake.sources),
            mistake.memoryTip, input.answerId || null, hintLevel ?? null,
          ),
      )
      return mistake
    },

    /** Push a mistake's next review forward without touching mastery. */
    reviewMistake(id, days = 2) {
      if (!db.prepare('SELECT 1 AS hit FROM mistakes WHERE id=?').get(id)) {
        throw new Error(`mistake not found: ${id}`)
      }
      const next = new Date(Date.now() + Math.max(1, Number(days) || 2) * 86400000).toISOString()
      write(() => db.prepare('UPDATE mistakes SET review_at=? WHERE id=?').run(next, id))
      return { id, reviewAt: next }
    },

    deleteMistake(id) {
      write(() => db.prepare('DELETE FROM mistakes WHERE id=?').run(id))
      return { id, deleted: true }
    },

    /** Finish a plan entry: close its task and raise mastery for topic entries. */
    completePlan(id) {
      const row = db.prepare('SELECT * FROM study_plan WHERE id=?').get(id)
      if (!row) throw new Error(`plan not found: ${id}`)
      const stamp = nowIso()
      // One transaction: a plan row must never be closed without its task and
      // mastery update landing beside it.
      let mastery = null
      write(() => {
        db.prepare('UPDATE study_plan SET done_at=? WHERE id=?').run(stamp, id)
        if (row.task_id) {
          try {
            this.complete(row.task_id, true, undefined, true, true)
          } catch {
            // The task may have been deleted; the plan entry still closes.
          }
        }
        if (row.topic_id) {
          const topic = db.prepare('SELECT * FROM topics WHERE id=?').get(row.topic_id)
          if (topic) mastery = this.setMastery(row.topic_id, clampMastery(topic.mastery) + 1)
        }
      })
      return { id, doneAt: stamp, mastery }
    },

    planToday() {
      const today = studyDayKey(new Date())
      return db
        .prepare('SELECT * FROM study_plan WHERE date=? ORDER BY created_at')
        .all(today)
        .map((row) => ({
          id: row.id,
          date: row.date,
          subjectId: row.subject_id,
          topicId: row.topic_id || null,
          kind: row.kind,
          minutes: row.minutes,
          doneAt: row.done_at || null,
          taskId: row.task_id || null,
        }))
    },

    /** Index rows only: knowledge itself lives in each conversation workspace. */
    listStudyTasks(now = new Date()) {
      const day = studyDayKey(now)
      return db
        .prepare('SELECT * FROM study_tasks ORDER BY created_at')
        .all()
        .map((row) => {
          const state = studyTaskState(row, now)
          const goal = this.effectiveTarget(row, day)
          const progress = this.dayProgress(row.id, day)
          const workspace = externalStudy.forTask(row.id)
          const membership = studyGroups.member.get(row.id)
          return {
            id: row.id,
            title: row.title,
            workspacePath: row.workspace_path,
            template: row.template,
            dailyTarget: Number(row.daily_target) || 15,
            dailyNew: row.daily_new === null || row.daily_new === undefined ? 5 : Number(row.daily_new),
            dailyReview: row.daily_review === null || row.daily_review === undefined ? 10 : Number(row.daily_review),
            targetToday: goal.total,
            targetNew: goal.newTarget,
            targetReview: goal.reviewTarget,
            answeredToday: progress.answered,
            answeredNew: progress.answeredNew,
            answeredReview: progress.answeredReview,
            summary: safeJson(row.summary, {}),
            state,
            scheduled: state === 'todo',
            scheduledAt: state === 'todo' ? row.scheduled_at || null : null,
            subjectId: row.subject_id || null,
            grading: row.grading, effectiveGrading: policy(row),
            itemId: row.item_id || null,
            sessionId: row.session_id || null,
            externalWorkspaceId: workspace?.id || null,
            shared: !membership && Boolean(workspace?.shared),
            parentGroupId: membership?.group_id || null,
            dshOnly: Boolean(membership?.dsh_only),
            lastDoneDay: row.last_done_day || null,
            doneToday: state === 'done',
            overdueDays: this.studyTaskOverdue(row, day),
            missing: workspace ? externalStudy.isMissing(row.workspace_path, workspace.id) : !existsSync(row.workspace_path),
            materials: db
              .prepare(
                'SELECT s.id AS id, s.title AS title, s.path AS path FROM study_task_materials m JOIN shelf_items s ON s.id = m.shelf_id WHERE m.task_id = ?',
              )
              .all(row.id),
            updatedAt: row.updated_at || row.created_at,
          }
        })
    },

    updateStudyTask(id, patch) {
      const row = requireStudyTaskRow(id)
      const title = patch.title !== undefined ? String(patch.title || '').trim() : row.title
      const workspacePath =
        patch.workspacePath !== undefined ? String(patch.workspacePath || '').trim() : row.workspace_path
      const external = externalStudy.forTask(id)
      if (workspacePath !== row.workspace_path && external) {
        throw new Error('请在「外部工作区」重新定位这个文件夹')
      }
      const template = external ? row.template : patch.template || row.template
      const grading = patch.grading ?? row.grading
      const subjectId = patch.subjectId === undefined ? row.subject_id : patch.subjectId || null
      if (subjectId && !db.prepare('SELECT 1 FROM subjects WHERE id=?').get(subjectId)) throw new Error('subject not found')
      if (grading !== 'inherit' && !validPolicy(grading)) throw new Error('invalid grading policy')
      if (!title) throw new Error('title is required')
      if (!workspacePath) throw new Error('workspacePath is required')
      if (!isAbsolute(workspacePath)) throw new Error('workspacePath must be absolute')
      if (!external && (!existsSync(workspacePath) || !statSync(workspacePath).isDirectory())) {
        throw new Error(`workspace not found: ${workspacePath}`)
      }
      if (workspacePath.startsWith(DATA_DIR)) throw new Error('workspace cannot be the plugin data directory')
      write(() => {
        db
          .prepare('UPDATE study_tasks SET title=?, workspace_path=?, template=?, grading=?, subject_id=?, updated_at=? WHERE id=?')
          .run(title, workspacePath, template, grading, subjectId, nowIso(), id)
        // The tree node mirrors the task title, so renaming keeps both in sync.
        if (row.item_id) db.prepare('UPDATE items SET title=? WHERE id=?').run(title, row.item_id)
        if (patch.dailyNew !== undefined || patch.dailyReview !== undefined) {
          const dailyNew = patch.dailyNew ?? row.daily_new
          const dailyReview = patch.dailyReview ?? row.daily_review
          if (!Number.isInteger(dailyNew) || !Number.isInteger(dailyReview) ||
              dailyNew < 0 || dailyReview < 0 || dailyNew > 200 || dailyReview > 200 || dailyNew + dailyReview < 1) {
            throw new Error('每日新学和复习目标各为 0–200 项，合计至少 1 项')
          }
          this.setStudyTarget(id, dailyNew, dailyReview)
        }
      })
      if (workspacePath !== row.workspace_path) {
        try {
          this.sealLearningFiles({ ...row, workspace_path: workspacePath })
        } catch {
          // A missing knowledge.db is fine; sealing is best effort.
        }
      }
      return { id, title, workspacePath, template, grading, subjectId }
    },

    updateSharedStudyRegistration(task, input) {
      if (input.template && normalizeTemplate(input.template) !== task.template) {
        throw new Error('Change the knowledge template in Life Planner.')
      }
      let { dailyNew, dailyReview } = input
      if (dailyNew === undefined && dailyReview === undefined && Number.isFinite(Number(input.dailyTarget))) {
        const total = Math.max(1, Math.min(200, Math.round(Number(input.dailyTarget))))
        dailyNew = Math.max(1, Math.round(total / 3))
        dailyReview = total - dailyNew
      }
      return this.updateStudyTask(task.id, { title: input.title, grading: input.grading, dailyNew, dailyReview })
    },

    scheduleStudyTask(id, future, startAt) {
      const row = requireStudyTaskRow(id)
      const now = new Date()
      if (studyTaskState(row, now) === 'done') throw new Error('不能调整今天已完成的学习任务')
      const time = startAt ? Date.parse(startAt) : null
      if (future && time !== null && (!Number.isFinite(time) || time <= now.getTime())) {
        throw new Error('开始时间必须晚于当前时间')
      }
      const scheduledAt = future && time !== null ? new Date(time).toISOString() : null
      write(() => writeStudySchedule(row, future, scheduledAt, now))
      return { id, scheduled: future, scheduledAt }
    },

    moveStudySubject(id, anchorId, after) {
      return write(() => {
        const ids = db.prepare('SELECT id FROM subjects ORDER BY position IS NULL, position, created_at, id')
          .all().map((row) => row.id)
        if (!ids.includes(id) || !ids.includes(anchorId)) throw new Error('subject not found')
        if (id === anchorId) return { id }
        const order = ids.filter((entry) => entry !== id)
        order.splice(order.indexOf(anchorId) + Number(after === true), 0, id)
        const update = db.prepare('UPDATE subjects SET position=? WHERE id=?')
        order.forEach((entry, position) => update.run(position, entry))
        return { id }
      })
    },

    linkStudySubject(subjectId, taskId, linked) {
      const task = requireStudyTaskRow(taskId)
      if (!db.prepare('SELECT 1 FROM subjects WHERE id=?').get(subjectId)) throw new Error('subject not found')
      const next = linked ? subjectId : task.subject_id === subjectId ? null : task.subject_id
      write(() => {
        if (next !== task.subject_id) {
          db.prepare('UPDATE study_tasks SET subject_id=?, updated_at=? WHERE id=?').run(next, nowIso(), taskId)
        }
      })
      return { subjectId, taskId, linked }
    },



    deleteStudyTask(id, { requireIdle = false } = {}) {
      const row = requireStudyTaskRow(id)
      externalStudy.assertTaskIdle(id)
      const workspace = externalStudy.forTask(id)
      const groupId = studyGroups.member.get(id)?.group_id
      const remove = () => {
        db.prepare('DELETE FROM study_tasks WHERE id=?').run(id)
        db.prepare('DELETE FROM study_task_materials WHERE task_id=?').run(id)
        db.prepare('DELETE FROM study_day_progress WHERE task_id=?').run(id)
        db.prepare('DELETE FROM study_day_targets WHERE task_id=?').run(id)
        db.prepare('UPDATE mistakes SET task_id=NULL WHERE task_id=?').run(id)
        // The tree node is a reference: removing the task removes its mirror.
        if (row.item_id && getItem(row.item_id)) this.deleteItem(row.item_id)
        if (groupId) db.prepare('UPDATE study_groups SET selection_revision=selection_revision+1 WHERE id=?').run(groupId)
      }
      if (workspace) externalStudy.detach(workspace.id, remove, { requireIdle })
      else write(remove)
      if (groupId) studyGroups.sync()
      return { id, deleted: true }
    },

    /**
     * Copy a shelf file (or directory) into a study task's workspace so the
     * conversation's sandboxed tools can actually read it.
     */
    /** Templates ship with the plugin, so return their text instead of a path. */
    readTemplate(name) {
      const key = normalizeTemplate(name)
      const file = key ? TEMPLATE_FILES[key] : ''
      if (!file) throw new Error(`unknown template: ${name}`)
      const base = dirname(fileURLToPath(import.meta.url))
      return { name: key, content: readFileSync(join(base, 'templates', file), 'utf8') }
    },

    /**
     * Extract text from a PDF in the workspace with the system `pdftotext`
     * (poppler). Runs without a PTY, so it works where the shell tool cannot.
     */
    /**
     * Extract text from a PDF in the workspace. `pdftotext` (poppler) wins when
     * installed; macOS otherwise uses PDFKit through `osascript`, so a stock
     * machine can read a PDF without any dependency.
     */
    extractPdfText(taskId, relative, maxChars = 400000, outFile, options = {}) {
      const task = requireStudyTaskRow(taskId)
      const target = this.taskPath(task, relative)
      if (!existsSync(target)) throw new Error(`file not found: ${target}`)
      const pdf = readPdfText(target)
      const pages = pdf.text.split('\f')
      if (pdf.engine === 'pdftotext' && pages.length > 1 && pages.at(-1) === '') pages.pop()
      const start = Math.max(1, Math.trunc(Number(options.fromPage) || 1))
      const end = Math.min(pages.length, Math.trunc(Number(options.toPage) || pages.length))
      if (start > end) throw new Error('PDF page range is outside the document')
      const cropped = pages.slice(start - 1, end)
      const text = options.numbered
        ? cropped.map((page, index) => '--- PDF page ' + (start + index) + ' ---\n' + page).join('\n\n')
        : options.fromPage || options.toPage ? cropped.join('\f') : pdf.text
      const info = { engine: pdf.engine, fromPage: start, toPage: end, pageCount: pages.length }
      // Writing to a file keeps a 500-page book out of the conversation context.
      if (outFile) {
        const dest = this.taskPath(task, outFile)
        mkdirSync(dirname(dest), { recursive: true })
        writeFileSync(dest, text, 'utf8')
        return { source: target, outFile: dest, chars: text.length, ...info }
      }
      const cut = Math.max(2000, Number(maxChars) || 400000)
      return {
        path: target,
        chars: text.length,
        truncated: text.length > cut,
        content: text.slice(0, cut),
        ...info,
      }
    },

    /** Only the knowledge database is sealed; index.md stays a normal document. */
    learningFileTargets(task) {
      const paths = []
      for (const relative of [join('learning', 'knowledge.db')]) {
        try {
          paths.push(this.taskPath(task, relative))
        } catch {
          // Skip a path that does not resolve; sealing is best effort.
        }
      }
      return paths
    },

    /** Make the knowledge database read-only so generic tools cannot rewrite it. */
    sealLearningFiles(task) {
      for (const path of this.learningFileTargets(task)) {
        if (!existsSync(path)) continue
        try {
          chmodSync(path, 0o444)
        } catch {
          // Some filesystems ignore the bit; the program path still works.
        }
      }
      // index.md is documentation: keep it editable by write/edit.
      try {
        const doc = this.taskPath(task, join('learning', 'index.md'))
        if (existsSync(doc)) chmodSync(doc, 0o666)
      } catch {
        // A missing document is fine.
      }
    },

    unsealLearningFiles(task) {
      for (const path of this.learningFileTargets(task)) {
        if (!existsSync(path)) continue
        try {
          chmodSync(path, 0o666)
        } catch {
          // Ignore: the runner reports its own errors.
        }
      }
    },

    /** Open the workspace knowledge database, creating nothing. */
    openKnowledge(task, readOnly) {
      const target = this.taskPath(task, join('learning', 'knowledge.db'))
      if (!existsSync(target)) throw new Error('knowledge.db 还没有创建，先按模板建库')
      return readOnly ? new DatabaseSync(target, { readOnly: true }) : new DatabaseSync(target)
    },

    studyItemSources(taskId, itemId) {
      const task = db.prepare('SELECT * FROM study_tasks WHERE id=?').get(taskId)
      if (!task) return []
      let conn
      try {
        conn = this.openKnowledge(task, true)
        const tables = conn.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((row) => row.name)
        if (!tables.includes('item_provenance')) return []
        const table = studyQuestionTable(tables, (kind) =>
          conn.prepare('SELECT 1 FROM ' + kind + ' WHERE id=?').get(String(itemId)))
        if (!table) return []
        return conn.prepare('SELECT detail FROM item_provenance WHERE kind=? AND item_id=? ORDER BY shelf_id, locator')
          .all(table, String(itemId)).map((entry) => safeJson(entry.detail, null)).filter(Boolean)
      } catch {
        return []
      } finally {
        conn?.close()
      }
    },

    recordStudySources(taskId, entries) {
      const task = requireConversationStudyTask(taskId)
      if (!Array.isArray(entries) || !entries.length || entries.length > 200) throw new Error('1–200 source entries required')
      const sources = entries.map((entry) => {
        if (!['cards', 'points', 'questions'].includes(entry.table) || !entry.itemId) throw new Error('invalid knowledge item')
        const shelf = db.prepare('SELECT id,kind,path,title FROM shelf_items WHERE id=?').get(entry.shelfId || '')
        if (!shelf) throw new Error('shelf item not found')
        const pdfPage = entry.pdfPage == null ? null : Number(entry.pdfPage)
        if (pdfPage !== null && (!Number.isSafeInteger(pdfPage) || pdfPage < 1)) throw new Error('invalid PDF page')
        const bookPage = String(entry.bookPage ?? '').trim().slice(0, 48)
        const section = String(entry.section || '').trim().slice(0, 240)
        const file = String(entry.file || '').trim().slice(0, 500)
        const detail = { shelfId: shelf.id, title: shelf.title || '', path: shelf.path, pdfPage, bookPage, section, file }
        if (shelf.kind === 'url') detail.url = shelf.path
        const locator = JSON.stringify([file, pdfPage, bookPage, section])
        return { table: entry.table, itemId: String(entry.itemId), shelfId: shelf.id, locator, detail }
      })
      this.unsealLearningFiles(task)
      let connection
      try {
        connection = this.openKnowledge(task, false)
        const tables = new Set(connection.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((row) => row.name))
        for (const entry of sources) {
          if (!tables.has(entry.table) || !connection.prepare('SELECT 1 FROM ' + entry.table + ' WHERE id=?').get(entry.itemId)) {
            throw new Error('knowledge item not found: ' + entry.itemId)
          }
        }
        connection.exec(`CREATE TABLE IF NOT EXISTS item_provenance (
          kind TEXT NOT NULL, item_id TEXT NOT NULL, shelf_id TEXT NOT NULL,
          locator TEXT NOT NULL, detail TEXT NOT NULL,
          PRIMARY KEY (kind,item_id,shelf_id,locator)
        ); CREATE INDEX IF NOT EXISTS item_provenance_item ON item_provenance(item_id)`)
        const insert = connection.prepare('INSERT OR REPLACE INTO item_provenance VALUES (?,?,?,?,?)')
        connection.exec('BEGIN')
        try {
          for (const entry of sources) insert.run(entry.table, entry.itemId, entry.shelfId, entry.locator, JSON.stringify(entry.detail))
          connection.exec('COMMIT')
        } catch (error) {
          connection.exec('ROLLBACK')
          throw error
        }
        return { count: sources.length }
      } finally {
        connection?.close()
        this.sealLearningFiles(task)
      }
    },

    /**
     * Pick today's questions: new items come from entries never studied yet
     * (`learned = 0`), reviews come from the weakest studied entries. A score of
     * 0 only blocks gaining points for three days — it never blocks asking.
     *
     * Pass newCount/reviewCount for a daily mix, or itemIds for a focused lesson.
     */
    nextStudyQuestions(taskId, count = 5, mix) {
      const task = requireConversationStudyTask(taskId)
      const now = new Date()
      nativeAnswers.recoverTask(task, now)
      if (studyTaskState(requireStudyTaskRow(taskId), now) === 'todo') throw new Error('学习任务还在未来安排，不能开始新一轮')
      const take = Math.max(1, Math.min(20, Math.trunc(Number(count)) || 5))
      const day = studyDayKey(now)
      const goal = this.effectiveTarget(task, day)
      const progress = this.dayProgress(taskId, day)
      const askedNew = Math.max(0, goal.newTarget - progress.answeredNew)
      const askedReview = Math.max(0, goal.reviewTarget - progress.answeredReview)
      const wantNew = Number.isFinite(Number(mix?.newCount))
        ? Math.max(0, Math.min(take, Math.trunc(Number(mix.newCount))))
        : Math.min(take, askedNew)
      const wantReview = Number.isFinite(Number(mix?.reviewCount))
        ? Math.max(0, Math.min(take, Math.trunc(Number(mix.reviewCount))))
        : Math.max(0, Math.min(take - wantNew, askedReview))
      const result = nativeAnswers.transact(task, conn => {
        const selected = selectKnowledgeQuestions(conn, { take, wantNew, wantReview, grading: policy(task), itemIds: mix?.itemIds,
          day, resume: mix?.newCount == null && mix?.reviewCount == null })
        return present(conn, selected, day, readSettings().gradingPrompt)
      })
      if (!progress.answered && result.poolNew === 0 && result.poolReview === 0) {
        try { result.finishedToday = this.finishStudyDay(taskId).doneToday } catch { result.finishedToday = false }
      }
      return result
    },

    /**
     * Record one graded answer. A correct answer adds one point unless the item
     * is in its three-day zero-lock (it reached 0 recently); a wrong answer
     * removes one and starts that lock. Items at 10 are mastered and stop
     * appearing. The score itself is never returned, so a reply cannot leak it.
     */
    recordStudyAnswer(taskId, itemId, verdict, answerId, input = {}) {
      const task = requireConversationStudyTask(taskId)
      const now = new Date()
      const day = studyDayKey(now)
      const active = studyTaskState(task, now) !== 'todo'
      const grading = policy(task)
      if (input.action && input.action !== 'grade') {
        if (!active || !answerId) throw new Error('An active question and answerId are required')
        return nativeAnswers.transact(task, conn => {
          const row = lookupAttempt(conn, itemId, answerId, day)
          const reference = ['submit','resumeSubmission'].includes(input.action) ? selectKnowledgeQuestions(conn, { itemIds: [String(itemId)] }).questions[0] : null
          return updateAttempt(conn, row, day, input, grading, reference, now)
        })
      }
      return nativeAnswers.record({ ...task, grading }, itemId, verdict, answerId, now, day, this.effectiveTarget(task, day), active, input)
    },
    recoverStudyAnswers(now) { nativeAnswers.recover(now) },

    /** Mark today's study interaction as done, which completes the mirrored task. */
    finishStudyDay(taskId) {
      const task = requireConversationStudyTask(taskId)
      const now = new Date()
      if (studyTaskState(task, now) === 'todo') throw new Error('学习任务还在未来安排，不能提前结束')
      return finishStudyDayAt(taskId, now)
    },

    /** Days without a completed interaction, for the conversation to raise. */
    studyTaskOverdue(row, day) {
      const anchor = row.last_done_day || (row.created_at ? studyDayKey(new Date(row.created_at)) : '')
      if (!anchor) return 0
      const from = new Date(`${anchor}T00:00:00`).getTime()
      const to = new Date(`${day}T00:00:00`).getTime()
      const days = Math.round((to - from) / 86400000)
      return days > 1 ? days - 1 : 0
    },

    /** Today's goal for a task: the day override wins over the stored default. */
    effectiveTarget(row, day = studyDayKey(new Date())) {
      const override = db.prepare('SELECT * FROM study_day_targets WHERE task_id=? AND day=?').get(row.id, day)
      if (override) {
        const newTarget =
          override.target_new === null || override.target_new === undefined
            ? row.daily_new === null || row.daily_new === undefined
              ? 5
              : Number(row.daily_new)
            : Number(override.target_new)
        const reviewTarget =
          override.target_review === null || override.target_review === undefined
            ? row.daily_review === null || row.daily_review === undefined
              ? 10
              : Number(row.daily_review)
            : Number(override.target_review)
        return {
          newTarget,
          reviewTarget,
          total: newTarget + reviewTarget,
          source: 'day',
          note: override.note || '',
        }
      }
      const newTarget = row.daily_new === null || row.daily_new === undefined ? 5 : Number(row.daily_new)
      const reviewTarget = row.daily_review === null || row.daily_review === undefined ? 10 : Number(row.daily_review)
      return { newTarget, reviewTarget, total: newTarget + reviewTarget, source: 'task', note: '' }
    },

    /** Answered/correct counters for one day, split into new and review. */
    dayProgress(taskId, day = studyDayKey(new Date())) {
      const row = db.prepare('SELECT * FROM study_day_progress WHERE task_id=? AND day=?').get(taskId, day)
      return row
        ? {
            answered: row.answered,
            correct: row.correct,
            answeredNew: row.answered_new || 0,
            answeredReview: row.answered_review || 0,
          }
        : { answered: 0, correct: 0, answeredNew: 0, answeredReview: 0 }
    },

    /**
     * Per-day history of the two daily goals, so the weekly review can judge
     * "three good days in a row" from recorded data instead of guessing.
     */
    studyProgress(taskId, days = 14) {
      const task = requireStudyTaskRow(taskId)
      const span = Math.max(1, Math.min(90, Math.round(Number(days) || 14)))
      const now = new Date()
      const today = studyDayKey(now)
      const from = shiftDay(today, 1 - span)
      const createdDay = task.created_at ? studyDayKey(new Date(task.created_at)) : from
      const rows = db
        .prepare('SELECT * FROM study_day_progress WHERE task_id=? AND day>=? ORDER BY day')
        .all(taskId, from)
      const byDay = new Map(rows.map((row) => [row.day, row]))
      const completed = new Set(db.prepare("SELECT day FROM completion_events WHERE kind='study' AND item_id=? AND day>=?")
        .all(taskId, from).map((row) => row.day))
      const history = []
      for (let index = span - 1; index >= 0; index -= 1) {
        const day = shiftDay(today, -index)
        const goal = this.effectiveTarget(task, day)
        const progress = byDay.get(day)
        const answeredNew = progress ? progress.answered_new || 0 : 0
        const answeredReview = progress ? progress.answered_review || 0 : 0
        const newMet = answeredNew >= goal.newTarget
        const reviewMet = answeredReview >= goal.reviewTarget
        const recorded = task.last_done_day === day || completed.has(day)
        const tracked = recorded || progress?.answered > 0 || answeredNew + answeredReview > 0 ||
          (day >= createdDay && goal.total > 0 && (day !== today || studyTaskState(task, now) !== 'todo'))
        history.push({
          day,
          targetNew: goal.newTarget,
          targetReview: goal.reviewTarget,
          answeredNew,
          answeredReview,
          newMet,
          reviewMet,
          tracked,
          done: recorded || (tracked && newMet && reviewMet),
        })
      }
      const trackedHistory = history.filter((entry) => entry.tracked)
      const doneDays = trackedHistory.filter((entry) => entry.done).length
      // Today may simply not have started yet: count back from yesterday then.
      let cursorIndex = trackedHistory.length - 1
      if (trackedHistory[cursorIndex]?.day === today && !trackedHistory[cursorIndex].done) cursorIndex -= 1
      let streak = 0
      for (let index = cursorIndex; index >= 0; index -= 1) {
        if (!trackedHistory[index].done) break
        streak += 1
      }
      return {
        taskId,
        days: history.length,
        trackedDays: trackedHistory.length,
        doneDays,
        streak,
        completionRate: trackedHistory.length ? Math.round((doneDays / trackedHistory.length) * 100) : 0,
        history,
      }
    },

    setStudyTarget(taskId, dailyNew, dailyReview) {
      const row = requireStudyTaskRow(taskId)
      const nextNew = Math.max(0, Math.min(200, Math.round(Number(dailyNew ?? row.daily_new ?? 5))))
      const nextReview = Math.max(0, Math.min(200, Math.round(Number(dailyReview ?? row.daily_review ?? 10))))
      if (!Number.isFinite(nextNew) || !Number.isFinite(nextReview)) throw new Error('invalid daily target')
      if (nextNew + nextReview <= 0) throw new Error('daily targets must be positive')
      write(() =>
        db
          .prepare(
            'UPDATE study_tasks SET daily_new=?, daily_review=?, daily_target=?, updated_at=? WHERE id=?',
          )
          .run(nextNew, nextReview, nextNew + nextReview, nowIso(), taskId),
      )
      return { taskId, dailyNew: nextNew, dailyReview: nextReview, dailyTarget: nextNew + nextReview }
    },

    /** Adjust only today's goal, e.g. after reading the habit history. */
    setStudyDayTarget(taskId, target, note = '') {
      const row = requireStudyTaskRow(taskId)
      const day = studyDayKey(new Date())
      const input = target && typeof target === 'object' ? target : { total: target }
      let newTarget = Number(input.newTarget)
      let reviewTarget = Number(input.reviewTarget)
      const { newTarget: defaultNew, reviewTarget: defaultReview } = this.effectiveTarget(row, day)
      const total = Number(input.total)
      if (!Number.isFinite(newTarget)) newTarget = Number.isFinite(total) ? Math.min(defaultNew, total) : defaultNew
      if (!Number.isFinite(reviewTarget)) {
        reviewTarget = Number.isFinite(total) ? Math.max(0, total - newTarget) : defaultReview
      }
      newTarget = Math.max(0, Math.min(200, Math.round(newTarget)))
      reviewTarget = Math.max(0, Math.min(200, Math.round(reviewTarget)))
      write(() =>
        db
          .prepare(
            'INSERT OR REPLACE INTO study_day_targets (task_id,day,target,target_new,target_review,note) VALUES (?,?,?,?,?,?)',
          )
          .run(taskId, day, newTarget + reviewTarget, newTarget, reviewTarget, String(note || '')),
      )
      return { taskId, day, target: newTarget + reviewTarget, newTarget, reviewTarget, note: String(note || '') }
    },

    /** Monday of the week containing a study day. */
    weekStartOf(day) {
      const date = new Date(`${day}T00:00:00`)
      const offset = (date.getDay() + 6) % 7
      date.setDate(date.getDate() - offset)
      return dayKeyOf(date)
    },

    /**
     * The week's planned study minutes per day, next to what actually happened.
     * The habit page edits it and the agent plans it through the tools.
     */
    studyTimeWeek(fromDay) {
      const anchor = studyDayKey(new Date())
      const start = this.weekStartOf(fromDay || anchor)
      const overlap = new Map()
      for (const row of studyActivity.adjustments(start, shiftDay(start, 6))) {
        overlap.set(row.day, (overlap.get(row.day) || 0) + row.seconds)
      }
      const days = []
      for (let index = 0; index < 7; index += 1) {
        const day = shiftDay(start, index)
        const target = db.prepare('SELECT * FROM study_time_targets WHERE day=?').get(day)
        const habit = db.prepare('SELECT COALESCE(SUM(seconds),0) AS seconds FROM study_activity WHERE day=?').get(day)
        const actualSeconds = Math.max(0, Math.round((habit.seconds - (overlap.get(day) || 0)) * 1000) / 1000)
        days.push({
          day,
          planned: target ? Number(target.minutes) : null,
          note: target ? target.note : '',
          actual: Math.round(actualSeconds / 60),
          actualSeconds,
        })
      }
      return { weekStart: start, days }
    },

    setStudyTimeWeek(entries) {
      const rows = Array.isArray(entries) ? entries : []
      write(() => {
        for (const row of rows) {
          if (!validStudyDate(row?.day)) throw new Error('invalid study plan date')
          if (row.minutes === null || row.minutes === undefined || row.minutes === '') {
            db.prepare('DELETE FROM study_time_targets WHERE day=?').run(row.day)
            continue
          }
          const minutes = Number(row.minutes)
          if (!validWeekEntry({ day: row.day, minutes })) throw new Error('study minutes must be a whole number from 0 to 720')
          db.prepare('INSERT OR REPLACE INTO study_time_targets (day,minutes,note) VALUES (?,?,?)').run(
            row.day,
            minutes,
            String(row.note || ''),
          )
        }
      })
      return this.studyTimeWeek(rows[0] && rows[0].day ? rows[0].day : undefined)
    },

    /** Re-apply file permissions for every registered task (called on startup). */
    normalizeLearningPermissions() {
      for (const row of db.prepare('SELECT * FROM study_tasks').all()) {
        if (externalStudy.forTask(row.id)) continue
        try {
          this.sealLearningFiles(row)
        } catch {
          // A task whose workspace vanished is handled by pruning.
        }
      }
      return { checked: db.prepare('SELECT COUNT(*) AS n FROM study_tasks').get().n }
    },

    /**
     * Run a Node program inside the study task workspace. Bulk data work goes
     * through here so thousands of rows never travel through the conversation.
     */
    runStudyProgram(taskId, code, timeoutMs = 120000) {
      const task = requireConversationStudyTask(taskId)
      const root = task.workspace_path
      if (!root || !existsSync(root)) throw new Error(`workspace not found: ${root}`)
      const scriptDir = this.taskPath(task, join('learning', '.run'))
      mkdirSync(scriptDir, { recursive: true })
      const scriptPath = join(scriptDir, `program-${randomUUID()}.mjs`)
      writeFileSync(scriptPath, String(code), 'utf8')
      // Knowledge files are sealed outside this window, so only a program can
      // change them; generic write tools and shells hit a read-only file.
      this.unsealLearningFiles(task)
      const started = Date.now()
      let result
      try {
        result = spawnSync(process.execPath, [scriptPath], {
          cwd: root,
          encoding: 'utf8',
          timeout: Math.max(5000, Number(timeoutMs) || 120000),
          maxBuffer: 32 * 1024 * 1024,
          windowsHide: true,
          env: { ...process.env, LP_WORKSPACE: root, LP_TASK_ID: task.id },
        })
      } finally {
        this.sealLearningFiles(task)
        // The program is a one-shot script: leaving it behind litters the
        // workspace and leaks SQL into .run/.
        try {
          rmSync(scriptPath, { force: true })
        } catch {
          // Cleanup must never fail the run itself.
        }
      }
      const cap = 8000
      const stdout = String(result.stdout || '')
      const stderr = String(result.stderr || '')
      return {
        error: result.error ? String(result.error.message || result.error) : '',
        script: scriptPath,
        exitCode: result.status,
        durationMs: Date.now() - started,
        stdout: stdout.slice(0, cap),
        stderr: stderr.slice(0, cap),
        outputTruncated: stdout.length > cap || stderr.length > cap,
      }
    },

    /** Resolve a path inside a study task workspace and refuse to escape it. */
    taskPath(task, relative) {
      const root = task.workspace_path
      if (!root) throw new Error('the study task has no workspace path yet')
      const target = resolve(root, relative)
      const rel = relativePath(root, target)
      if (rel.startsWith('..') || isAbsolute(rel)) throw new Error('path escapes the workspace')
      return target
    },

    /** Read a text file inside the workspace, capped so a huge book cannot flood a turn. */
    readStudyFile(taskId, relative, limit = 200000) {
      const task = requireStudyTaskRow(taskId)
      const target = this.taskPath(task, relative)
      if (!existsSync(target)) throw new Error(`file not found: ${target}`)
      const buffer = readFileSync(target)
      const text = buffer.toString('utf8')
      const cut = Math.min(text.length, Math.max(1000, Number(limit) || 200000))
      return { path: target, bytes: buffer.length, truncated: text.length > cut, content: text.slice(0, cut) }
    },

    importShelfToTask(shelfId, taskId, { external = false } = {}) {
      const shelf = db.prepare('SELECT * FROM shelf_items WHERE id=?').get(shelfId)
      if (!shelf) throw new Error(`shelf item not found: ${shelfId}`)
      if (shelf.kind === 'url') throw new Error('a web page cannot be copied; shelve a local file instead')
      const task = requireStudyTaskRow(taskId)
      if (!task.workspace_path) throw new Error('the study task has no workspace path yet')
      if (!existsSync(shelf.path)) throw new Error(`file not found: ${shelf.path}`)
      const source = resolve(shelf.path)
      const root = resolve(task.workspace_path)
      const kind = shelf.kind === 'dir' ? 'directory' : 'file'
      if (external) {
        const sourceRoot = realpathSync(source)
        const privateRoot = realpathSync(DATA_DIR)
        const overlaps = (from, to) => {
          const path = relativePath(from, to)
          return path === '' || (!isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep))
        }
        if (overlaps(privateRoot, sourceRoot) || overlaps(sourceRoot, privateRoot) || relativePath(source, sourceRoot)) {
          throw new Error('This shelf path cannot be imported through the external study interface.')
        }
      }
      const inside = relativePath(root, source)
      // Already inside the workspace: workspace-scoped tools can read it as is,
      // so copying would only duplicate the files.
      if (inside !== '..' && !inside.startsWith('..' + sep) && !isAbsolute(inside)) {
        if (external) safeStudyPath(root, source, { kind })
        return { shelfId, taskId, target: source, relative: inside || '.', copied: false }
      }
      const targetDir = join(root, 'learning', 'materials', createHash('sha256').update(shelf.id).digest('hex').slice(0, 24))
      const name = basename(source)
      const target = join(targetDir, name)
      // Copying a folder into itself would recurse forever.
      const targetInsideSource = relativePath(source, target)
      if (!targetInsideSource.startsWith('..') && !isAbsolute(targetInsideSource)) {
        throw new Error('cannot copy a folder into one of its own subfolders; mount the workspace root instead')
      }
      if (external) safeStudyPath(root, target, { kind, create: true })
      mkdirSync(targetDir, { recursive: true })
      if (shelf.kind === 'dir') {
        cpSync(source, target, { recursive: true, force: true, filter: external ? (from, to) => {
          const stat = lstatSync(from)
          if (stat.isSymbolicLink() || ['.dsh-study', '.git'].includes(basename(from).toLowerCase()) ||
              (!stat.isDirectory() && !stat.isFile())) return false
          safeStudyPath(root, to, { kind: stat.isDirectory() ? 'directory' : 'file', create: true })
          return true
        } : undefined })
      } else {
        cpSync(source, target, { force: true })
      }
      return { shelfId, taskId, target, relative: relativePath(root, target), copied: true }
    },

    /**
     * Drop entries whose conversation no longer exists. `isAlive` must return
     * true when it cannot tell, so an unavailable session store never deletes.
     */
    setStudyTaskMaterials(id, shelfIds) {
      if (!db.prepare('SELECT 1 AS hit FROM study_tasks WHERE id=?').get(id)) {
        throw new Error(`study task not found: ${id}`)
      }
      write(() => {
        db.prepare('DELETE FROM study_task_materials WHERE task_id=?').run(id)
        const insert = db.prepare('INSERT OR IGNORE INTO study_task_materials (task_id, shelf_id) VALUES (?,?)')
        for (const shelfId of shelfIds || []) insert.run(id, shelfId)
      })
      return { id, shelfIds: shelfIds || [] }
    },

    /** The work tree groups root items by category. */
    attachStudyItemNode(taskId, title) {
      return write(() => {
        const node = this.addItem({
          kind: 'task',
          title,
          note: '学习模式对话任务',
          taskType: '学习',
          tags: ['学习'],
        })
        db.prepare('UPDATE study_tasks SET item_id=? WHERE id=?').run(node.id, taskId)
        return node.id
      })
    },

    createStudyTask(input, groupId = null, sessionId = null) {
      if ((groupId !== null && (typeof groupId !== 'string' || !groupId.trim())) ||
          (input.groupId != null && input.groupId !== groupId)) throw new ExternalStudyInputError('请选择正确的任务分组。')
      const title = String(input.title || '').trim()
      if (!title) throw new ExternalStudyInputError('请填写学习任务名称')
      const dailyNew = input.dailyNew ?? 5
      const dailyReview = input.dailyReview ?? 10
      if (![dailyNew, dailyReview].every((value) => Number.isInteger(value) && value >= 0 && value <= 200) ||
          dailyNew + dailyReview < 1) throw new ExternalStudyInputError('每日新学和复习目标各为 0–200 项，合计至少 1 项')
      const template = normalizeTemplate(input.template ?? 'list')
      if (!['list', 'tree', 'bank', 'custom'].includes(template) ||
          (input.grading != null && input.grading !== 'inherit' && !validPolicy(input.grading))) throw new Error('学习模板或判分严格度无效')
      const subjectId = input.subjectId || null
      if (subjectId && !db.prepare('SELECT 1 FROM subjects WHERE id=?').get(subjectId)) throw new Error('所选科目不存在')
      const shelfIds = input.shelfIds ?? []
      const hasShelf = db.prepare('SELECT 1 FROM shelf_items WHERE id=?')
      if (!Array.isArray(shelfIds) || shelfIds.some((id) => typeof id !== 'string' || !hasShelf.get(id))) {
        throw new Error('所选书架资料不存在')
      }
      const chosen = String(input.workspacePath || '').trim()
      const groupRoot = groupId ? studyGroups.courseRoot(groupId) : null
      let workspacePath = chosen
      let created = false
      if (chosen) {
        if (!isAbsolute(chosen) || !existsSync(chosen) || !statSync(chosen).isDirectory()) throw new ExternalStudyInputError('请选择已存在的工作区目录')
        workspacePath = realpathSync(chosen)
      } else {
        const requestId = input.requestId ?? randomUUID()
        if (typeof requestId !== 'string' || !WORKSPACE_ID.test(requestId)) throw new Error('新建请求无效')
        if (!groupRoot) mkdirSync(STUDY_WORKSPACES_DIR, { recursive: true, mode: 0o700 })
        workspacePath = join(groupRoot || realpathSync(STUDY_WORKSPACES_DIR), 'task-' + requestId)
        if (!existsSync(workspacePath)) {
          mkdirSync(workspacePath, { mode: 0o700 })
          created = true
        } else if (lstatSync(workspacePath).isSymbolicLink()) {
          throw new ExternalStudyInputError('自动工作区已被占用，请重新打开新建窗口')
        }
      }
      let result
      try {
        result = write(() => {
          const existing = studyTaskAtWorkspace(workspacePath)
          if (existing && !chosen && input.requestId && (studyGroups.member.get(existing.id)?.group_id || null) === groupId) {
            return this.listStudyTasks().find((task) => task.id === existing.id)
          }
          if (existing) throw new ExternalStudyInputError('这个目录已有关联的学习任务。请选择新的目录，或留空来创建独立工作区')
          if (studyGroups.ownsRoot(workspacePath)) throw new ExternalStudyInputError('此目录已用于任务分组，请选择其他工作区')
          const task = this.registerStudyTask({ title, workspacePath, template, grading: input.grading, dailyNew, dailyReview, sessionId })
          if (subjectId) this.linkStudySubject(subjectId, task.id, true)
          if (shelfIds.length) this.setStudyTaskMaterials(task.id, shelfIds)
          if (input.future === true) this.scheduleStudyTask(task.id, true, input.startAt)
          if (groupId) studyGroups.enrollNewCourse(groupId, task.id)
          return this.listStudyTasks().find((row) => row.id === task.id)
        })
      } catch (error) {
        if (created) {
          try { rmdirSync(workspacePath) } catch { /* Leave any directory that acquired content. */ }
        }
        throw error
      }
      if (groupId) studyGroups.sync()
      return result
    },

    bindStudySession(sessionId, workspacePath) {
      if (!isAbsolute(workspacePath || '') || !existsSync(workspacePath)) return
      const task = studyTaskAtWorkspace(workspacePath)
      if (!task || task.session_id || studyGroups.member.get(task.id) || studyGroups.boundGroup(sessionId)) return
      if (db.prepare('SELECT 1 FROM study_tasks WHERE session_id=?').get(sessionId)) return
      write(() => db.prepare('UPDATE study_tasks SET session_id=? WHERE id=? AND session_id IS NULL').run(sessionId, task.id))
    },

    conversationTask(sessionId) {
      return sessionId ? db.prepare('SELECT id,workspace_path FROM study_tasks WHERE session_id=?').get(sessionId) : null
    },

    registerConversationStudyTask(input, session) {
      const sessionId = session?.id || null
      const cwd = session?.header?.cwd || session?.cwd
      const bound = this.conversationTask(sessionId)
      const path = cwd || input.workspacePath || bound?.workspace_path
      if (input.groupId || input.folderName || (sessionId && studyGroups.boundGroup(sessionId))) {
        throw new Error('请用 study_group_create_course 新建分组课程，已有任务请用 study_group_add_course。')
      }
      if (!path) {
        if (!sessionId && runtimeHost !== 'chatgpt') throw new Error('请提供学习对话的实际工作区路径。')
        const total = Number.isInteger(input.dailyTarget) && input.dailyTarget > 0 ? input.dailyTarget : 15
        const dailyNew = input.dailyNew ?? Math.floor(total / 3)
        const dailyReview = input.dailyReview ?? total - Math.floor(total / 3)
        return this.createStudyTask({ title: input.title, dailyNew, dailyReview, template: input.template,
          grading: input.grading }, null, sessionId)
      }
      if (!isAbsolute(path) || !existsSync(path)) throw new Error('请提供已有的学习工作区绝对路径。')
      const root = realpathSync(path)
      if ((cwd && input.workspacePath && (!isAbsolute(input.workspacePath) || relativePath(root, realpathSync(input.workspacePath)))) ||
          (bound && relativePath(root, realpathSync(bound.workspace_path)))) {
        throw new Error('当前对话只能登记自己的学习工作区，不能以登记方式移动任务。')
      }
      const existing = studyTaskAtWorkspace(root)
      if (existing?.session_id && sessionId && existing.session_id !== sessionId) throw new Error('该工作区已绑定其他学习对话。')
      if (studyGroups.ownsRoot(root) || (!existing && studyGroups.ownsRoot(dirname(root)))) {
        throw new Error('请从父分组用 study_group_create_course 新建课程，已有任务请用 study_group_add_course。')
      }
      return this.registerStudyTask({ ...input, workspacePath: root, sessionId })
    },

    registerStudyTask(input) {
      if (input.groupId != null) throw new ExternalStudyInputError('请通过分组新建课程或加入已有任务。')
      const title = String(input.title || '').trim()
      const workspacePath = String(input.workspacePath || '').trim()
      const sessionId = input.sessionId ? String(input.sessionId) : ''
      if (sessionId && studyGroups.boundGroup(sessionId)) throw new Error('当前对话已绑定任务分组，请使用分组课程工具。')
      if (!title) throw new Error('title is required')
      if (!workspacePath) throw new Error('workspacePath is required')
      if (!isAbsolute(workspacePath)) throw new Error('workspacePath must be absolute')
      if (!existsSync(workspacePath)) throw new Error(`workspace not found: ${workspacePath}`)
      if (!statSync(workspacePath).isDirectory()) throw new Error('workspacePath must be a directory')
      // The plugin's own data directory is never a learning workspace.
      const target = realpathSync(workspacePath)
      const relativeToData = relativePath(realpathSync(DATA_DIR), target)
      if (!relativeToData || (!isAbsolute(relativeToData) && relativeToData !== '..' && !relativeToData.startsWith('..' + sep))) {
        throw new Error('workspacePath must not be inside the plugin data directory')
      }
      if (studyGroups.ownsRoot(target)) throw new Error('此目录已用于任务分组，请选择其他工作区')
      // A session owns exactly one task; the workspace path is only the fallback
      // key for older rows that never recorded a session.
      const existing =
        (sessionId && db.prepare('SELECT * FROM study_tasks WHERE session_id=?').get(sessionId)) ||
        studyTaskAtWorkspace(workspacePath)
      if (existing && externalStudy.isManaged(existing.id)) throw new Error('该任务由外部工作区管理')
      const stamp = nowIso()
      const template = normalizeTemplate(input.template) || (existing ? existing.template : 'list')
      const pick = (value, fallback) => (value === null || value === undefined || value === '' ? fallback : Number(value))
      const desiredTotal = Math.max(1, Math.min(200, Math.round(pick(input.dailyTarget, existing ? existing.daily_target : 15))))
      // Separate planning: new knowledge and review get their own numbers.
      const hasSplitInput = input.dailyNew !== undefined || input.dailyReview !== undefined
      const splitNew = Math.round(desiredTotal / 3)
      const dailyNew = Math.max(
        0,
        Math.min(200, Math.round(pick(input.dailyNew, hasSplitInput ? 0 : pick(existing && existing.daily_new, splitNew)))),
      )
      const dailyReview = Math.max(
        0,
        Math.min(200, Math.round(pick(input.dailyReview, hasSplitInput ? desiredTotal - dailyNew : pick(existing && existing.daily_review, desiredTotal - dailyNew)))),
      )
      const dailyTarget = Math.max(1, dailyNew + dailyReview)
      const grading = input.grading ?? existing?.grading ?? 'inherit'
      if (grading !== 'inherit' && !validPolicy(grading)) throw new Error('invalid grading policy')
      if (input.itemId && !getItem(input.itemId)) throw new Error(`item not found: ${input.itemId}`)
      return write(() => {
        if (existing) {
          write(() =>
            db
              .prepare(
                'UPDATE study_tasks SET title=?, template=?, daily_target=?, daily_new=?, daily_review=?, workspace_path=?, session_id=COALESCE(?, session_id), grading=?, updated_at=? WHERE id=?',
              )
              .run(title, template, dailyTarget, dailyNew, dailyReview, workspacePath, sessionId || null, grading, stamp, existing.id),
          )
          const existingItem = existing.item_id && getItem(existing.item_id)
          const itemId = existingItem ? existingItem.id : this.attachStudyItemNode(existing.id, title)
          if (existingItem) db.prepare('UPDATE items SET title=? WHERE id=?').run(title, itemId)
          return {
            id: existing.id,
            title,
            workspacePath,
            template,
            dailyTarget,
            dailyNew,
            dailyReview,
            summary: safeJson(existing.summary, {}),
            grading,
            itemId,
            updatedAt: stamp,
          }
        }
        const id = newId('studytask')
        write(() =>
          db
            .prepare(
              'INSERT INTO study_tasks (id,title,workspace_path,template,summary,item_id,session_id,daily_target,daily_new,daily_review,created_at,updated_at,grading) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
            )
            .run(
              id,
              title,
              workspacePath,
              template,
              '{}',
              input.itemId || null,
              input.sessionId || null,
              dailyTarget,
              dailyNew,
              dailyReview,
              stamp,
              stamp,
              grading,
            ),
        )
        const itemId = input.itemId || this.attachStudyItemNode(id, title)
        const suspicious = /app\.asar|DeepSeek Harness/i.test(workspacePath)
        return {
          id,
          title,
          workspacePath,
          template,
          dailyTarget,
          dailyNew,
          dailyReview,
          summary: {},
          grading,
          itemId,
          updatedAt: stamp,
          ...(suspicious
            ? { warning: '这个路径看起来是 DSH 程序目录，不是会话工作区；请改用会话真正的工作区路径' }
            : {}),
        }
      })
    },

    setStudyTaskSummary(id, summary) {
      if (!db.prepare('SELECT 1 AS hit FROM study_tasks WHERE id=?').get(id)) {
        throw new Error(`study task not found: ${id}`)
      }
      write(() =>
        db.prepare('UPDATE study_tasks SET summary=?, updated_at=? WHERE id=?').run(JSON.stringify(summary || {}), nowIso(), id),
      )
      return { id, summary: summary || {} }
    },


    recordStudyBeat(sessionId, tracker, active, now = new Date()) {
      const at = now.getTime()
      const previous = studyTrackers.get(sessionId)
      if (previous && previous.tracker !== tracker && at - previous.at < 30000) return { recorded: false }
      if (!active && previous?.tracker !== tracker) return { recorded: false }
      const addInterval = previous?.tracker === tracker && at > previous.at && at - previous.at <= 35000
      write(() => {
        const entry = db.prepare(`INSERT INTO study_activity (session_id,day,hour,seconds,segments)
          VALUES (?,?,?,?,?) ON CONFLICT(session_id,day,hour) DO UPDATE SET
          seconds=seconds+excluded.seconds, segments=segments+excluded.segments`)
        if (addInterval) {
          studyActivity.record(sessionId, [{ from: previous.at, to: at }], now, false)
        } else if (active) {
          entry.run(sessionId, studyDayKey(now), now.getHours(), 0, 1)
        }
      })
      if (active) studyTrackers.set(sessionId, { tracker, at })
      else studyTrackers.delete(sessionId)
      return { recorded: true }
    },
    recordStudyActivity(sessionId, spans, now) { return studyActivity.record(sessionId, spans, now) },
    recordChatGptStudyActivity(spans, options) {
      return studyActivity.recordExternal(CHATGPT_STUDY_SESSION, spans, new Date(), options)
    },
    recordExternalStudyActivity(taskId, spans, now) { return studyActivity.recordExternal('external-study:' + taskId, spans, now) },

    /** Session time and completion events are summarized without conversation content. */
    studyHabitSummary(days = 14, now = new Date()) {
      const from = new Date(now)
      from.setDate(from.getDate() - (days - 1))
      const first = studyDayKey(from)
      const last = studyDayKey(now)
      const source = db.prepare(`SELECT * FROM study_activity WHERE day BETWEEN ? AND ? ORDER BY day DESC`).all(first, last)
      const byDay = new Map()
      const bySession = new Map()
      const hours = Array(24).fill(0)
      let externalSeconds = 0
      for (const row of source) {
        const day = byDay.get(row.day) || { day: row.day, seconds: 0, segments: 0 }
        day.seconds += row.seconds
        day.segments += row.segments
        byDay.set(row.day, day)
        bySession.set(row.session_id, (bySession.get(row.session_id) || 0) + row.seconds)
        if (row.session_id.startsWith('external-study:')) externalSeconds += row.seconds
        hours[row.hour] += row.seconds
      }
      for (const row of studyActivity.adjustments(first, last)) {
        const day = byDay.get(row.day)
        if (!day) continue
        day.seconds = Math.max(0, day.seconds - row.seconds)
        hours[row.hour] = Math.max(0, hours[row.hour] - row.seconds)
        externalSeconds = Math.max(0, externalSeconds - row.external_seconds)
      }
      const rows = Array.from(byDay.values(), (row) => ({ ...row, seconds: Math.round(row.seconds * 1000) / 1000, minutes: Math.round(row.seconds / 60) }))
      const titles = new Map(db.prepare(`SELECT session_id,title FROM study_tasks WHERE session_id IS NOT NULL
        UNION ALL SELECT session_id,title FROM study_groups WHERE session_id IS NOT NULL`).all()
        .map((row) => [row.session_id, row.title]))
      titles.set(CHATGPT_STUDY_SESSION, 'ChatGPT')
      if (externalSeconds) {
        for (const task of db.prepare('SELECT id,title FROM study_tasks').all()) {
          titles.set('external-study:' + task.id, '外部 · ' + task.title)
        }
      }
      const sessions = [...bySession].filter(([, seconds]) => seconds > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([id, seconds]) => ({ id, title: titles.get(id) || '', seconds }))
      const active = rows.filter((row) => row.seconds >= 60)
      const activeDays = active.length
      const activeDates = new Set(active.map((row) => row.day))
      const cursor = new Date(now)
      if (!activeDates.has(last)) cursor.setDate(cursor.getDate() - 1)
      let streak = 0
      while (activeDates.has(studyDayKey(cursor))) {
        streak += 1
        cursor.setDate(cursor.getDate() - 1)
      }
      const completions = db.prepare('SELECT kind,item_id,day,on_time FROM completion_events WHERE day BETWEEN ? AND ?').all(first, last)
      const studyCompletion = new Set(completions.filter((row) => row.kind === 'study').map((row) => row.item_id + ':' + row.day))
      const recentProgress = db.prepare('SELECT * FROM study_day_progress WHERE day BETWEEN ? AND ?').all(first, last)
      const studyGoals = new Set(studyCompletion)
      for (const row of studyGroups.plannedCourses(first, last)) studyGoals.add(row.task_id + ':' + row.day)
      const taskRows = new Map(db.prepare('SELECT * FROM study_tasks').all().map((row) => [row.id, row]))
      for (const row of recentProgress) {
        const task = taskRows.get(row.task_id)
        if (!task) continue
        const id = row.task_id + ':' + row.day
        const goal = this.effectiveTarget(task, row.day)
        studyGoals.add(id)
        if (row.answered_new >= goal.newTarget && row.answered_review >= goal.reviewTarget) studyCompletion.add(id)
      }
      const plannedTasks = completions.filter((row) => row.kind === 'task')
      return {
        days: rows,
        sessions,
        hours: hours.map((seconds, hour) => ({ hour, seconds })),
        totalMinutes: Math.round(rows.reduce((sum, row) => sum + row.seconds, 0) / 60),
        externalMinutes: Math.round(externalSeconds / 60),
        activeDays,
        streak,
        averageMinutes: activeDays ? Math.round(active.reduce((sum, row) => sum + row.seconds, 0) / (60 * activeDays)) : 0,
        averageSeconds: activeDays ? active.reduce((sum, row) => sum + row.seconds, 0) / activeDays : 0,
        studyGoalDays: studyGoals.size,
        studyDoneDays: studyCompletion.size,
        completionRate: studyGoals.size ? Math.round(100 * studyCompletion.size / studyGoals.size) : 0,
        practice: practiceStats(recentProgress),
        practiceByTask: [...new Set(recentProgress.filter(row => row.tracked_attempts).map(row => row.task_id))]
          .map(id => ({ title: taskRows.get(id)?.title, ...practiceStats(recentProgress.filter(row => row.task_id === id)) })),
        planningCompleted: plannedTasks.length,
        planningWithDeadline: plannedTasks.filter((row) => row.on_time !== null).length,
        planningOnTime: plannedTasks.filter((row) => row.on_time === 1).length,
        answered: recentProgress.reduce((total, row) => total + row.answered, 0),
        correct: recentProgress.reduce((total, row) => total + row.correct, 0),
      }
    },

    /** Move a plan entry to another day and drag its task's deadline along. */
    updatePlanDate(id, date) {
      const row = db.prepare('SELECT * FROM study_plan WHERE id=?').get(id)
      if (!row) throw new Error(`plan not found: ${id}`)
      const key = String(date || '').slice(0, 10)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) throw new Error('date must be YYYY-MM-DD')
      write(() => db.prepare('UPDATE study_plan SET date=? WHERE id=?').run(key, id))
      if (row.task_id) {
        try {
          this.updateItem(row.task_id, { dueAt: new Date(`${key}T20:00:00`).toISOString() })
        } catch {
          // The mirrored task may be gone; the plan row still moves.
        }
      }
      return { id, date: key }
    },

    /** Exam date is optional: an empty value means the subject has no exam. */
    updateSubject(id, patch) {
      const row = db.prepare('SELECT * FROM subjects WHERE id=?').get(id)
      if (!row) throw new Error(`subject not found: ${id}`)
      const title = patch.title !== undefined ? String(patch.title || '').trim() : row.title
      if (!title) throw new Error('title is required')
      let examDate = patch.examDate !== undefined ? String(patch.examDate || '').trim() : row.exam_date || ''
      if (examDate && !/^\d{4}-\d{2}-\d{2}$/.test(examDate)) throw new Error('examDate must be YYYY-MM-DD')
      const note = patch.note !== undefined ? String(patch.note || '') : row.note
      write(() =>
        db
          .prepare('UPDATE subjects SET title=?, exam_date=?, note=? WHERE id=?')
          .run(title, examDate || null, note, id),
      )
      return { id, title, examDate: examDate || null, note }
    },

    /**
     * Delete stored content. `tasks` keeps the study catalog (subjects, shelf,
     * study tasks); `all` wipes that too. Settings and habit history survive.
     */
    resetData(scope = 'all') {
      const tables = ['plan', 'notifications', 'trash', 'study_plan', 'study_materials']
      if (scope === 'all') {
        tables.push('external_study_permissions')
        tables.push('study_groups')
        tables.push('items', 'subjects', 'topics', 'mistakes', 'shelf_items', 'study_task_materials', 'study_tasks')
        tables.push('study_day_progress', 'study_day_targets')
      }
      let removedItems = 0
      const clear = () => write(() => {
        db.prepare("DELETE FROM ui_state WHERE key='reminder-budget'").run()
        for (const table of tables) {
          const result = db.prepare(`DELETE FROM ${table}`).run()
          if (table === 'items') removedItems = result.changes
        }
        if (scope === 'tasks') {
          removedItems = db.prepare('DELETE FROM items WHERE NOT EXISTS (SELECT 1 FROM study_tasks WHERE item_id=items.id)').run().changes
          db.prepare("UPDATE items SET parent_id=NULL, depends_on='[]'").run()
          for (const task of db.prepare('SELECT * FROM study_tasks').all()) {
            if (!getItem(task.item_id)) task.item_id = this.attachStudyItemNode(task.id, task.title)
            syncStudyMirror(task, new Date())
          }
        }
      })
      if (scope === 'all') externalStudy.resetAuthorizations(studyGroups.externalList(), clear)
      else clear()
      return { scope, cleared: tables, removedItems }
    },

    updateMistake(id, patch) {
      const row = db.prepare('SELECT * FROM mistakes WHERE id=?').get(id)
      if (!row) throw new Error(`mistake not found: ${id}`)
      const question = patch.question !== undefined ? String(patch.question || '').trim() : row.question
      if (!question) throw new Error('question is required')
      const answer = patch.answer !== undefined ? String(patch.answer || '') : row.answer
      const reason = patch.reason !== undefined ? String(patch.reason || '') : row.reason
      write(() =>
        db.prepare('UPDATE mistakes SET question=?, answer=?, reason=? WHERE id=?').run(question, answer, reason, id),
      )
      return { id, question, answer, reason }
    },

    /** Build a ready-to-send explanation request for the owning conversation. */
    mistakeBrief(id) {
      const row = db.prepare('SELECT * FROM mistakes WHERE id=?').get(id)
      if (!row) throw new Error(`mistake not found: ${id}`)
      const task = row.task_id ? db.prepare('SELECT title FROM study_tasks WHERE id=?').get(row.task_id) : null
      const provenance = safeJson(row.provenance, [])
      const citations = (Array.isArray(provenance) ? provenance.filter(Boolean) : []).map((source) =>
        [source.title, source.url || source.path, source.file,
          source.pdfPage ? 'PDF 第 ' + source.pdfPage + ' 页' : '',
          source.bookPage ? '印刷页 ' + source.bookPage : '', source.section].filter(Boolean).join(' · '),
      ).filter(Boolean)
      const lines = [
        '讲解下面这道错题，只讲解、不要修改熟练度、不要出题：',
        `题目：${row.question}`,
        row.answer ? `正确答案：${row.answer}` : '',
        row.reason ? `我的错误原因：${row.reason}` : '',
        row.memory_tip ? `已有记忆提示：${row.memory_tip}` : '',
        citations.length > 0 ? '资料来源：\n' + citations.join('\n') : row.source ? '资料来源：' + row.source : '',
        '请完整复述题目，再说明错因、正确思路、一个辨析方法和一句可自行回忆的提示。',
      ].filter(Boolean)
      return {
        id,
        taskTitle: task ? task.title : '',
        prompt: lines.join('\n'),
      }
    },


    dailyAdviceInput(day, now = new Date()) {
      const weekday = new Date(day + 'T12:00:00').getDay()
      const habits = this.studyHabitSummary(14, now)
      const allStudyTasks = this.listStudyTasks(now)
      const externalOnly = (task) => task.externalWorkspaceId && !task.shared && !task.parentGroupId
      const chosen = new Set(studyGroups.plannedCourses(day).map((row) => row.task_id))
      const available = allStudyTasks.filter((task) => !task.scheduled && !task.missing && (!task.parentGroupId || chosen.has(task.id)))
      const tasks = available.filter((task) => !externalOnly(task) && !task.doneToday)
        .sort((a, b) => Number(chosen.has(b.id)) - Number(chosen.has(a.id)))
      const externalTasks = available.filter(externalOnly)
      const pendingExternal = externalTasks.filter((task) => !task.doneToday)
      const mirrors = new Set(db.prepare('SELECT item_id FROM study_tasks WHERE item_id IS NOT NULL').all().map((row) => row.item_id))
      const pending = allItems().filter((item) => !item.archivedAt && !item.deletedAt && !isDone(item) && !mirrors.has(item.id))
      const end = new Date(day + 'T04:00:00')
      end.setDate(end.getDate() + 1)
      const cutoff = end.getTime()
      const urgent = pending.filter((item) => item.dueAt && Date.parse(item.dueAt) < cutoff)
      const ranked = urgent.length ? urgent : pending
      const week = this.studyTimeWeek()
      return {
        day,
        localHour: now.getHours(),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        weekend: weekday === 0 || weekday === 6,
        plan: {
          outstanding: pending.length,
          dueOrOverdue: urgent.length,
          priorities: ranked.sort((a, b) => (b.priority ?? 5) - (a.priority ?? 5) ||
            (a.dueAt || '~').localeCompare(b.dueAt || '~')).slice(0, 5).map((item) => ({
              title: item.title.slice(0, 80),
              priority: item.priority,
              deadline: item.dueAt ? new Date(item.dueAt).toLocaleString() : null,
            })),
        },
        study: {
          minutesPlanned: week.days.find((entry) => entry.day === day)?.planned ?? null,
          ...(externalTasks.length === 0 ? {} : {
            externalProgress: {
              tasks: externalTasks.length,
              completed: externalTasks.length - pendingExternal.length,
              answeredNew: externalTasks.reduce((total, task) => total + task.answeredNew, 0),
              answeredReview: externalTasks.reduce((total, task) => total + task.answeredReview, 0),
              newRemaining: pendingExternal.reduce((total, task) => total + Math.max(0, task.targetNew - task.answeredNew), 0),
              reviewRemaining: pendingExternal.reduce((total, task) => total + Math.max(0, task.targetReview - task.answeredReview), 0),
            },
          }),
          goals: tasks.slice(0, 5).map((task) => ({
            title: task.title.slice(0, 80),
            newRemaining: Math.max(0, task.targetNew - task.answeredNew),
            reviewRemaining: Math.max(0, task.targetReview - task.answeredReview),
          })),
        },
        habits: {
          practice: habits.practice,
          activeDays: habits.activeDays,
          averageStudyMinutes: habits.averageMinutes,
          commonHours: habits.hours.filter((slot) => slot.seconds >= 60)
            .sort((a, b) => b.seconds - a.seconds).slice(0, 3).map((slot) => slot.hour),
          studyGoalDays: habits.studyGoalDays,
          studyDoneDays: habits.studyDoneDays,
          planningCompleted: habits.planningCompleted,
          planningOnTime: habits.planningOnTime,
          planningWithDeadline: habits.planningWithDeadline,
        },
      }
    },

    studyAdviceContext(now, settings = readSettings()) {
      const day = dayKeyOf(now)
      const calendar = this.readUiState('calendar-context')
      const cached = calendar?.preference === settings.adviceRegion ? calendar : null
      return {
        region: cached?.region?.label || settings.adviceRegion,
        weather: cached?.days?.[day]?.weather || null,
        holiday: cached?.days?.[day]?.holiday || null,
      }
    },

    todayTip(now = new Date(), refresh = false) {
      const day = studyDayKey(now)
      const cache = db.prepare('SELECT * FROM daily_tips WHERE day=?').get(day)
      const settings = readSettings()
      const info = {
        day, createdAt: cache?.created_at || '',
        regionPreference: settings.adviceRegion,
        region: cache?.region || '',
        automatic: settings.dailyAdvice,
        source: cache?.source || 'local',
      }
      if (cache && cache.source !== 'legacy' && !refresh) return { ...info, text: cache.text, cached: true }
      const input = this.dailyAdviceInput(day, now)
      const context = this.studyAdviceContext(now, settings)
      const first = input.plan.priorities[0]
      const learning = input.study.goals[0]
      const external = input.study.externalProgress
      const hour = input.habits.commonHours.find((one) => one >= now.getHours())
      const lines = [
        first ? '先做「' + first.title + '」。给它留 25 分钟，先完成最紧要的一步。' : '先选出今天最重要的一件事，再给它留 25 分钟。',
        learning ? '给「' + learning.title + '」留一段时间，优先处理剩余的 ' + learning.reviewRemaining + ' 个复习项，再做新内容。' : null,
        external && external.tasks > external.completed
          ? '外部学习还剩 ' + external.reviewRemaining + ' 项复习和 ' + external.newRemaining + ' 项新内容，给它们留出一个学习时段。'
          : null,
        hour === undefined ? '在工作和学习之间留出短休息，晚上花几分钟整理明天的第一件事。' :
          '可以把一段学习安排在 ' + String(hour).padStart(2, '0') + ':00 左右。最近这个时段用得较多。',
        learning && (context.weather?.precipitationProbability >= 50 || context.weather?.wmoCode >= 95)
          ? '给复习留一段室内时间，方便配合出行安排。' : null,
      ]
      const text = lines.filter(Boolean).join('\n')
      const createdAt = nowIso()
      db.prepare(`INSERT INTO daily_tips (day,text,created_at,source,region) VALUES (?,?,?,'local',?)
        ON CONFLICT(day) DO UPDATE SET text=excluded.text,created_at=excluded.created_at,source='local',region=excluded.region
        WHERE daily_tips.source='legacy' OR ?`).run(day, text, createdAt, context.region, Number(refresh))
      return { ...info, source: 'local', text, region: context.region, createdAt, cached: false }
    },

    claimDailyAdvice(day, now = new Date(), force = false) {
      return write(() => {
        const existing = db.prepare('SELECT model_attempted FROM daily_tips WHERE day=?').get(day)
        if (existing?.model_attempted && !force) return false
        const fallback = this.todayTip(now)
        db.prepare(`INSERT INTO daily_tips (day,text,created_at,source,model_attempted)
          VALUES (?,?,?,'local',1)
          ON CONFLICT(day) DO UPDATE SET model_attempted=1`).run(day, fallback.text, nowIso())
        return true
      }, true)
    },

    saveDailyAdvice(day, text, region, source = 'deepseek', requestedAt = null) {
      if (storeClosed) return
      if (text) return db.prepare(`UPDATE daily_tips SET text=?,source=?,region=?,created_at=?,model_attempted=1
        WHERE day=? AND (? IS NULL OR source!='chatgpt' OR created_at<=?)`)
        .run(text, source, region, nowIso(), day, requestedAt, requestedAt).changes > 0
      else db.prepare('UPDATE daily_tips SET region=? WHERE day=?').run(region, day)
    },

    /** Give already-linked study tasks the 学习 type and tag so they never fall under 未分类. */
    normalizeStudyItems() {
      let fixed = 0
      db.exec(`UPDATE items SET task_type='学习' WHERE parent_id IS NULL AND title='学习'
        AND COALESCE(task_type,'')='' AND id IN (
          SELECT mirror.parent_id FROM study_tasks JOIN items AS mirror ON mirror.id=study_tasks.item_id
        )`)
      for (const row of db.prepare('SELECT item_id FROM study_tasks WHERE item_id IS NOT NULL').all()) {
        const item = db.prepare('SELECT * FROM items WHERE id=?').get(row.item_id)
        if (!item) continue
        const tags = safeJson(item.tags, [])
        const hasTag = tags.includes('学习')
        if (item.task_type === '学习' && hasTag) continue
        const nextTags = hasTag ? tags : [...tags, '学习']
        write(() =>
          db.prepare('UPDATE items SET task_type=?, tags=? WHERE id=?').run('学习', JSON.stringify(nextTags), item.id),
        )
        fixed += 1
      }
      return { fixed }
    },

    /**
     * The tag library starts from what tasks already carry, so existing tags are
     * never invisible just because they were never typed into settings.
     */
    syncTagLibrary() {
      const used = new Set()
      for (const row of db.prepare("SELECT tags FROM items WHERE tags IS NOT NULL AND tags<>'[]'").all()) {
        try {
          for (const tag of JSON.parse(row.tags || '[]')) if (tag) used.add(String(tag))
        } catch {
          // A corrupt value is skipped; other rows still contribute.
        }
      }
      // Seed only when the user never touched the library. An explicit empty
      // list means "I deleted these", so deletions must stick.
      const stored = db.prepare("SELECT value FROM settings WHERE key='tags'").get()
      if (stored) return { added: 0 }
      if (used.size === 0) return { added: 0 }
      write(() =>
        db.prepare('INSERT OR REPLACE INTO settings (key,value) VALUES (?,?)').run('tags', JSON.stringify([...used])),
      )
      return { added: used.size }
    },

    readUiState(key) {
      const row = db.prepare('SELECT value FROM ui_state WHERE key=?').get(String(key))
      if (!row) return null
      try {
        return JSON.parse(row.value)
      } catch {
        return null
      }
    },
    calendarTransaction(operation) {
      return write(operation, true)
    },
    readAppearance() {
      return Object.fromEntries(APPEARANCE_KEYS.map((key) => [key, this.readUiState(key)]))
    },

    saveUiState(key, value) {
      this.saveUiStates({ [key]: value })
      return { key: String(key) }
    },

    saveUiStates(patch) {
      write(() => {
        const statement = db.prepare('INSERT OR REPLACE INTO ui_state (key,value) VALUES (?,?)')
        for (const [key, value] of Object.entries(patch)) statement.run(key, JSON.stringify(value ?? null))
      })
    },

    listLearning() {
      const subjects = db.prepare('SELECT * FROM subjects ORDER BY position IS NULL, position, created_at, id').all()
      const subjectTasks = new Map()
      for (const row of db.prepare('SELECT subject_id,id AS task_id FROM study_tasks WHERE subject_id IS NOT NULL ORDER BY created_at,id').all()) {
        if (!subjectTasks.has(row.subject_id)) subjectTasks.set(row.subject_id, [])
        subjectTasks.get(row.subject_id).push(row.task_id)
      }
      const topics = db.prepare('SELECT * FROM topics ORDER BY created_at').all()
      const now = nowIso()
      // Attach the shelf materials linked to each plan entry in one query.
      const byPlan = new Map()
      for (const row of db
        .prepare(
          'SELECT m.plan_id AS plan_id, s.id AS id, s.title AS title, s.path AS path FROM study_materials m JOIN shelf_items s ON s.id = m.shelf_id',
        )
        .all()) {
        if (!byPlan.has(row.plan_id)) byPlan.set(row.plan_id, [])
        byPlan.get(row.plan_id).push({ id: row.id, title: row.title, path: row.path })
      }
      const materialsFor = (planId) => byPlan.get(planId) || []
      return {
        gradingDefault: readSettings().gradingDefault,
        subjects: subjects.map((row) => ({
          id: row.id,
          title: row.title,
          note: row.note,
          examDate: row.exam_date || null,
          taskIds: subjectTasks.get(row.id) || [],
        })),
        topics: topics.map((row) => ({
          id: row.id,
          subjectId: row.subject_id || null,
          title: row.title,
          mastery: clampMastery(row.mastery),
          reviewAt: row.review_at || null,
          lockUntil: row.lock_until || null,
          masteredAt: row.mastered_at || null,
          note: row.note,
          due: Boolean(row.review_at && row.review_at <= now),
        })),
        plan: db
          .prepare('SELECT * FROM study_plan ORDER BY date, created_at')
          .all()
          .map((row) => ({
            id: row.id,
            date: row.date,
            subjectId: row.subject_id,
            topicId: row.topic_id || null,
            kind: row.kind,
            minutes: row.minutes,
            doneAt: row.done_at || null,
            taskId: row.task_id || null,
            materials: materialsFor(row.id),
          })),
        mistakes: db
          .prepare('SELECT * FROM mistakes ORDER BY created_at DESC')
          .all()
          .map((row) => ({
            id: row.id,
            subjectId: row.subject_id || null,
            question: row.question,
            answer: row.answer,
            reason: row.reason,
            source: row.source,
            tags: safeJson(row.tags, []),
            reviewAt: row.review_at || null,
            due: Boolean(row.review_at && row.review_at <= now),
          })),
      }
    },
    addSubject(input) {
      const title = String(input.title || '').trim()
      if (!title) throw new Error('title is required')
      if (input.examDate && Number.isNaN(new Date(input.examDate).getTime())) {
        throw new Error('invalid examDate')
      }
      const subject = {
        id: newId('subject'),
        title,
        note: String(input.note || ''),
        examDate: input.examDate || null,
        createdAt: nowIso(),
      }
      write(() =>
        db
          .prepare('INSERT INTO subjects (id,title,note,exam_date,created_at,updated_at) VALUES (?,?,?,?,?,?)')
          .run(subject.id, subject.title, subject.note, subject.examDate, subject.createdAt, subject.createdAt),
      )
      return subject
    },
    addTopic(input) {
      const title = String(input.title || '').trim()
      if (!title) throw new Error('title is required')
      if (input.subjectId) {
        const subject = db.prepare('SELECT id FROM subjects WHERE id=?').get(input.subjectId)
        if (!subject) throw new Error(`subject not found: ${input.subjectId}`)
      }
      const topic = {
        id: newId('topic'),
        subjectId: input.subjectId || null,
        title,
        mastery: clampMastery(input.mastery ?? 4),
        reviewAt: input.reviewAt || scheduleReview(clampMastery(input.mastery ?? 4)),
        note: String(input.note || ''),
        createdAt: nowIso(),
      }
      write(() =>
        db
          .prepare(
            'INSERT INTO topics (id,subject_id,title,mastery,review_at,note,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)',
          )
          .run(
            topic.id,
            topic.subjectId,
            topic.title,
            topic.mastery,
            topic.reviewAt,
            topic.note,
            topic.createdAt,
            topic.createdAt,
          ),
      )
      return topic
    },
    setMastery(id, mastery, reviewAt) {
      const row = db.prepare('SELECT * FROM topics WHERE id=?').get(id)
      if (!row) throw new Error(`topic not found: ${id}`)
      let value = clampMastery(mastery)
      // While a topic sits in its post-zero cooldown the score cannot rise.
      if (
        row.lock_until &&
        new Date(row.lock_until).getTime() > Date.now() &&
        value > clampMastery(row.mastery)
      ) {
        value = clampMastery(row.mastery)
      }
      const now = nowIso()
      // Falling to zero starts a cooldown: it still shows up every day, but the
      // score cannot rise until the cooldown ends.
      let lockUntil = row.lock_until || null
      if (value === 0) {
        if (!lockUntil || new Date(lockUntil).getTime() <= Date.now()) {
          lockUntil = new Date(Date.now() + 3 * 86400000).toISOString()
        }
      } else {
        lockUntil = null
      }
      const masteredAt = value >= 10 ? row.mastered_at || now : null
      const next = reviewAt || scheduleReview(value)
      write(() =>
        db
          .prepare('UPDATE topics SET mastery=?, review_at=?, lock_until=?, mastered_at=?, updated_at=? WHERE id=?')
          .run(String(value), next, lockUntil, masteredAt, now, id),
      )
      return { id, mastery: value, reviewAt: next, lockUntil, masteredAt }
    },
    exportData() {
      return exportBackup(db, {
        exportedAt: nowIso(),
        plan: readPlan(),
        items: allItems(),
        settings: readSettings(),
      }, this.readAppearance(), backupImages)
    },
    importData(payload) {
      if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
          ![undefined, 1, 2].includes(payload.version)) throw new PlannerBackupError('无效或不支持的备份 / Invalid or unsupported backup')
      const backup = payload.version === 2 ? prepareBackup(db, payload) : null
      const incoming = Array.isArray(payload.items) ? payload.items : []
      const stamp = nowIso()
      let added = 0
      let updated = 0
      let settingsApplied = 0
      let restored = 0
      let planApplied = false
      const writtenImages = []
      const merge = () => {
        for (const raw of incoming) {
          if (!raw || typeof raw.id !== 'string') continue
          const title = String(raw.title || '').trim()
          if (!title) continue
          const existing = getItem(raw.id)
          if (backup && existing) continue
          if (existing) updated += 1
          else added += 1
          db.prepare(
            `INSERT OR REPLACE INTO items (${ITEM_COLUMNS}) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          ).run(
            raw.id,
            typeof raw.kind === 'string' && raw.kind.trim() ? raw.kind.trim() : 'task',
            title,
            raw.parentId || null,
            Number.isFinite(raw.order) ? raw.order : 0,
            String(raw.note || ''),
            raw.status || null,
            normalizePriority(raw.priority),
            JSON.stringify(Array.isArray(raw.dependsOn) ? raw.dependsOn : []),
            raw.dueAt || null,
            raw.recurrence ? JSON.stringify(raw.recurrence) : null,
            raw.completedAt || null,
            raw.completionNote || null,
            raw.archivedAt || null,
            raw.deletedAt || null,
            raw.createdAt || stamp,
            raw.updatedAt || stamp,
            raw.lastNotifiedAt || null,
            raw.deferStartedAt || null,
            JSON.stringify(normalizeTags(raw.tags)),
            raw.taskType || null,
            raw.startAt || null,
            raw.location || null,
          )
          const boardOrder = Number.isInteger(raw.boardOrder) ? raw.boardOrder : existing?.boardOrder
          if (Number.isInteger(boardOrder)) db.prepare('UPDATE items SET board_order=? WHERE id=?').run(boardOrder, raw.id)
          const recurrenceSourceId = typeof raw.recurrenceSourceId === 'string' ? raw.recurrenceSourceId : existing?.recurrenceSourceId
          if (recurrenceSourceId) db.prepare('UPDATE items SET recurrence_source_id=? WHERE id=?').run(recurrenceSourceId, raw.id)
        }
        if (added || updated) validateImportedTaskGraph(allItems())
        if (payload.plan && typeof payload.plan.bodyMarkdown === 'string' && (!backup || !readPlan().updatedAt)) {
          db.prepare('INSERT OR REPLACE INTO plan (id,title,body_markdown,updated_at) VALUES (?,?,?,?)').run(
            'plan',
            payload.plan.title || '规划书',
            payload.plan.bodyMarkdown,
            nowIso(),
          )
          planApplied = true
        }
        if (payload.settings && typeof payload.settings === 'object') {
          const patch = {}
          const stored = new Set(db.prepare('SELECT key FROM settings').all().map((row) => row.key))
          for (const [key, value] of Object.entries(payload.settings)) {
            if (Object.hasOwn(DEFAULT_SETTINGS, key) && (!backup || !stored.has(key))) patch[key] = value
          }
          saveSettings(patch)
          settingsApplied = Object.keys(patch).length
        }
        if (!backup) return
        restored = backup.restoreRows()
        this.saveUiStates(backup.restoreAppearance(this.readAppearance(), BACKGROUND_AREAS.some(backgroundFile)))
        for (const image of backup.assets) {
          const target = backgroundAssetPath(image.name)
          if (!existsSync(target)) {
            saveBackgroundAsset(image.buffer, image.ext)
            writtenImages.push(target)
          }
        }
        for (const [area, image] of backup.legacy) {
          if (backgroundFile(area)) continue
          const target = join(BACKGROUND_DIR, `${area}.${image.ext}`)
          writeFileSync(target, image.buffer, { flag: 'wx' })
          writtenImages.push(target)
        }
      }
      try {
        write(merge)
      } catch (error) {
        for (const path of writtenImages) {
          try { unlinkSync(path) } catch { /* Keep the original import error. */ }
        }
        throw error
      }
      return { added, updated, settingsApplied, restored, planApplied }
    },
    scan,
    deliverHostNotification: reminders.deliver,
    pendingNotifications() {
      return reminders.pending()
    },
    ackNotifications(ids, at = nowIso()) {
      return write(() => reminders.acknowledge(ids, at))
    },
    claimSystemNotification: reminders.claimSystem,
    finishSystemNotification: reminders.finishSystem,
    ackSystemNotification: reminders.acknowledgeSystem,
    savePlan(bodyMarkdown) {      const updatedAt = nowIso()
      write(() =>
        db
          .prepare('INSERT OR REPLACE INTO plan (id,title,body_markdown,updated_at) VALUES (?,?,?,?)')
          .run('plan', readPlan().title, String(bodyMarkdown ?? ''), updatedAt),
      )
      return { title: readPlan().title, updatedAt, bodyMarkdown: String(bodyMarkdown ?? '') }
    },
    isSessionEnabled(sessionId, studyPreset = false) {
      const row = db.prepare('SELECT enabled,planning_enabled FROM session_flags WHERE session_id=?').get(sessionId)
      // Older learning presets wrote enabled automatically. Only ordinary conversations inherit that column.
      return row?.planning_enabled == null ? !studyPreset && row?.enabled === 1 : row.planning_enabled === 1
    },
    setSessionEnabled(sessionId, enabled) {
      write(() => db.prepare(`INSERT INTO session_flags(session_id,enabled,planning_enabled) VALUES (?,?,?)
        ON CONFLICT(session_id) DO UPDATE SET enabled=excluded.enabled,planning_enabled=excluded.planning_enabled`)
        .run(sessionId, Number(enabled), Number(enabled)))
      return Boolean(enabled)
    },
    assertOrdinaryPlanningItem(id) {
      if (this.isPlanTask(id)) throw new Error('学习任务请通过学习工具管理。')
    },
  }

  const studyActivity = createStudyActivity(db, write, studyDayKey)
  const nativeAnswers = createNativeStudyAnswers(db, {
    write,
    targetForDay: (task, day) => store.effectiveTarget(task, day),
    findTask: (id) => db.prepare('SELECT * FROM study_tasks WHERE id=?').get(id),
    withKnowledge(task, operation) {
      const external = externalStudy.forTask(task.id)
      const seal = !external || external.path !== task.workspace_path
      if (seal) store.unsealLearningFiles(task)
      let conn
      try {
        conn = store.openKnowledge(task, false)
        conn.exec('PRAGMA synchronous=FULL; PRAGMA busy_timeout=250')
        return operation(conn)
      } finally {
        try { conn?.close() } finally { if (seal) store.sealLearningFiles(task) }
      }
    },
    applyScore(task, receipt, scored, now) {
      const day = receipt.study_day
      if (scored.mastered && scored.correct !== null) {
        db.prepare('DELETE FROM mistakes WHERE item_id=? AND task_id=?').run(receipt.item_id, task.id)
      }
      appendStudyProgress(task.id, day, scored)
      const progress = store.dayProgress(task.id, day)
      const newDone = progress.answeredNew >= receipt.target_new || scored.poolNew === 0
      const reviewDone = progress.answeredReview >= receipt.target_review || scored.poolReview === 0
      if (countsForGoal(scored) && newDone && reviewDone) finishStudyDayAt(task.id, new Date(receipt.answered_at), now, day)
      const { poolNew, poolReview, ...result } = scored
      return {
        ...result, answerId: receipt.answer_id, answeredDay: day,
        answeredToday: progress.answered, targetToday: receipt.target_new + receipt.target_review,
        answeredNew: progress.answeredNew, targetNew: receipt.target_new,
        answeredReview: progress.answeredReview, targetReview: receipt.target_review,
        finishedToday: day === studyDayKey(now) && studyTaskState(requireStudyTaskRow(task.id), now) === 'done',
      }
    },
  })
  const studyProfile = createStudyProfile(db, write, { validDate: validStudyDate, dayKey: dayKeyOf })
  const studyPermissions = createExternalStudyPermissions(db, {
    write, summary: (now) => store.studyHabitSummary(14, now), studyDay: studyDayKey,
    discardProfile: studyProfile.discardWorkspace,
  })
  const externalStudy = createExternalStudy(db, {
    policy, askGrading: () => readSettings().gradingPrompt,
    groupAt: (root) => studyGroups.ownsRoot(root),
    groupOf: (taskId) => studyGroups.member.get(taskId)?.group_id,
    dshOnly: (taskId) => Boolean(studyGroups.member.get(taskId)?.dsh_only),
    habits: studyPermissions.data, toolGrant: studyPermissions.toolGrant, clearPermissions: studyPermissions.forget,
    planningGrant: studyPermissions.planningGrant,
    profileGrant: studyPermissions.profileGrant,
    allowIndependentCourse: (taskId) => studyGroups.allowIndependentCourse(taskId),
    recoverNative: (task) => nativeAnswers.recoverTask(task, new Date()),
    dataDir: realpathSync(DATA_DIR),
    write, task: requireStudyTaskRow, studyDay: studyDayKey,
    register: (input) => store.registerStudyTask(input),
    progress: (id, day) => store.dayProgress(id, day),
    target: (task, day) => store.effectiveTarget(task, day),
    history: (id) => store.studyProgress(id, 14),
    week: () => store.studyTimeWeek(),
    finish: finishStudyDayAt,
    answer(id, answers, at, now) {
      const task = requireStudyTaskRow(id)
      const day = studyDayKey(at)
      const goal = store.effectiveTarget(task, day)
      for (const answer of answers) {
        appendStudyProgress(id, day, answer)
        if (answer.mastered === true) {
          db.prepare('DELETE FROM mistakes WHERE item_id=? AND task_id=?').run(answer.itemId, id)
        } else if (answer.correct !== true && trimText(answer.mistake?.question, 60000)) {
          const mistake = answer.mistake
          store.addMistake({
            taskId: id, itemId: answer.itemId, answerId: answer.answerId, hintLevel: answer.hintLevel, subjectId: task.subject_id,
            question: trimText(mistake.question, 60000), answer: trimText(mistake.answer, 10000),
            reason: trimText(mistake.reason, 4000), memoryTip: trimText(mistake.memoryTip, 4000),
            source: trimText(mistake.source, 1000),
          }, mistake.sources, at.toISOString())
        }
        const progress = store.dayProgress(id, day)
        if (countsForGoal(answer) && (progress.answeredNew >= goal.newTarget || answer.poolNewEmpty === true) &&
            (progress.answeredReview >= goal.reviewTarget || answer.poolReviewEmpty === true)) {
          finishStudyDayAt(id, at, now)
        }
      }
    },
    addWeek(entries) {
      const insert = db.prepare('INSERT OR IGNORE INTO study_time_targets(day,minutes,note) VALUES (?,?,?)')
      for (const entry of entries) {
        if (!validWeekEntry(entry)) continue
        insert.run(entry.day, entry.minutes, trimText(entry.note, 240))
      }
    },
  })
  const studyGroups = createStudyGroups(db, {
    write, dataDir: realpathSync(DATA_DIR), studyDay: studyDayKey,
    tasks: (now) => store.listStudyTasks(now), external: externalStudy, permissions: studyPermissions,
  })
  store.sharedCourse = (id, session, path, operation, args) => {
    const task = requireStudyTaskRow(id)
    const workspace = externalStudy.forTask(id)
    if (!workspace?.shared || studyGroups.member.get(id) || !session?.id) throw new Error('该任务未共享给当前学习对话')
    const actualPath = session.header?.cwd || session.cwd || path
    if (!actualPath || !existsSync(actualPath) || realpathSync(actualPath) !== realpathSync(workspace.path) ||
        (task.session_id && task.session_id !== session.id)) throw new Error('请从此任务原有的学习工作区继续')
    return externalStudy.groupCommand(id, operation, args)
  }
  store.syncExternalStudies = (now) => {
    externalStudy.sync(now)
    studyGroups.sync(now)
  }
  store.refreshStudyTaskShare = refreshStudyTaskShare
  store.externalWorkspaces = () => [...externalStudy.list(), ...studyGroups.externalList()]
    .map((folder) => ({ ...folder,
      habitsShared: studyPermissions.enabled(folder.id, folder.path), toolsShared: Boolean(studyPermissions.toolGrant(folder.id, folder.path)),
      planningShared: Boolean(studyPermissions.planningGrant(folder.id, folder.path)) }))
  store.setExternalCapability = (id, capability, enabled) => {
    const folder = store.externalWorkspaces().find((item) => item.id === id)
    if (enabled === true && folder && !folder.missing && ['habits', 'tools', 'planning'].includes(capability)) {
      if (folder.groupId) studyGroups.refreshSharedKit(id)
      else externalStudy.refreshTaskKit(folder.taskId)
    }
    studyPermissions.set(folder, capability, enabled)
    return store.externalWorkspaces()
  }
  store.profileView = () => ({ ...studyProfile.view(), workspaces: store.externalWorkspaces().map((folder) => {
    const access = studyPermissions.profileAccess(folder.id, folder.path)
    return { id: folder.id, title: folder.title || folder.taskTitle, missing: folder.missing, read: access?.read || [], submit: access?.submit || [] }
  }) })
  store.setExternalProfileAccess = (input) => {
    const folder = store.externalWorkspaces().find((item) => item.id === input.id)
    if (input.enabled === true && folder && !folder.missing && PROFILE_KINDS.includes(input.kind) && ['read', 'submit'].includes(input.access)) {
      if (folder.groupId) studyGroups.refreshSharedKit(folder.id)
      else externalStudy.refreshTaskKit(folder.taskId)
    }
    studyPermissions.setProfile(folder, input)
  }
  if (backupOnOpen) writeBackup(db)
  return Object.assign(store, { externalStudy, studyGroups, studyPermissions, studyProfile })
}

export async function configureStudyGroup({ title, root, courses }) {
  const store = createStore({ backupOnOpen: false })
  try {
    const all = store.listStudyTasks()
    const ids = courses.map((path) => {
      const match = all.find((task) => task.workspacePath === path ||
        (existsSync(task.workspacePath) && existsSync(path) && realpathSync(task.workspacePath) === realpathSync(path)))
      if (!match) {
        const existing = all.find((task) => task.workspacePath === join(root, basename(path)))
        if (existing) return existing.id
        throw new Error('未找到课程对应的现有学习任务：' + basename(path))
      }
      return match.id
    })
    let group = store.studyGroups.create({ title, root })
    for (const id of ids) group = await store.studyGroups.attach(group.id, id)
    return group
  } finally { store.close() }
}

export function restrictStudyGroupCourses(title, paths) {
  const store = createStore({ backupOnOpen: false })
  try {
    const group = store.studyGroups.list().find((entry) => entry.title === title)
    if (!group) throw new Error('学习分组不存在')
    const tasks = paths.map((path) => {
      const task = group.tasks.find((entry) => realpathSync(entry.workspacePath) === realpathSync(path))
      if (!task) throw new Error('该课程不在指定父分组')
      return task
    })
    for (const task of tasks) store.studyGroups.setManagement(group.id, task.id, false)
    return store.studyGroups.status(group.id)
  } finally { store.close() }
}

/** Closely spaced desktop servers share one startup backup. Keep manual and migration snapshots. */
async function writeBackup(db) {
  try {
    mkdirSync(BACKUP_DIR, { recursive: true })
    const automatic = () => readdirSync(BACKUP_DIR)
      .filter((name) => /^data-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z\.db$/.test(name))
      .sort()
    const previous = automatic().at(-1)
    if (previous) {
      const last = statSync(join(BACKUP_DIR, previous))
      if (last.size && Date.now() - last.mtimeMs < 300000 && last.mtimeMs <= Date.now()) return
    }
    const stamp = nowIso().replace(/[:.]/g, '-')
    await backup(db, join(BACKUP_DIR, `data-${stamp}.db`))
    const files = automatic()
    for (const name of files.slice(0, Math.max(0, files.length - MAX_BACKUPS))) {
      unlinkSync(join(BACKUP_DIR, name))
    }
  } catch {
    // A failed backup must never keep the plugin from serving.
  }
}

function renderJson(_args, value) {
  return [{ type: 'text', text: JSON.stringify(value, null, 2) }]
}

function objectSchema(properties, required) {
  const schema = { type: 'object', properties: properties || {} }
  if (required && required.length > 0) schema.required = required
  return schema
}

const OVERVIEW_LIMIT = 20

function buildTools(store) {
  const studyWorkspace = (exec, fallback) => exec?.agent?.session?.header?.cwd || exec?.agent?.session?.cwd || fallback
  const strings = { type: 'string' }

  return [
    {
      definition: {
        name: 'planner_overview',
        description:
          'Read a short plan summary: counts plus up to 20 overdue, today, due-soon and blocked tasks with ids. Ask for details with planner_get_plan or item-level tools.',
        parameters: objectSchema({}),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute() {
          const today = dayKeyOf(new Date())
          const soonLimit = dayKeyOf(new Date(Date.now() + 3 * 86400000))
          const buckets = { overdue: [], today: [], soon: [], later: [], blocked: [] }
          for (const item of store.snapshot().items) {
            if (!isTaskLike(item.kind) || item.derived.archived || item.derived.done) continue
            if (item.derived.blocked) buckets.blocked.push(item)
            const date = item.dueAt || item.startAt
            if (!date) continue
            const day = dayKeyOf(new Date(date))
            if (day < today) buckets.overdue.push(item)
            else if (day === today) buckets.today.push(item)
            else if (day <= soonLimit) buckets.soon.push(item)
            else buckets.later.push(item)
          }
          const summarize = (items) =>
            items.slice(0, OVERVIEW_LIMIT).map((item) => ({ id: item.id, title: item.title, dueAt: item.dueAt || null }))
          return {
            planTitle: store.readPlan().title,
            planUpdatedAt: store.readPlan().updatedAt,
            counts: Object.fromEntries(Object.entries(buckets).map(([key, items]) => [key, items.length])),
            truncated: Object.fromEntries(
              Object.entries(buckets).map(([key, items]) => [key, Math.max(0, items.length - OVERVIEW_LIMIT)]),
            ),
            overdue: summarize(buckets.overdue),
            today: summarize(buckets.today),
            soon: summarize(buckets.soon),
            blocked: summarize(buckets.blocked),
          }
        },
      },
    },
    {
      definition: {
        name: 'planner_calendar',
        description: 'Read the planning calendar for an inclusive local date range of up to 31 days. Defaults to today. Dates use YYYY-MM-DD. Dated tasks include completed tasks; unscheduled open tasks are listed separately.',
        parameters: objectSchema({ from: strings, to: strings }),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute({ from = dayKeyOf(new Date()), to = from }) {
          if (!validStudyDate(from) || !validStudyDate(to) || to < from || Date.parse(to) - Date.parse(from) > 30 * 86400000) {
            throw new Error('Use a valid calendar date range of up to 31 days.')
          }
          const dated = []
          const undated = []
          for (const item of store.snapshot().items) {
            if (item.derived.archived || item.derived.deleted) continue
            const timestamp = item.dueAt || item.startAt
            const day = timestamp ? dayKeyOf(new Date(timestamp)) : null
            const row = { id: item.id, title: item.title, day, startAt: item.startAt || null,
              dueAt: item.dueAt || null, location: item.location || null, status: item.derived.boardColumn,
              priority: item.priority, tags: item.tags, note: item.note?.slice(0, 400) || '', studyManaged: item.derived.studyManaged }
            if (day && day >= from && day <= to) dated.push(row)
            if (!day && !item.derived.done) undated.push(row)
          }
          dated.sort((a, b) => a.day.localeCompare(b.day) || (a.dueAt || a.startAt).localeCompare(b.dueAt || b.startAt))
          return { from, to, items: dated.slice(0, 200), undated: undated.slice(0, OVERVIEW_LIMIT),
            truncated: { items: Math.max(0, dated.length - 200), undated: Math.max(0, undated.length - OVERVIEW_LIMIT) } }
        },
      },
    },
    {
      definition: {
        name: 'planner_get_plan',
        description: 'Read the long-term plan document (Markdown). Use it when the user asks about their overall plan.',
        parameters: objectSchema({}),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute() {
          return store.readPlan()
        },
      },
    },
    {
      definition: {
        name: 'planner_update_plan',
        description:
          'Replace the plan document with new Markdown. Only call it after the user approved the wording; it overwrites the whole document.',
        parameters: objectSchema(
          { bodyMarkdown: { ...strings, description: 'The complete new Markdown body.' } },
          ['bodyMarkdown'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          const plan = store.savePlan(args.bodyMarkdown)
          return { title: plan.title, updatedAt: plan.updatedAt, saved: true }
        },
      },
    },
    {
      definition: {
        name: 'item_add',
        description:
          'Create a task in the plan tree. Every node is a task; its category is derived from the top-level ancestor unless taskType is given.',
        parameters: objectSchema(
          {
            title: { ...strings, description: 'Short title.' },
            parentId: { ...strings, description: 'Parent item id; omit for a root item.' },
            dueAt: { ...strings, description: 'ISO timestamp for a deadline.' },
            startAt: {
              ...strings,
              description: 'ISO timestamp when the task may start; omit when it has already started.',
            },
            location: { ...strings, description: 'Where the task happens.' },
            priority: {
              type: 'integer',
              minimum: 0,
              maximum: 9,
              description: 'Tasks only; 0-2 low, 3-6 medium, 7-9 high.',
            },
            note: { ...strings, description: 'Optional detail.' },
            tags: {
              type: 'array',
              items: { type: 'string' },
              description: 'Free-form labels, e.g. ["考试","重点"].',
            },
            taskType: { type: 'string', description: 'Task type, e.g. 学习 / 工作 / 生活.' },
          },
          ['title'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.view(store.addItem(args))
        },
      },
    },
    {
      definition: {
        name: 'item_update',
        description: 'Change an existing item title, note, status, priority, due date or parent.',
        parameters: objectSchema(
          {
            id: { ...strings, description: 'Item id.' },
            title: strings,
            note: strings,
            status: { type: 'string', enum: ['todo', 'doing', 'active', 'paused'] },
            priority: { type: 'integer', minimum: 0, maximum: 9, description: '0-2 low, 3-6 medium, 7-9 high.' },
            dueAt: strings,
            startAt: strings,
            location: strings,
            parentId: strings,
            tags: { type: 'array', items: { type: 'string' }, description: 'Replaces the tag list.' },
            taskType: { ...strings, description: 'Task type label; empty clears it.' },
          },
          ['id'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          const { id, ...patch } = args
          return store.view(store.updateItem(id, patch))
        },
      },
    },
    {
      definition: {
        name: 'item_move',
        description: 'Move an item under another parent, or back to the root.',
        parameters: objectSchema(
          {
            id: { ...strings, description: 'Item id.' },
            parentId: { ...strings, description: 'New parent id; omit for the root.' },
          },
          ['id'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.view(store.move(args.id, args.parentId))
        },
      },
    },
    {
      definition: {
        name: 'item_archive',
        description: 'Archive a finished item so it leaves the active lists while staying recoverable.',
        parameters: objectSchema({ id: { ...strings, description: 'Item id.' } }, ['id']),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.view(store.archive(args.id))
        },
      },
    },
    {
      definition: {
        name: 'item_delete',
        description:
          'Delete an item. Its children move up one level; the delete is recoverable for 5 minutes.',
        parameters: objectSchema({ id: { ...strings, description: 'Item id.' } }, ['id']),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.deleteItem(args.id)
        },
      },
    },
    {
      definition: {
        name: 'item_reorder',
        description: 'Move an item up or down among its siblings.',
        parameters: objectSchema(
          {
            id: { ...strings, description: 'Item id.' },
            direction: { type: 'string', enum: ['up', 'down'], description: 'Which way to move it.' },
          },
          ['id', 'direction'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          store.reorder(args.id, args.direction)
          return store.view(store.getItem(args.id))
        },
      },
    },
    {
      definition: {
        name: 'study_overview',
        description: 'Summarize the learning workspace: subjects, topics, and what is due for review.',
        parameters: objectSchema({}, []),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute() {
          return store.listLearning()
        },
      },
    },
    {
      definition: {
        name: 'study_add_subject',
        description: 'Create a study subject (a course or an exam). examDate is optional: omit it for a subject without an exam.',
        parameters: objectSchema(
          {
            title: { ...strings, description: 'Subject name.' },
            note: strings,
            examDate: {
              ...strings,
              description: 'Optional exam date as YYYY-MM-DD; omit it (or pass an empty string) when there is no exam.',
            },
          },
          ['title'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.addSubject(args)
        },
      },
    },
    {
      definition: {
        name: 'study_update_subject',
        description: 'Update a subject title, note or exam date; pass an empty examDate to remove the exam.',
        parameters: objectSchema(
          {
            id: { ...strings, description: 'Subject id.' },
            title: { ...strings, description: 'New title.' },
            note: { ...strings, description: 'New note.' },
            examDate: {
              ...strings,
              description: 'YYYY-MM-DD, or an empty string to mark the subject as having no exam.',
            },
          },
          ['id'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.updateSubject(args.id, args)
        },
      },
    },
    {
      definition: {
        name: 'study_add_topic',
        description: 'Add a knowledge point under a subject.',
        parameters: objectSchema(
          {
            title: { ...strings, description: 'Knowledge point.' },
            subjectId: { ...strings, description: 'Owning subject id.' },
            mastery: {
              type: 'integer',
              minimum: 0,
              maximum: 10,
              description: 'Current mastery 0-10; defaults to 4 for a new point.',
            },
            note: strings,
          },
          ['title'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.addTopic(args)
        },
      },
    },
    {
      definition: {
        name: 'study_set_mastery',
        description: 'Record mastery for a knowledge point; the next review is scheduled from the spacing rule.',
        parameters: objectSchema(
          {
            id: { ...strings, description: 'Topic id.' },
            mastery: { type: 'integer', minimum: 0, maximum: 10, description: 'New mastery on a 0-10 scale.' },
            reviewAt: { ...strings, description: 'Optional explicit next review time (ISO).' },
          },
          ['id', 'mastery'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.setMastery(args.id, args.mastery, args.reviewAt)
        },
      },
    },
    {
      definition: {
        name: 'study_plan_done',
        description: 'Finish a study plan entry; topic entries raise mastery and reschedule the review.',
        parameters: objectSchema({ id: { ...strings, description: 'Plan entry id.' } }, ['id']),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.completePlan(args.id)
        },
      },
    },
    {
      definition: {
        name: 'study_plan_today',
        description: "Today's study plan entries.",
        parameters: objectSchema({}, []),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute() {
          return { entries: store.planToday() }
        },
      },
    },
    {
      definition: {
        name: 'study_record_sources',
        description: 'Record exact shelf citations for existing knowledge items. Preserve existing mastery and sources. Use PDF page numbers and printed book pages only when confirmed.',
        parameters: objectSchema({
          taskId: strings,
          entries: {
            type: 'array', minItems: 1, maxItems: 200,
            items: objectSchema({
              table: { type: 'string', enum: ['cards', 'points', 'questions'] },
              itemId: strings,
              shelfId: strings,
              file: { ...strings, description: 'Document path relative to the shelf directory, if applicable.' },
              pdfPage: { type: 'integer', minimum: 1, description: 'One-based PDF file page number.' },
              bookPage: { ...strings, description: 'Printed book page or page range, where verified.' },
              section: { ...strings, description: 'Exact chapter, section or web anchor.' },
            }, ['table', 'itemId', 'shelfId']),
          },
        }, ['taskId', 'entries']),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.recordStudySources(args.taskId, args.entries)
        },
      },
    },
    {
      definition: {
        name: 'study_link_materials',
        description: 'Attach shelf materials to a study plan entry, replacing the previous list.',
        parameters: objectSchema(
          {
            planId: { ...strings, description: 'Study plan entry id.' },
            shelfIds: { type: 'array', items: { type: 'string' }, description: 'Shelf item ids to attach.' },
          },
          ['planId'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.linkMaterials(args.planId, args.shelfIds || [])
        },
      },
    },
    {
      definition: {
        name: 'study_register_task',
        description:
          'Create or update an independent study task after the learner agrees, including in a conversation without a task. Uses the actual conversation workspace when available. Use study_group_create_course or study_group_add_course for group members.',
        parameters: objectSchema(
          {
            title: { ...strings, description: 'Task title, normally the conversation title.' },
            workspacePath: { ...strings, description: 'Optional actual workspace path. If neither the host nor you have a workspace, a local folder is created.' },
            template: {
              type: 'string',
              enum: ['list', 'tree', 'bank', 'custom', 'word-bank', 'outline', 'outline-bank'],
              description:
                'Knowledge-base type: list (cards), tree (points), bank (question bank over a tree), or custom. Legacy ids word-bank/outline/outline-bank are accepted as aliases.',
            },
            dailyNew: { type: 'number', description: 'New items per day (0-200).' },
            dailyReview: { type: 'number', description: 'Review items per day (0-200).' },
            grading: { type: 'string', enum: ['inherit', 'strict', 'neutral', 'lenient'], description: 'Omit to keep existing settings or inherit the global default on creation.' },
            dailyTarget: {
              type: 'number',
              description: 'Total items that count as a finished day; split 1/3 new and 2/3 review when the two numbers are absent.',
            },
            itemId: { ...strings, description: 'Optional task-tree node id to mirror the title into.' },
          },
          ['title'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args, exec) {
          return store.registerConversationStudyTask(args, exec?.agent?.session)
        },
      },
    },
    {
      definition: {
        name: 'study_set_summary',
        description:
          'Write back a light summary for a study task (entry count, average mastery, last update) so the plugin page can show progress without reading the workspace.',
        parameters: objectSchema(
          {
            id: { ...strings, description: 'Study task id.' },
            summary: { type: 'object', description: 'Free-form digest, e.g. { total, average, updatedAt }.' },
          },
          ['id', 'summary'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.setStudyTaskSummary(args.id, args.summary)
        },
      },
    },
    {
      definition: {
        name: 'study_shelf_add',
        description: 'Shelve a local file, a local directory (scanned recursively) or a web page.',
        parameters: objectSchema(
          {
            kind: { type: 'string', enum: ['file', 'dir', 'url'] },
            path: { ...strings, description: 'File path, directory path or URL.' },
            title: strings,
            tags: { type: 'array', items: { type: 'string' }, description: 'Free-form labels.' },
            note: strings,
          },
          ['kind', 'path'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.shelfAdd(args)
        },
      },
    },
    {
      definition: {
        name: 'study_group_status',
        description: 'Look up and bind the parent study group for this learning conversation. The workspacePath is the current conversation workspace. Returns null when it is a regular course workspace.',
        parameters: objectSchema({ workspacePath: strings }),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args, exec) {
          return { group: store.studyGroups.sessionGroup(exec?.agent?.session?.id, studyWorkspace(exec, args.workspacePath)) }
        },
      },
    },
    {
      definition: {
        name: 'study_group_create',
        description: 'Create and bind a parent study group when the learner chooses grouped study. Use the actual conversation workspace as workspacePath.',
        parameters: objectSchema({ title: strings, workspacePath: strings }, ['title']),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args, exec) {
          const sessionId = exec?.agent?.session?.id
          if (!sessionId) throw new Error('需要学习模式对话')
          if (store.conversationTask(sessionId)) throw new Error('此对话已绑定独立学习任务，请从父工作区新建分组对话。')
          let root = studyWorkspace(exec, args.workspacePath)
          const current = store.studyGroups.sessionGroup(sessionId, root)
          if (current) return current
          if (!root && typeof args.title === 'string' && args.title.trim()) {
            mkdirSync(STUDY_WORKSPACES_DIR, { recursive: true, mode: 0o700 })
            root = join(STUDY_WORKSPACES_DIR, 'group-' + randomUUID())
          }
          store.studyGroups.create({ title: args.title, root })
          return store.studyGroups.sessionGroup(sessionId, root)
        },
      },
    },
    ...groupCourseToolNames.map((name) => ({
      definition: {
        ...groupCourseSchema(name, runtimeHost),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args = {}, exec) {
          const groupId = runtimeHost === 'chatgpt' ? args.groupId :
            store.studyGroups.sessionGroup(exec?.agent?.session?.id, studyWorkspace(exec, args.workspacePath))?.id
          return manageGroupCourse(store, groupId, name, args, runtimeHost)
        },
      },
    })),
    {
      definition: {
        name: 'study_group_today',
        description: 'Set the confirmed courses for today in the parent conversation, or omit taskIds to refresh and read the current group. The parent is done when these courses are each done.',
        parameters: objectSchema({ workspacePath: strings, taskIds: { type: 'array', items: strings } }),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args, exec) {
          const group = store.studyGroups.sessionGroup(exec?.agent?.session?.id, studyWorkspace(exec, args.workspacePath))
          if (!group) throw new Error('当前对话没有关联的任务分组')
          for (const task of group.tasks) store.externalStudy.syncTask(task.id)
          store.studyGroups.sync()
          if (args.taskIds !== undefined) {
            const next = store.studyGroups.select(group.id, args.taskIds)
            store.studyGroups.sync()
            return next
          }
          return store.studyGroups.status(group.id)
        },
      },
    },
    {
      definition: {
        name: 'study_group_course',
        description: 'Use the course helper from the bound parent study conversation or the original shared course conversation. Acquire a holder for a round, then release. Pass an array for add (items), pick (item IDs), or answer (itemId, answerId and study_answer action per entry). Use hint before giving help, submit after a response, then grade. Keep roundId when resuming.',
        parameters: objectSchema({
          workspacePath: strings, taskId: strings, operation: { type: 'string', enum: ['status', 'acquire', 'release', 'add', 'next', 'pick', 'answer', 'end-round', 'finish'] },
          holder: strings, roundId: strings, count: { type: 'integer', minimum: 1, maximum: 20 },
          newCount: { type: 'integer', minimum: 0, maximum: 20 }, reviewCount: { type: 'integer', minimum: 0, maximum: 20 },
          payload: { type: 'array', items: { type: ['string', 'object'] } },
        }, ['taskId', 'operation']),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args, exec) {
          const group = store.studyGroups.sessionGroup(exec?.agent?.session?.id, studyWorkspace(exec, args.workspacePath))
          if (!group) return store.sharedCourse(args.taskId, exec?.agent?.session, args.workspacePath, args.operation, args)
          if (!group.tasks.some((task) => task.id === args.taskId)) throw new Error('当前对话无权操作该分组课程')
          const result = store.externalStudy.groupCommand(args.taskId, args.operation, args)
          if (['answer', 'finish'].includes(args.operation)) store.studyGroups.sync()
          return result
        },
      },
    },
    {
      definition: {
        name: 'study_task_list',
        description:
          'List registered study tasks: id, title, absolute workspace path, template, attached shelf materials, today two-part goals (targetNew/targetReview, answeredNew/answeredReview), doneToday, overdueDays, missing workspace flag and the agent-written summary.',
        parameters: objectSchema({}, []),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute() {
          return { tasks: store.listStudyTasks() }
        },
      },
    },
    {
      definition: {
        name: 'study_progress',
        description:
          "Per-day history of a study task's two daily goals: for each day it returns targetNew/targetReview, answeredNew/answeredReview, newMet/reviewMet, done, plus doneDays/streak/completionRate. Use it for the weekly review (three good days in a row, target adjustments) instead of guessing from habits.",
        parameters: objectSchema(
          {
            taskId: { ...strings, description: 'Study task id.' },
            days: { type: 'number', description: 'How many days back to include (1-90, default 14).' },
          },
          ['taskId'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.studyProgress(args.taskId, args.days || 14)
        },
      },
    },
    {
      definition: {
        name: 'study_run_program',
        description:
          'Run a Node (ESM) program with cwd inside the study task workspace. Use it for every bulk data operation: importing words, parsing materials, writing knowledge.db, checkpointing signatures. Only the program output (capped) returns to the conversation. The script may import node:sqlite, node:fs and read process.env.LP_WORKSPACE.',
        parameters: objectSchema(
          {
            taskId: { ...strings, description: 'Study task id that owns the workspace.' },
            code: { ...strings, description: 'Full ESM program source to execute.' },
            timeoutMs: { type: 'number', description: 'Timeout in milliseconds (default 120000).' },
          },
          ['taskId', 'code'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.runStudyProgram(args.taskId, args.code, args.timeoutMs)
        },
      },
    },
    {
      definition: {
        name: 'study_next_questions',
        description:
          'Return quiz items for today, split into new knowledge and review. New items come from entries never studied; reviews are the weakest studied entries. A score of 0 only pauses scoring for three days - the item is still asked. Present the round in one ask_user_question call and grade submitted answers. For a focused lesson, itemIds selects only those eligible items in order and takes precedence over count and the mix.',
        parameters: objectSchema(
          {
            taskId: { ...strings, description: 'Study task id that owns the workspace.' },
            count: { type: 'number', description: 'How many items to return (default 5, max 20).' },
            itemIds: { type: 'array', items: strings, minItems: 1, maxItems: 20, description: 'Optional ordered IDs from the active cards, points or questions table. Duplicates, missing and mastered items are skipped.' },
            newCount: { type: 'number', description: 'Override: how many new items to include.' },
            reviewCount: { type: 'number', description: 'Override: how many review items to include.' },
          },
          ['taskId'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.nextStudyQuestions(args.taskId, args.count || 5, {
            newCount: args.newCount,
            reviewCount: args.reviewCount,
            itemIds: args.itemIds,
          })
        },
      },
    },
    {
      definition: {
        name: 'study_answer',
        description:
          'Use answerId from study_next_questions. action=confirm acknowledges policy (temporaryGrading for this attempt), hint saves hintLevel 1–4 and hint before showing it, previousHint only on request, restart after 04:00, submit with actual response returns reference privately. Then grade with verdict correct/partial/incorrect. Only independent correct answers count. Reuse answerId on retries.',
        parameters: objectSchema(
          {
            taskId: { ...strings, description: 'Study task id.' },
            itemId: { ...strings, description: 'Item id returned by study_next_questions.' },
            action: { type: 'string', enum: ['confirm','hint','previousHint','restart','submit','resumeSubmission','grade'] },
            temporaryGrading: strings, response: strings, hint: strings, hintLevel: { type: 'integer', minimum: 0, maximum: 4 },
            answerId: { ...strings, description: 'Answer identifier returned with the question. Keep it unchanged when retrying the same answer.' },
            correct: { type: 'boolean', description: 'Whether the answer was correct.' },
            verdict: { type: 'string', enum: ['correct', 'incorrect', 'partial'] },
          },
          ['taskId', 'itemId'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          const verdict = args.verdict ?? (typeof args.correct === 'boolean' ? args.correct ? 'correct' : 'incorrect' : undefined)
          return store.recordStudyAnswer(args.taskId, args.itemId, verdict, args.answerId, args)
        },
      },
    },
    {
      definition: {
        name: 'study_shelf_list',
        description:
          'List shelf items with id, title, tags, path and kind. Use it to recommend which existing materials fit the subject instead of asking the user for a path.',
        parameters: objectSchema({}, []),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute() {
          return { items: store.shelfList() }
        },
      },
    },
    {
      definition: {
        name: 'study_attach_shelves',
        description:
          'Attach shelf items to a study task, replacing the previous selection. Pass ids returned by study_shelf_list.',
        parameters: objectSchema(
          {
            taskId: { ...strings, description: 'Study task id.' },
            shelfIds: { type: 'array', items: { type: 'string' }, description: 'Shelf item ids to attach.' },
          },
          ['taskId'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.setStudyTaskMaterials(args.taskId, args.shelfIds || [])
        },
      },
    },
    {
      definition: {
        name: 'planner_reset',
        description:
          'Delete stored content. scope=tasks removes ordinary planning, the plan, legacy study plans and notifications while preserving study tasks and their work-tree cards and materials. scope=all also removes subjects, topics, mistakes, shelf items and study tasks. Settings and study-habit history are kept. Requires confirm=true.',
        parameters: objectSchema(
          {
            scope: { type: 'string', enum: ['tasks', 'all'], description: 'How much to delete (default all).' },
            confirm: { type: 'boolean', description: 'Must be true; guards against accidental wipes.' },
          },
          ['confirm'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          if (args.confirm !== true) throw new Error('confirm=true 是清空数据的必要条件')
          return store.resetData(args.scope || 'all')
        },
      },
    },
    {
      definition: {
        name: 'study_set_target',
        description:
          'Set the default daily goal for a study task. New knowledge and review are planned separately; a single dailyTarget is split 1/3 new and 2/3 review.',
        parameters: objectSchema(
          {
            taskId: { ...strings, description: 'Study task id.' },
            dailyNew: { type: 'number', description: 'New items per day (0-200).' },
            dailyReview: { type: 'number', description: 'Review items per day (0-200).' },
            dailyTarget: { type: 'number', description: 'Legacy total; ignored when the two numbers are given.' },
          },
          ['taskId'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          const hasSplit = args.dailyNew !== undefined || args.dailyReview !== undefined
          if (!hasSplit && Number.isFinite(Number(args.dailyTarget))) {
            const total = Math.max(1, Math.min(200, Math.round(Number(args.dailyTarget))))
            const nextNew = Math.max(1, Math.round(total / 3))
            return store.setStudyTarget(args.taskId, nextNew, total - nextNew)
          }
          return store.setStudyTarget(args.taskId, args.dailyNew, args.dailyReview)
        },
      },
    },
    {
      definition: {
        name: 'study_set_day_target',
        description:
          "Adjust only today's goal, typically after reading study_habits and the current plan. The day goal wins over the default for that day.",
        parameters: objectSchema(
          {
            taskId: { ...strings, description: 'Study task id.' },
            newTarget: { type: 'number', description: 'New items for today (0-200).' },
            reviewTarget: { type: 'number', description: 'Review items for today (0-200).' },
            target: { type: 'number', description: 'Legacy total for today; split when the two numbers are absent.' },
            note: { ...strings, description: 'Short reason, shown to nobody but kept for history.' },
          },
          ['taskId'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.setStudyDayTarget(
            args.taskId,
            { newTarget: args.newTarget, reviewTarget: args.reviewTarget, total: args.target },
            args.note,
          )
        },
      },
    },
    {
      definition: {
        name: 'study_finish_today',
        description:
          "Mark today's study task complete early with the learner's agreement. Regular round completion is recorded by study_answer. The tree node reopens for the next study day.",
        parameters: objectSchema(
          { taskId: { ...strings, description: 'Study task id.' } },
          ['taskId'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.finishStudyDay(args.taskId)
        },
      },
    },
    {
      definition: {
        name: 'study_time_plan',
        description:
          "Read the current week's planned study minutes per day next to the actual minutes, so the plan can be adjusted from real usage.",
        parameters: objectSchema({}, []),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute() {
          return store.studyTimeWeek()
        },
      },
    },
    {
      definition: {
        name: 'study_set_time_plan',
        description:
          "Plan this week's study minutes per day. Pass entries for the days to change; minutes=null clears that day's plan.",
        parameters: objectSchema(
          {
            entries: {
              type: 'array',
              description: 'One entry per day, e.g. [{ day: "2026-11-16", minutes: 45 }].',
              items: {
                type: 'object',
                properties: {
                  day: { type: 'string', description: 'YYYY-MM-DD' },
                  minutes: { type: ['integer', 'null'], minimum: 0, maximum: 720, description: 'Planned minutes. Zero records a rest day; null clears the plan.' },
                  note: { type: 'string' },
                },
                required: ['day'],
              },
            },
          },
          ['entries'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.setStudyTimeWeek(args.entries)
        },
      },
    },
    {
      definition: {
        name: 'study_habits',
        description:
          'Read unassisted/assisted performance and the last 14 days of study time (minutes per day, segments, streak, completion rate) so advice about when and how long to study is grounded in real usage.',
        parameters: objectSchema({}, []),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute() {
          return store.studyHabitSummary()
        },
      },
    },
    {
      definition: {
        name: 'study_profile_read',
        description: 'Read learner profile summaries and revisions for the categories the user has authorized.',
        parameters: objectSchema({}, []),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute() { return store.studyProfile.readFor(runtimeHost) },
      },
    },
    {
      definition: {
        name: 'study_profile_update',
        description: 'Update a learner profile topic only with new supported information. Keep user corrections and distinguish learner self-reports from study observations.',
        parameters: objectSchema({
          kind: { type: 'string', enum: PROFILE_KINDS }, topic: strings, summary: strings,
          observedOn: { ...strings, description: 'Observation date in local YYYY-MM-DD.' },
          basis: { type: 'string', enum: ['self', 'observed'] }, evidence: strings,
          needsConfirmation: { type: 'boolean', description: 'Whether a dated observation is still awaiting confirmation.' },
          expectedRevision: { type: 'integer', minimum: 0 },
        }, ['kind', 'topic', 'summary', 'observedOn', 'basis', 'evidence', 'expectedRevision']),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) { return store.studyProfile.edit(args, { kind: runtimeHost }) },
      },
    },
    {
      definition: {
        name: 'study_shelf_delete',
        description: 'Delete one shelf item by id; use it to remove a duplicate entry.',
        parameters: objectSchema({ id: { ...strings, description: 'Shelf item id.' } }, ['id']),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.shelfDelete(args.id)
        },
      },
    },
    {
      definition: {
        name: 'study_pdf_text',
        description:
          'Extract text from a PDF inside the study task workspace using pdftotext (no shell needed). Use it before importing words or outlines.',
        parameters: objectSchema(
          {
            taskId: { ...strings, description: 'Study task id that owns the workspace.' },
            relative: {
              ...strings,
              description: "PDF path inside the workspace, e.g. 'learning/materials/book.pdf'.",
            },
            maxChars: { type: 'number', description: 'Maximum characters to return (default 400000).' },
            numbered: { type: 'boolean', description: 'Include a one-based PDF page header before each page.' },
            fromPage: { type: 'integer', minimum: 1 },
            toPage: { type: 'integer', minimum: 1 },
            outFile: {
              ...strings,
              description:
                "Write the text to this path inside the workspace and return only stats, e.g. 'learning/materials/book.txt'. Use it for long books so the text never enters the conversation.",
            },
          },
          ['taskId', 'relative'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          const task = runtimeHost === 'chatgpt' ? store.listStudyTasks().find(({ id }) => id === args.taskId) : null
          if (runtimeHost === 'chatgpt' && !task) throw new Error('study task not found')
          const relative = task ? safeStudyPath(task.workspacePath, args.relative) : args.relative
          const outFile = task && args.outFile ? safeStudyPath(task.workspacePath, args.outFile, { create: true, textOutput: true }) : args.outFile
          return store.extractPdfText(args.taskId, relative, args.maxChars, outFile, args)
        },
      },
    },
    {
      definition: {
        name: 'study_agents_md',
        description: 'Read the installed Life Planner AGENTS.md example for a course or task group, with both preset markers. Auto uses the current parent group when known and otherwise returns the course example. This only returns bundled text. It cannot read or change workspace files. Use when the learner asks about the preset.',
        parameters: {
          type: 'object', additionalProperties: false,
          properties: {
            kind: { type: 'string', enum: ['auto', 'course', 'group'], description: 'Optional sample type. Defaults to auto.' },
            ifRevision: { type: 'string', pattern: '^[a-fA-F0-9]{64}$', description: 'Optional revision from the last result. If unchanged, the content is omitted.' },
          },
        },
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args, exec) {
          const session = exec?.agent?.session
          const cwd = studyWorkspace(exec)
          // Never call sessionGroup for a read: it can bind a new conversation.
          const parent = (session?.id && store.studyGroups.boundGroup(session.id)) ||
            (typeof cwd === 'string' && isAbsolute(cwd) && store.studyGroups.ownsRoot(resolve(cwd)))
          return readAgentSample(args, parent ? 'group' : 'course')
        },
      },
    },
    {
      definition: {
        name: 'study_template',
        description:
          'Return the text of a built-in knowledge template: list (cards), tree (points), bank (question bank + tree), custom, ingest, teaching. Legacy ids word-bank/outline/outline-bank still work. Use this instead of reading files from the plugin directory.',
        parameters: objectSchema(
          {
            name: {
              type: 'string',
              enum: ['list', 'tree', 'bank', 'custom', 'ingest', 'teaching', 'word-bank', 'outline', 'outline-bank'],
              description: 'Template to return.',
            },
          },
          ['name'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.readTemplate(args.name)
        },
      },
    },
    {
      definition: {
        name: 'study_read_file',
        description:
          'Read a text file inside a study task workspace (capped) without needing a shell; use it after study_import_material.',
        parameters: objectSchema(
          {
            taskId: { ...strings, description: 'Study task id that owns the workspace.' },
            relative: { ...strings, description: "Path inside the workspace, e.g. 'learning/materials/a.txt'." },
            limit: { type: 'number', description: 'Maximum characters to return (default 200000).' },
          },
          ['taskId', 'relative'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          const task = runtimeHost === 'chatgpt' ? store.listStudyTasks().find(({ id }) => id === args.taskId) : null
          if (runtimeHost === 'chatgpt' && !task) throw new Error('study task not found')
          return store.readStudyFile(args.taskId, task ? safeStudyPath(task.workspacePath, args.relative) : args.relative, args.limit)
        },
      },
    },
    {
      definition: {
        name: 'study_import_material',
        description:
          'Copy a shelf file or directory into the study task workspace (learning/materials/) so the conversation can read it; shelf paths may live outside the workspace.',
        parameters: objectSchema(
          {
            shelfId: { ...strings, description: 'Shelf item id to copy.' },
            taskId: { ...strings, description: 'Study task id that owns the destination workspace.' },
          },
          ['shelfId', 'taskId'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.importShelfToTask(args.shelfId, args.taskId, { external: runtimeHost === 'chatgpt' })
        },
      },
    },
    {
      definition: {
        name: 'study_mistake_add',
        description:
          'Record a wrong answer with its correct answer, the reason and where it came from. Pass taskId and itemId so the mistake is filed under the study task and can be auto-removed once that item is mastered (proficiency 10).',
        parameters: objectSchema(
          {
            question: { ...strings, description: 'The question or prompt.' },
            answer: { ...strings, description: 'The correct answer.' },
            reason: { ...strings, description: 'Why it went wrong.' },
            answerId: { ...strings, description: 'Reuse the graded answerId to attach hints and prevent duplicate mistakes.' },
            memoryTip: { ...strings, description: 'Concise correction, contrast, and a retrieval prompt for later review.' },
            source: { ...strings, description: 'Where it came from, e.g. a workbook and page.' },
            sources: { type: 'array', maxItems: 12, items: objectSchema({
              shelfId: strings, title: strings, path: strings, url: strings, file: strings,
              pdfPage: { type: 'number' }, bookPage: strings, section: strings,
            }) },
            subjectId: strings,
            tags: { type: 'array', items: { type: 'string' } },
            taskId: { ...strings, description: 'Study task id that owns the workspace database.' },
            itemId: { ...strings, description: 'Item id inside that database (questions.id, cards.id or points.id).' },
          },
          ['question'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.addMistake(args)
        },
      },
    },
    {
      definition: {
        name: 'task_complete',
        description: 'Mark a task done, or undo that. Passing done=false clears the completion time.',
        parameters: objectSchema(
          {
            id: { ...strings, description: 'Task id.' },
            done: { type: 'boolean', description: 'True to complete, false to reopen. Defaults to true.' },
            note: { ...strings, description: 'Optional completion note.' },
            force: {
              type: 'boolean',
              description: 'Complete even while children or prerequisites are unfinished; ask the user first.',
            },
          },
          ['id'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          const outcome = store.complete(args.id, args.done !== false, args.note, args.force === true)
          if (outcome && outcome.blocked) {
            return {
              completed: false,
              children: outcome.blockers.children,
              depends: outcome.blockers.depends,
              hint: '仍有未完成的子任务或前置任务。先向用户说明并确认；用户同意后再带 force=true 调用强制完成',
            }
          }
          return store.view(outcome)
        },
      },
    },
    {
      definition: {
        name: 'task_depends',
        description:
          'Replace a task’s prerequisite list. A task with an unfinished prerequisite shows as blocked. Cycles are rejected.',
        parameters: objectSchema(
          {
            id: { ...strings, description: 'Task id.' },
            dependsOn: {
              type: 'array',
              items: { type: 'string' },
              description: 'Prerequisite task ids; empty clears them.',
            },
          },
          ['id'],
        ),
        output: { schema: { type: 'object' }, render: renderJson },
        async execute(args) {
          return store.view(store.depends(args.id, args.dependsOn))
        },
      },
    },
  ].map((entry) => {
    const definition = entry.definition
    if (!isPlanningTool(definition.name)) return entry
    const execute = definition.execute
    return { ...entry, definition: { ...definition, async execute(args = {}, exec) {
      const fields = {}
      for (const [key, schema] of Object.entries(definition.parameters.properties)) {
        if (!Object.hasOwn(args, key)) continue
        const value = args[key]
        const nullable = value === null && ['parentId', 'startAt', 'dueAt'].includes(key)
        const valid = schema.type === 'array' ? Array.isArray(value) && value.every((one) => typeof one === schema.items.type)
          : schema.type === 'integer' ? Number.isInteger(value) && value >= schema.minimum && value <= schema.maximum
            : typeof value === schema.type && (!schema.enum || schema.enum.includes(value))
        if (!valid && !nullable) throw new Error(`invalid ${key}`)
        if (value && ['startAt', 'dueAt'].includes(key) && !Number.isFinite(Date.parse(value))) throw new Error(`invalid ${key}`)
        fields[key] = value
      }
      for (const key of definition.parameters.required || []) if (!Object.hasOwn(fields, key)) throw new Error(`${key} is required`)
      if (fields.id) store.assertOrdinaryPlanningItem(fields.id)
      if (fields.parentId) store.assertOrdinaryPlanningItem(fields.parentId)
      return execute(fields, exec)
    } } }
  })
}

function writeJson(res, status, body) {
  const text = JSON.stringify(body)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(text)
}

// Background uploads are data URLs, so the cap has to allow a large photo but
// still stop an unbounded buffer.
const MAX_BODY_BYTES = 32 * 1024 * 1024

function readBody(req, limit = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        chunks.length = 0
        reject(new Error('request body too large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (size > limit) return
      try {
        const raw = Buffer.concat(chunks).toString('utf8')
        resolve(raw ? JSON.parse(raw) : {})
      } catch {
        reject(new Error('request body is not valid JSON'))
      }
    })
    req.on('error', (error) => reject(error))
  })
}

export function apply(ctx, config = {}) {
  return activatePlanner(ctx, config)
}

export function activatePlanner(ctx, config = {}, { host = 'dsh', localRoot, dshHome, background, registerDesktopTool } = {}) {
  runtimeHost = host
  const installation = !DEV || host === 'chatgpt' || localRoot
    ? registerLocalInstallation({ host, root: localRoot, dshHome: dshHome || HOME }) : null
  if (installation) usePlannerPaths(installation.dataDir, installation.workspacesDir)
  const writer = installation ? localPlannerWriter(installation.dataDir) : null
  const withWrite = (action) => writer ? writer.run(action) : action()
  let canRunBackground = false
  const refreshLease = () => {
    try {
      canRunBackground = (background?.() ?? true) && (!installation || installation.claimBackground(Date.now(), store.readSettings().notificationHost))
    }
    catch { canRunBackground = false }
  }
  runtimeConfig = {
    studyMode: config.studyMode !== false,
    studyPanel: config.studyPanel !== false,
    studyDailyMinutes: Number(config.studyDailyMinutes) || 60,
  }
  // The plugin-level default seeds the settings table's default value.
  DEFAULT_SETTINGS.studyDailyMinutes = runtimeConfig.studyDailyMinutes
  const store = writer ? writer.initialize(() => createStore()) : createStore()
  refreshLease()
  if (installation) ctx.effect(() => {
    const refresh = setInterval(refreshLease, 5000)
    return () => { clearInterval(refresh); installation.close() }
  })
  const toolDefinitions = buildTools(store)
  const studyRequests = createExternalStudyRequests({
    folders: store.externalWorkspaces, hasGrants: store.studyPermissions.hasToolGrants,
    grantFor: (id, path, scope) => scope === 'planning' ? store.studyPermissions.planningGrant(id, path)
      : !runtimeConfig.studyMode ? undefined : scope === 'profile' ? store.studyPermissions.profileGrant(id, path)
        : store.studyPermissions.toolGrant(id, path),
    execute: createExternalStudyTools(store, toolDefinitions, store.studyPermissions),
  })
  ctx.effect(() => () => store.close())
  if (runtimeConfig.studyPanel) ctx.effect(() => {
    let syncInProgress = false
    const timer = setInterval(() => {
      if (!canRunBackground || syncInProgress) return
      syncInProgress = true
      withWrite(() => studyRequests.sync())
        .catch((error) => console.warn('[life-planner] external study sync unavailable', error.code || error.name))
        .finally(() => { syncInProgress = false })
    }, 2000)
    return () => clearInterval(timer)
  })
  const adviceController = new AbortController()
  let calendarJob
  let studyJob
  let manualAdvice
  ctx.effect(() => () => {
    adviceController.abort()
    calendarJob?.controller.abort()
    studyJob?.abort()
  })
  const readCalendar = (settings) => {
    const data = store.readUiState('calendar-context')
    return data?.preference === settings.adviceRegion ? data : null
  }
  const calendarKey = (day, settings) => JSON.stringify([day, settings.adviceRegion, settings.adviceRegionLocked, settings.calendarAutoRefresh])
  const activeCalendarRequest = (day, settings) => {
    const request = store.readUiState('calendar-request')
    return request?.key === calendarKey(day, settings) && request.until > Date.now() ? request : null
  }
  const calendarView = (now = new Date()) => {
    const settings = store.readSettings()
    const cached = readCalendar(settings)
    const day = dayKeyOf(now)
    const currentJob = activeCalendarRequest(day, settings)
    return {
      day,
      region: cached?.region?.label || settings.adviceRegion,
      ...cached?.days?.[day],
      advice: cached?.advice,
      adviceDay: cached?.adviceDay,
      updatedAt: cached?.updatedAt,
      updating: Boolean(currentJob?.full),
      weatherUpdating: Boolean(currentJob?.weatherPending),
      weatherError: cached?.days?.[day]?.weather ? undefined : cached?.weatherError,
      weatherAutomatic: settings.calendarAutoRefresh,
    }
  }
  const generateAdvice = async (now, { force = false, manual = false } = {}) => {
    if (!runtimeConfig.studyPanel || adviceController.signal.aborted) return
    const settings = store.readSettings()
    const useLocal = () => {
      if (!force) return
      const previous = store.todayTip(now)
      if (['deepseek', 'chatgpt'].includes(previous.source) && (manual || previous.createdAt >= now.toISOString())) return 'unchanged'
      store.todayTip(now, true)
      return 'local'
    }
    if (!manual && (DEV || settings.dailyAdvice === false)) return force ? useLocal() : undefined
    const llm = ctx.get?.('llm')
    if (typeof llm?.stream !== 'function') return useLocal()
    const day = studyDayKey(now)
    if (!force && studyJob) return
    let controller
    try {
      const providers = (llm.listProviders?.() || []).map((entry) => entry.id || entry)
      const provider = providers.find((id) => id === 'deepseek-official') ||
        providers.find((id) => typeof id === 'string' && /deepseek/i.test(id))
      if (!provider) return useLocal()
      if (!store.claimDailyAdvice(day, now, force)) return
      studyJob?.abort()
      controller = new AbortController()
      studyJob = controller
      const signal = AbortSignal.any([adviceController.signal, controller.signal, AbortSignal.timeout(50000)])
      const context = store.studyAdviceContext(now, settings)
      const learnerProfile = store.studyProfile.readFor('advice')
      const text = await deepSeekAdvice(llm, provider, { ...store.dailyAdviceInput(day, now), context,
        ...(Object.keys(learnerProfile).length ? { learnerProfile } : {}),
      }, signal)
      if (controller.signal.aborted || adviceController.signal.aborted) return 'cancelled'
      if (signal.aborted || !text) throw new Error('DeepSeek advice returned no usable result')
      const latest = store.readSettings()
      if ((!manual && !latest.dailyAdvice) || latest.adviceRegion !== settings.adviceRegion) return 'cancelled'
      return store.saveDailyAdvice(day, text, context.region, 'deepseek', now.toISOString()) ? 'deepseek' : 'cancelled'
    } catch (error) {
      if (controller?.signal.aborted || adviceController.signal.aborted) return 'cancelled'
      reportAdviceError(error)
      if (force && store.todayTip(now).source === 'local') store.todayTip(now, true)
      return 'failed'
    } finally {
      if (controller && studyJob === controller) studyJob = undefined
    }
  }
  const reportAdviceError = (error) => {
    if (!adviceController.signal.aborted) console.warn('[life-planner] advice unavailable', error?.code || error?.name || '')
  }
  const refreshCalendar = (now, { force = false, refreshStudy = false } = {}) => {
    if (adviceController.signal.aborted || (DEV && !force)) return Promise.resolve()
    const settings = store.readSettings()
    const cached = readCalendar(settings)
    const day = dayKeyOf(now)
    const full = force || shouldRefreshCalendar(now, day, cached, settings.calendarAutoRefresh)
    if (!full && !shouldRetryWeather(now, day, cached, settings.calendarAutoRefresh)) return Promise.resolve()
    if (calendarJob) {
      if (calendarJob.id === activeCalendarRequest(day, settings)?.id && (!full || calendarJob.full)) {
        calendarJob.refreshStudy ||= refreshStudy
        return calendarJob.promise
      }
      calendarJob.controller.abort()
    }
    // Both open calendars can request the same refresh independently of the
    // background timer. Claim it briefly, without holding SQLite over the network.
    const id = randomUUID()
    const key = calendarKey(day, settings)
    const claimed = store.calendarTransaction(() => {
      if (key !== calendarKey(day, store.readSettings())) return false
      const existing = activeCalendarRequest(day, settings)
      if (existing && (!full || existing.full) && !refreshStudy) return false
      const latest = readCalendar(settings)
      if (!force && !shouldRefreshCalendar(now, day, latest, settings.calendarAutoRefresh) &&
        !shouldRetryWeather(now, day, latest, settings.calendarAutoRefresh)) return false
      store.saveUiState('calendar-request', { key, id, full, weatherPending: true, until: Date.now() + 60000 })
      return true
    })
    if (!claimed) return Promise.resolve()
    const controller = new AbortController()
    const job = { id, controller, refreshStudy, full }
    calendarJob = job
    const signal = AbortSignal.any([adviceController.signal, controller.signal])
    const ifCurrent = (action) => {
      if (signal.aborted) return false
      return store.calendarTransaction(() => {
        const current = activeCalendarRequest(dayKeyOf(new Date()), store.readSettings())
        if (current?.id !== id) return false
        action(current)
        return true
      })
    }
    const tomorrow = new Date(now)
    tomorrow.setDate(now.getDate() + 1)
    job.promise = fetchCalendarContext(settings.adviceRegion, [day, dayKeyOf(tomorrow)], signal,
      cached?.region, settings.adviceRegionLocked, {
        includeHolidays: full,
        onWeather(context) {
          ifCurrent((current) => {
            store.saveUiState('calendar-request', { ...current, weatherPending: false })
            store.saveUiState('calendar-context',
              calendarWithWeather(readCalendar(settings), settings.adviceRegion, context, now, day))
          })
        },
      })
      .then((context) => full && ifCurrent(() => {
        const previous = readCalendar(settings)
        const days = mergeCalendarDays(previous, context.region, context.days)
        store.saveUiState('calendar-context', {
          ...previous, ...context, days, preference: settings.adviceRegion, adviceDay: day,
          autoDay: now.getHours() >= 12 ? day : previous?.autoDay,
          updatedAt: now.toISOString(),
          advice: calendarAdvice(store.snapshot(now).items, days[day]?.weather,
            (value) => dayKeyOf(value) === day, now),
        })
      }))
      .catch(reportAdviceError)
      .finally(() => {
        if (calendarJob !== job) return
        calendarJob = undefined
        const completed = ifCurrent(() => store.saveUiState('calendar-request', null))
        if (completed && job.refreshStudy) generateAdvice(now, { force: true }).catch(reportAdviceError)
      })
    return job.promise
  }
  const applySettingsEffects = (previous, next) => {
    if (previous.notificationHost !== next.notificationHost) refreshLease()
    if (previous.dailyAdvice !== false && next.dailyAdvice === false && !manualAdvice) studyJob?.abort()
    if (previous.adviceRegion !== next.adviceRegion) {
      studyJob?.abort()
      refreshCalendar(new Date(), { force: true, refreshStudy: true })
    } else if (previous.adviceRegionLocked !== next.adviceRegionLocked ||
      previous.calendarAutoRefresh !== next.calendarAutoRefresh) {
      const pending = calendarJob
      calendarJob = undefined
      pending?.controller.abort()
      refreshCalendar(new Date(), pending?.refreshStudy ? { force: true, refreshStudy: true } : undefined)
    }
  }
  const updateSettings = (patch) => {
    const previous = store.readSettings()
    const next = store.saveSettings(patch)
    if (previous.gradingDefault !== next.gradingDefault || previous.gradingPrompt !== next.gradingPrompt) store.syncExternalStudies(new Date())
    applySettingsEffects(previous, next)
    return next
  }
  // Existing registrations may predate the type/tag defaults.
  try {
    store.normalizeStudyItems()
    store.syncTagLibrary()
  } catch (error) {
    console.error('[life-planner] could not normalize study task items', error)
  }
  // Knowledge databases stay sealed across restarts; index.md must stay editable.
  try {
    store.normalizeLearningPermissions()
  } catch (error) {
    console.error('[life-planner] could not normalize learning permissions', error)
  }

  // One shared minute tick drives reminders and the age-based cleanup, so the
  // plugin needs no scheduler service and no session.
  ctx.effect(() => {
    const tick = async () => {
      const now = new Date()
      if (!canRunBackground) {
        // ChatGPT may own the shared scheduler. DSH is still the host that can
        // request DeepSeek advice, and the shared day claim protects that call.
        if (host === 'dsh') generateAdvice(now).catch(reportAdviceError)
        return
      }
      try {
        await withWrite(() => {
          if (runtimeConfig.studyPanel) store.recoverStudyAnswers(now)
          store.scan(now)
          if (runtimeConfig.studyPanel) store.syncExternalStudies(now)
          if (runtimeConfig.studyPanel && host === 'chatgpt' && store.readSettings().dailyAdvice) store.todayTip(now)
        })
        store.deliverHostNotification(now).catch((error) => console.error('[life-planner] reminder delivery failed', error))
      } catch (error) {
        console.error('[life-planner] reminder scan failed', error)
      }
      refreshCalendar(now).then(() => {
        if (!calendarJob?.refreshStudy) return generateAdvice(now)
      }).catch(reportAdviceError)
    }
    const handle = setInterval(tick, 60000)
    tick()
    return () => clearInterval(handle)
  })

  // One key decides visibility: the session id (the same value the header switch
  // and the /session route use). `agent.id` is only a fallback for older hosts.
  const sessionKeyFor = (agent) => {
    const sessionId = agent && agent.session && agent.session.id ? String(agent.session.id) : ''
    if (sessionId) return sessionId
    return agent && agent.id ? String(agent.id) : ''
  }
  const studySessions = new Set()

  const enabledFor = (agent) => {
    const key = sessionKeyFor(agent)
    return Boolean(key && store.isSessionEnabled(key, studyPresetAgent(agent) || (!agent?.session && studySessions.has(key))))
  }

  // A study-mode conversation is itself a request to manage study data, so its
  // preset grants the tools without the per-session switch being flipped first.
  const studyPresetAgent = (agent) => {
    try {
      const presets = typeof ctx.get === 'function' ? ctx.get('agentPresets') : null
      return Boolean(
        presets && agent && agent.session && presets.presetForSession(agent.session) === 'study-teach',
      )
    } catch {
      return false
    }
  }

  for (const entry of toolDefinitions) {
    const { name, execute } = entry.definition
    const planning = isPlanningTool(name)
    const study = name.startsWith('study_')
    // Keep the reset implementation available to the isolated test harness only.
    if (!planning && !study && !DEV) continue
    const canUse = (agent) => planning ? enabledFor(agent) : study && runtimeConfig.studyMode && studyPresetAgent(agent)
    const runTool = (args, exec) => {
      return /^(?:read_|get_|list_)|^(?:study_(?:task_list|overview|progress|habits|shelf_list|profile_read|read_file|agents_md))$/.test(name)
        ? execute(args, exec) : withWrite(() => execute(args, exec))
    }
    if (host === 'chatgpt' && registerDesktopTool) {
      if (planning || (study && runtimeConfig.studyMode)) registerDesktopTool({ ...entry.definition, execute: runTool })
      continue
    }
    const definition = planning || study ? { ...entry.definition, async execute(args, exec) {
      if (!canUse(exec?.agent)) throw new Error(planning ? '请先在此会话开启规划工具。' : '学习工具仅在启用的学习模式会话中可用。')
      return runTool(args, exec)
    } } : entry.definition
    ctx.effect(() => ctx.tools.register(definition, { when: ({ agent }) => canUse(agent) }))
  }

  // A new study session may bind an existing folder. Registration is explicit.
  const sessionInfo = (agent) => {
    const session = agent && agent.session
    if (!session) return null
    const id = session.id ? String(session.id) : ''
    const cwd = (session.header && session.header.cwd) || session.cwd || ''
    return id ? { id, cwd: String(cwd || '') } : null
  }

  const canListen = typeof ctx.on === 'function'
  const sessionToolState = (id) => {
    if (!id) return { enabled: false, studyTracking: false, studyTrackingPending: false }
    const agent = ctx.get?.('agents')?.get?.(id)
    const session = agent?.session || ctx.get?.('sessions')?.get?.(id)
    const studyPreset = session ? studyPresetAgent({ session }) : studySessions.has(id)
    return { enabled: store.isSessionEnabled(id, studyPreset), studyTracking: runtimeConfig.studyMode && studyPreset,
      studyTrackingPending: !session && !studyPreset }
  }
  if (canListen) {
    ctx.effect(() =>
      ctx.on('agent/created', ({ agent }) => {
        try {
          const presets = typeof ctx.get === 'function' ? ctx.get('agentPresets') : null
          if (!presets || !agent || !agent.session) return
          if (presets.presetForSession(agent.session) !== 'study-teach') return
          const info = sessionInfo(agent)
          if (info) studySessions.add(info.id)
          if (info) {
            // No task is created here any more: an empty task kept coming back
            // after deletion. The study page or the conversation creates one.
            if (isAbsolute(info.cwd) && existsSync(info.cwd)) {
              const root = realpathSync(info.cwd)
              if (store.studyGroups.ownsRoot(root)) store.studyGroups.sessionGroup(info.id, root)
              else store.bindStudySession(info.id, root)
            }
          }
        } catch (error) {
          console.error('[life-planner] could not bootstrap the study task', error)
        }
      }),
    )

  }

  // The Web carrier may still be starting when this entry activates. A cold
  // boot can run apply() before `webServer` and `connection` exist, and reading
  // them with ctx.get would silently skip route registration — the page then
  // sees 404 for every call. Declaring both as dependencies makes Cordis
  // re-enter this callback once they are ready.
  ctx.inject(['webServer', 'connection'], (webCtx) => {
    webCtx.effect(() =>
      webCtx.webServer.register({
        kind: 'prefix',
        path: API_PREFIX,
        auth: 'required',
        handler: async (req, res, peer) => {
          // New hosts authenticate at dispatch. Older ones pass no peer.
          const authorized = peer === undefined
            ? typeof webCtx.connection?.requestRejection === 'function' &&
              webCtx.connection.requestRejection(req) === undefined
            : peer?.principal?.kind === 'owner'
          if (!authorized) {
            writeJson(res, 403, { ok: false, error: 'forbidden' })
            return
          }
          const url = new URL(req.url || '/', 'http://dsh.internal')
          const method = url.pathname.startsWith(`${API_PREFIX}/`) ? url.pathname.slice(API_PREFIX.length + 1) : ''
          const dispatch = async () => {
          // The plugin-level switch retires the study data surface entirely; the
          // page then shows its empty state instead of an error.
          const gated = ['learning', 'study-tasks', 'study-groups', 'shelf', 'mistakes', 'tip', 'habits', 'study-time', 'external-studies', 'study-profile']
          const gatedPrefixes = ['mistake.', 'shelf.', 'topic.', 'subject.', 'studytask.', 'study-group.', 'study-time.', 'tip.', 'external-study.', 'study-profile.']
          const gatedMethods = ['plan.generate', 'plan.done', 'plan.move', 'plan.materials', 'habit.beat', 'habit.chatgpt']
          const isStudyMethod =
            gated.includes(method) ||
            gatedMethods.includes(method) ||
            gatedPrefixes.some((prefix) => method.startsWith(prefix))
          if (!runtimeConfig.studyPanel && isStudyMethod) {
            const empty = {
              learning: { subjects: [], topics: [], plan: [], mistakes: [] },
              'study-tasks': [],
              'study-groups': [],
              shelf: [],
              mistakes: [],
              tip: { day: '', text: '' },
              habits: { days: [], totalMinutes: 0, activeDays: 0, streak: 0, averageMinutes: 0, completionRate: 0 },
              'study-time': { weekStart: '', days: [] },
              'study-profile': null,
              'external-studies': [],
              'external-study.samples': null,
            }
            // Reads stay quiet so the page can render its empty state; writes
            // must fail loudly or the client would treat them as successful.
            if (req.method === 'GET') writeJson(res, 200, { ok: true, data: empty[method] })
            else writeJson(res, 403, { ok: false, error: 'study panel is disabled' })
            return
          }
          try {
            if (req.method === 'GET' && method === 'local.status') {
              writeJson(res, 200, { ok: true, data: installation?.status() || { host, peerDetected: false, shared: false, conflict: false } })
              return
            }
            if (req.method === 'GET' && method === 'tip.chatgpt-input' && host === 'chatgpt') {
              const now = new Date()
              const day = studyDayKey(now)
              const profile = store.studyProfile.readFor('advice')
              const context = store.studyAdviceContext(now, store.readSettings())
              writeJson(res, 200, { ok: true, data: { day, ...store.dailyAdviceInput(day, now), context,
                ...(Object.keys(profile).length ? { learnerProfile: profile } : {}) } })
              return
            }
            if (req.method === 'GET' && method === 'snapshot') {
              const at = DEV && url.searchParams.get('at')
              writeJson(res, 200, { ok: true, data: store.snapshot(at ? new Date(at) : undefined) })
              return
            }
            if (req.method === 'GET' && method === 'trash') {
              writeJson(res, 200, { ok: true, data: store.listTrash() })
              return
            }
            if (req.method === 'GET' && method === 'session') {
              const sessionId = url.searchParams.get('sessionId') || ''
              writeJson(res, 200, { ok: true, data: sessionToolState(sessionId) })
              return
            }
            if (req.method === 'GET' && method === 'ui') {
              writeJson(res, 200, { ok: true, data: store.readAppearance() })
              return
            }
            if (req.method === 'GET' && method === 'settings') {
              // An empty library is seeded from tags the tasks already carry.
              try {
                store.syncTagLibrary()
              } catch {
                // Seeding is best effort; settings still render.
              }
              writeJson(res, 200, { ok: true, data: store.readSettings() })
              return
            }
            if (req.method === 'GET' && method === 'notifications') {
              writeJson(res, 200, { ok: true, data: store.pendingNotifications() })
              return
            }
            if (req.method === 'GET' && method === 'export') {
              writeJson(res, 200, { ok: true, data: store.exportData() })
              return
            }
            if (req.method === 'GET' && method === 'learning') {
              writeJson(res, 200, { ok: true, data: store.listLearning() })
              return
            }
            if (req.method === 'GET' && method === 'shelf') {
              writeJson(res, 200, { ok: true, data: store.shelfList() })
              return
            }
            if (req.method === 'GET' && method === 'mistakes') {
              writeJson(res, 200, { ok: true, data: store.mistakeList() })
              return
            }
            if (req.method === 'GET' && method === 'study-tasks') {
              const at = DEV && url.searchParams.get('at')
              writeJson(res, 200, { ok: true, data: store.listStudyTasks(at ? new Date(at) : undefined) })
              return
            }
            if (req.method === 'GET' && method === 'study-groups') {
              store.studyGroups.sync()
              writeJson(res, 200, { ok: true, data: store.studyGroups.list() })
              return
            }
            if (req.method === 'GET' && method === 'external-study.samples') {
              writeJson(res, 200, { ok: true, data: externalPresetSamples })
              return
            }
            if (req.method === 'GET' && method === 'external-studies') {
              writeJson(res, 200, { ok: true, data: store.externalWorkspaces() })
              return
            }
            if (req.method === 'GET' && method === 'habits') {
              writeJson(res, 200, { ok: true, data: store.studyHabitSummary() })
              return
            }
            if (req.method === 'GET' && method === 'study-profile') {
              writeJson(res, 200, { ok: true, data: store.profileView() })
              return
            }
            if (req.method === 'GET' && method === 'background') {
              const requested = url.searchParams.get('area')
              const area = requested === 'study' ? 'study' : requested === 'default' ? 'default' : 'planning'
              const asset = url.searchParams.get('asset')
              const file = asset ? backgroundAssetPath(asset)
                : area === 'default' ? DEFAULT_BACKGROUND : backgroundFile(area)
              if (!file || !existsSync(file)) {
                res.writeHead(404)
                res.end('no background')
                return
              }
              const ext = file.split('.').pop().toLowerCase()
              if (host === 'chatgpt' && url.searchParams.has('offset')) {
                const offset = Number(url.searchParams.get('offset'))
                const fd = openSync(file, 'r')
                try {
                  const size = fstatSync(fd).size
                  if (!Number.isSafeInteger(offset) || offset < 0 || offset >= size) {
                    writeJson(res, 416, { ok: false, error: 'Invalid background offset' })
                    return
                  }
                  const chunk = Buffer.alloc(Math.min(BACKGROUND_CHUNK_SIZE, size - offset))
                  const length = readSync(fd, chunk, 0, chunk.length, offset)
                  writeJson(res, 200, { ok: true, data: {
                    type: BACKGROUND_MIME[ext], size, offset, base64: chunk.subarray(0, length).toString('base64'),
                  } })
                } finally { closeSync(fd) }
                return
              }
              // A versioned URL never changes, so the shell may keep it for good;
              // an unversioned one must not be cached.
              const versioned = Boolean(asset) || url.searchParams.has('v')
              res.writeHead(200, {
                'content-type': BACKGROUND_MIME[ext] || 'application/octet-stream',
                'cache-control': versioned ? 'private, max-age=31536000, immutable' : 'no-store',
              })
              res.end(readFileSync(file))
              return
            }
            if (req.method === 'GET' && method === 'background.info') {
              writeJson(res, 200, {
                ok: true,
                data: {
                  dir: BACKGROUND_DIR,
                  default: existsSync(DEFAULT_BACKGROUND) ? DEFAULT_BACKGROUND_URL : null,
                  planning: backgroundUrl('planning'),
                  study: backgroundUrl('study'),
                  assets: {
                    planning: legacyBackgroundAsset('planning'),
                    study: legacyBackgroundAsset('study'),
                  },
                },
              })
              return
            }
            if (req.method === 'GET' && method === 'tip') {
              writeJson(res, 200, { ok: true, data: store.todayTip() })
              return
            }
            if (req.method === 'GET' && method === 'calendar.context') {
              const at = DEV && url.searchParams.get('at')
              const now = at ? new Date(at) : new Date()
              if (!at) refreshCalendar(now)
              writeJson(res, 200, { ok: true, data: calendarView(now) })
              return
            }
            if (req.method === 'GET' && method === 'study-time') {
              writeJson(res, 200, { ok: true, data: store.studyTimeWeek(url.searchParams.get('week') || undefined) })
              return
            }
            if (req.method === 'GET' && method === 'config') {
              writeJson(res, 200, { ok: true, data: runtimeConfig })
              return
            }
            if (req.method !== 'POST') {
              writeJson(res, 405, { ok: false, error: 'method not allowed' })
              return
            }
            const body = await readBody(req, method === 'import' ? BACKUP_REQUEST_LIMIT : MAX_BODY_BYTES)
            switch (method) {
              case 'habit.chatgpt': {
                if (host !== 'chatgpt') throw new Error('unsupported route')
                const removal = body.action === 'remove'
                const panel = body.action === 'measure'
                if (!panel && !removal && body.action !== 'add') throw new Error('invalid study activity action')
                if (panel && (!Array.isArray(body.spans) || body.spans.some((span) => span?.to - span?.from > 45000))) {
                  throw new Error('invalid measured study activity')
                }
                writeJson(res, 200, { ok: true, data: store.recordChatGptStudyActivity(body.spans, { panel, removal }) })
                return
              }
              case 'tip.chatgpt-save': {
                if (host !== 'chatgpt') throw new Error('unsupported route')
                const now = new Date()
                const day = studyDayKey(now)
                const text = typeof body.text === 'string' ? body.text.trim() : ''
                if (day !== body.day || !text || text.length > 6000) throw new Error('建议日期或内容无效，请重新生成。')
                const previous = store.todayTip(now)
                store.saveDailyAdvice(day, text, previous.region, 'chatgpt')
                writeJson(res, 200, { ok: true, data: store.todayTip(now) })
                return
              }
              case 'study-group.create': {
                const input = { ...body }
                if (host === 'chatgpt' && !input.root && typeof input.title === 'string' && input.title.trim()) {
                  mkdirSync(STUDY_WORKSPACES_DIR, { recursive: true, mode: 0o700 })
                  input.root = join(STUDY_WORKSPACES_DIR, 'group-' + randomUUID())
                }
                writeJson(res, 200, { ok: true, data: store.studyGroups.create(input) })
                return
              }
              case 'study-group.attach':
                writeJson(res, 200, { ok: true, data: await store.studyGroups.attach(body.id, body.taskId, { externalManagement: body.externalManagement === true }) })
                return
              case 'study-group.course.create':
                if (typeof body.groupId !== 'string' || !body.groupId) throw new ExternalStudyInputError('请选择任务分组')
                writeJson(res, 200, { ok: true, data: store.createStudyTask(body, body.groupId) })
                return
              case 'study-group.restrict':
                writeJson(res, 200, { ok: true, data: store.studyGroups.setManagement(body.id, body.taskId, false) })
                return
              case 'study-group.management':
                writeJson(res, 200, { ok: true, data: store.studyGroups.setManagement(body.id, body.taskId, body.externalManagement) })
                return
              case 'study-group.today':
                store.studyGroups.sync()
                {
                  const data = store.studyGroups.select(body.id, body.taskIds)
                  store.studyGroups.sync()
                  writeJson(res, 200, { ok: true, data })
                }
                return
              case 'study-group.chatgpt-course': {
                if (host !== 'chatgpt') throw new Error('unsupported route')
                const group = body.groupId ? store.studyGroups.status(body.groupId) : null
                const sharedTask = !group && store.externalStudy.forTask(body.taskId)?.shared
                if (!group?.tasks.some((task) => task.id === body.taskId) && !sharedTask) {
                  throw new ExternalStudyInputError('此课程不在选择的任务分组中，也不是独立共享课程。')
                }
                const tools = new Set(['status', 'acquire', 'release', 'add', 'next', 'pick', 'answer', 'end-round', 'finish'])
                if (!tools.has(body.operation)) throw new ExternalStudyInputError('不支持的学习操作。')
                const data = store.externalStudy.groupCommand(body.taskId, body.operation, body)
                if (['answer', 'finish'].includes(body.operation)) store.studyGroups.sync()
                writeJson(res, 200, { ok: true, data })
                return
              }
              case 'external-study.choose': {
                writeJson(res, 200, { ok: true, data: { path: await chooseStudyFolder() } })
                return
              }
              case 'external-study.preview': {
                const { changes, ...preview } = body.groupId ? store.studyGroups.sharePlan(body) : store.externalStudy.prepare(body)
                writeJson(res, 200, { ok: true, data: preview })
                return
              }
              case 'external-study.attach': {
                writeJson(res, 200, { ok: true, data: body.groupId ? store.studyGroups.share(body) : await store.externalStudy.attach(body) })
                return
              }
              case 'external-study.relocate': {
                writeJson(res, 200, { ok: true, data: store.externalStudy.relocate(body.id, body.path) })
                return
              }
              case 'external-study.detach': {
                writeJson(res, 200, { ok: true, data: body.groupId ? store.studyGroups.unshare(body.groupId) : store.externalStudy.detach(body.id) })
                return
              }
              case 'external-study.sync': {
                store.syncExternalStudies()
                await studyRequests.sync()
                writeJson(res, 200, { ok: true, data: store.externalWorkspaces() })
                return
              }
              case 'external-study.permissions': {
                if (body.capability === 'tools' && body.enabled === true && !runtimeConfig.studyMode) throw new Error('学习模式已关闭。')
                writeJson(res, 200, { ok: true, data: store.setExternalCapability(body.id, body.capability, body.enabled) })
                return
              }
              case 'external-study.open': {
                const folder = store.externalWorkspaces().find((entry) => entry.id === body.id)
                if (!folder || folder.missing) throw new Error('外部工作区文件夹不可用，请重新定位')
                writeJson(res, 200, { ok: true, data: openShelfTarget({ kind: 'dir', path: folder.path }) })
                return
              }
              case 'session.toggle': {
                const sessionId = String(body.sessionId || '').trim()
                if (!sessionId) throw new Error('sessionId is required')
                if (typeof body.enabled !== 'boolean') throw new Error('invalid session permission')
                const enabled = store.setSessionEnabled(sessionId, body.enabled)
                writeJson(res, 200, { ok: true, data: { enabled } })
                return
              }
              case 'item.add': {
                writeJson(res, 200, { ok: true, data: store.view(store.addItem(body)) })
                return
              }
              case 'item.update': {
                writeJson(res, 200, { ok: true, data: store.view(store.updateItem(body.id, body.patch || body)) })
                return
              }
              case 'item.complete': {
                const outcome = store.complete(body.id, body.done !== false, body.note, body.force === true)
                writeJson(res, 200, { ok: true, data: outcome && outcome.blocked ? outcome : store.view(outcome) })
                return
              }
              case 'item.archive': {
                writeJson(res, 200, { ok: true, data: store.view(store.archive(body.id)) })
                return
              }
              case 'item.restore': {
                writeJson(res, 200, { ok: true, data: store.view(store.restore(body.id)) })
                return
              }
              case 'subject.add': {
                writeJson(res, 200, { ok: true, data: store.addSubject(body) })
                return
              }
              case 'subject.update': {
                writeJson(res, 200, { ok: true, data: store.updateSubject(body.id, body.patch || body) })
                return
              }
              case 'subject.move': {
                writeJson(res, 200, { ok: true, data: store.moveStudySubject(body.id, body.anchorId, body.after) })
                return
              }
              case 'subject.task': {
                writeJson(res, 200, { ok: true, data: store.linkStudySubject(body.subjectId, body.taskId, body.linked !== false) })
                return
              }
              case 'topic.add': {
                writeJson(res, 200, { ok: true, data: store.addTopic(body) })
                return
              }
              case 'plan.generate': {
                writeJson(res, 410, { ok: false, error: '科目生成计划已停用，既有安排仍可查看' })
                return
              }
              case 'plan.done': {
                writeJson(res, 200, { ok: true, data: store.completePlan(body.id) })
                return
              }
              case 'plan.move': {
                writeJson(res, 200, { ok: true, data: store.updatePlanDate(body.id, body.date) })
                return
              }
              case 'studytask.register': {
                writeJson(res, 200, { ok: true, data: store.registerStudyTask(body) })
                return
              }
              case 'studytask.create': {
                writeJson(res, 200, { ok: true, data: store.createStudyTask(body, body.groupId ?? null) })
                return
              }
              case 'studytask.schedule': {
                const data = store.scheduleStudyTask(body.id, body.future === true, body.startAt)
                store.refreshStudyTaskShare(body.id)
                writeJson(res, 200, { ok: true, data })
                return
              }
              case 'tip.settings': {
                const patch = {}
                if (typeof body.region === 'string') patch.adviceRegion = body.region.trim().slice(0, 80)
                if (typeof body.automatic === 'boolean') patch.dailyAdvice = body.automatic
                updateSettings(patch)
                writeJson(res, 200, { ok: true, data: store.todayTip() })
                return
              }
              case 'calendar.refresh': {
                refreshCalendar(new Date(), { force: true })
                writeJson(res, 200, { ok: true, data: calendarView() })
                return
              }
              case 'habit.beat': {
                const { sessionId, tracker, active, spans } = body
                if (typeof sessionId !== 'string' || !sessionToolState(sessionId).studyTracking) {
                  writeJson(res, 403, { ok: false, error: 'study conversation required' })
                  return
                }
                const now = DEV && body.at ? new Date(body.at) : new Date()
                if (!Number.isFinite(now.getTime())) throw new Error('invalid heartbeat time')
                if (spans === undefined && (typeof tracker !== 'string' || !tracker || tracker.length > 80)) {
                  throw new Error('invalid activity tracker')
                }
                const data = spans === undefined ? store.recordStudyBeat(sessionId, tracker, active === true, now)
                  : store.recordStudyActivity(sessionId, spans, now)
                writeJson(res, 200, { ok: true, data })
                return
              }
              case 'study-profile.edit':
              case 'study-profile.remove':
              case 'study-profile.review':
              case 'study-profile.permission':
              case 'study-profile.external': {
                if (method === 'study-profile.edit') store.studyProfile.edit(body)
                if (method === 'study-profile.remove') store.studyProfile.remove(body)
                if (method === 'study-profile.review') store.studyProfile.review(body)
                if (method === 'study-profile.permission') {
                  if (body.consumer === 'advice' && body.enabled === false) studyJob?.abort()
                  if (body.consumer === 'dsh' && body.enabled === true && !runtimeConfig.studyMode) throw new Error('学习模式已关闭。')
                  store.studyProfile.setPermission(body)
                }
                if (method === 'study-profile.external') {
                  if (body.enabled === true && !runtimeConfig.studyMode) throw new Error('学习模式已关闭。')
                  store.setExternalProfileAccess(body)
                }
                writeJson(res, 200, { ok: true, data: store.profileView() })
                return
              }
              case 'study-profile.refresh-advice': {
                manualAdvice ||= generateAdvice(new Date(), { force: true, manual: true })
                  .finally(() => { manualAdvice = undefined })
                const refreshStatus = await manualAdvice
                writeJson(res, 200, { ok: true, data: { ...store.todayTip(), refreshStatus } })
                return
              }
              case 'studytask.update': {
                const data = store.updateStudyTask(body.id, body.patch || body)
                store.refreshStudyTaskShare(body.id)
                writeJson(res, 200, { ok: true, data })
                return
              }
              case 'studytask.materials': {
                const data = store.setStudyTaskMaterials(body.id, body.shelfIds)
                store.externalStudy.syncTask(body.id)
                writeJson(res, 200, { ok: true, data })
                return
              }
              case 'studytask.target': {
                const hasSplit = body.dailyNew !== undefined || body.dailyReview !== undefined
                if (!hasSplit && Number.isFinite(Number(body.dailyTarget))) {
                  const total = Math.max(1, Math.min(200, Math.round(Number(body.dailyTarget))))
                  const nextNew = Math.max(1, Math.round(total / 3))
                  writeJson(res, 200, { ok: true, data: store.setStudyTarget(body.id, nextNew, total - nextNew) })
                  return
                }
                writeJson(res, 200, {
                  ok: true,
                  data: store.setStudyTarget(body.id, body.dailyNew, body.dailyReview),
                })
                return
              }
              case 'background.set': {
                writeJson(res, 200, { ok: true, data: saveBackgroundImage(body.area, body.dataUrl, body.forPreset === true) })
                return
              }
              case 'background.clear': {
                writeJson(res, 200, { ok: true, data: clearBackgroundImage(body.area) })
                return
              }
              case 'ui.save': {
                if (body.skinChoice !== undefined && !validSkinChoice(body.skinChoice)) throw new Error('invalid skin choice')
                if (body.activeSkin !== undefined && (typeof body.activeSkin !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(body.activeSkin))) {
                  throw new Error('invalid skin preset')
                }
                const patch = {}
                for (const key of ['activeSkin', 'skinChoice', 'appearance', 'skins']) {
                  if (body[key] !== undefined) patch[key] = body[key]
                }
                if (body.skinBackgrounds !== undefined) {
                  const entries = Object.entries(body.skinBackgrounds || {})
                  if (entries.some(([choice, value]) => !validSkinChoice(choice) || !value || Array.isArray(value) || typeof value !== 'object')) {
                    throw new Error('invalid skin background')
                  }
                  patch.skinBackgrounds = {
                    ...store.readUiState('skinBackgrounds'), ...Object.fromEntries(entries),
                  }
                }
                if (body.skinProfiles !== undefined) {
                  if (!body.skinProfiles || typeof body.skinProfiles !== 'object' || Array.isArray(body.skinProfiles)) {
                    throw new Error('invalid skin profiles')
                  }
                  const entries = Object.entries(body.skinProfiles)
                  for (const [choice, profile] of entries) {
                    if (!validSkinChoice(choice) || (profile === null && !choice.startsWith('user:')) ||
                      (profile !== null && (!['default', 'clawd', 'compact', 'large'].includes(profile?.skin) ||
                        !profile.appearance || typeof profile.appearance !== 'object' || Array.isArray(profile.appearance) ||
                        (choice.startsWith('builtin:') && choice.slice(8) !== profile.skin)))) {
                      throw new Error('invalid skin profile')
                    }
                  }
                  patch.skinProfiles = { ...store.readUiState('skinProfiles'), ...Object.fromEntries(entries) }
                }
                store.saveUiStates(patch)
                writeJson(res, 200, { ok: true, data: { saved: true } })
                return
              }
              case 'background.open': {
                writeJson(res, 200, { ok: true, data: openBackgroundFolder() })
                return
              }
              // No UI writes this; the study conversation plans the week through
              // its tools, and the habit page only reads the result.
              case 'study-time.set': {
                writeJson(res, 200, { ok: true, data: store.setStudyTimeWeek(body.entries) })
                return
              }
              case 'shelf.import': {
                writeJson(res, 200, { ok: true, data: store.importShelfToTask(body.shelfId, body.taskId) })
                return
              }
              case 'studytask.delete': {
                writeJson(res, 200, { ok: true, data: store.deleteStudyTask(body.id) })
                return
              }
              case 'studytask.summary': {
                writeJson(res, 200, { ok: true, data: store.setStudyTaskSummary(body.id, body.summary) })
                return
              }
              case 'plan.today': {
                writeJson(res, 200, { ok: true, data: store.planToday() })
                return
              }
              case 'shelf.add': {
                writeJson(res, 200, { ok: true, data: store.shelfAdd(body) })
                return
              }
              case 'mistake.add': {
                writeJson(res, 200, { ok: true, data: store.addMistake(body) })
                return
              }
              case 'mistake.update': {
                writeJson(res, 200, { ok: true, data: store.updateMistake(body.id, body.patch || body) })
                return
              }
              case 'mistake.brief': {
                writeJson(res, 200, { ok: true, data: store.mistakeBrief(body.id) })
                return
              }
              case 'mistake.review': {
                writeJson(res, 200, { ok: true, data: store.reviewMistake(body.id, body.days) })
                return
              }
              case 'mistake.delete': {
                writeJson(res, 200, { ok: true, data: store.deleteMistake(body.id) })
                return
              }
              case 'shelf.refresh': {
                writeJson(res, 200, { ok: true, data: store.shelfRefresh(body.id) })
                return
              }
              case 'shelf.tag': {
                writeJson(res, 200, { ok: true, data: store.shelfTag(body.id, body.tags) })
                return
              }
              case 'shelf.open': {
                writeJson(res, 200, { ok: true, data: store.shelfOpen(body.id) })
                return
              }
              case 'shelf.update': {
                writeJson(res, 200, { ok: true, data: store.shelfUpdate(body.id, body.patch || body) })
                return
              }
              case 'shelf.delete': {
                writeJson(res, 200, { ok: true, data: store.shelfDelete(body.id) })
                return
              }
              case 'plan.materials': {
                writeJson(res, 200, { ok: true, data: store.linkMaterials(body.planId, body.shelfIds) })
                return
              }
              case 'topic.mastery': {
                writeJson(res, 200, { ok: true, data: store.setMastery(body.id, body.mastery, body.reviewAt) })
                return
              }
              case 'item.undelete': {
                writeJson(res, 200, { ok: true, data: store.view(store.undelete(body.id)) })
                return
              }
              case 'item.reorder': {
                writeJson(res, 200, { ok: true, data: store.view(store.reorder(body.id, body.direction)) })
                return
              }
              case 'item.move': {
                writeJson(res, 200, {
                  ok: true,
                  data: store.view(store.move(body.id, body.parentId, body.beforeId, body.taskType)),
                })
                return
              }
              case 'item.board': {
                writeJson(res, 200, { ok: true, data: store.moveBoardItem(body) })
                return
              }
              case 'item.delete': {
                writeJson(res, 200, { ok: true, data: store.deleteItem(body.id) })
                return
              }
              case 'item.depends': {
                writeJson(res, 200, { ok: true, data: store.view(store.depends(body.id, body.dependsOn)) })
                return
              }
              case 'plan.save': {
                writeJson(res, 200, { ok: true, data: store.savePlan(body.bodyMarkdown) })
                return
              }
              case 'settings.save': {
                writeJson(res, 200, { ok: true, data: updateSettings(body.patch || body) })
                return
              }
              case 'import': {
                const previous = store.readSettings()
                const data = store.importData(body.payload)
                applySettingsEffects(previous, store.readSettings())
                writeJson(res, 200, { ok: true, data })
                return
              }
              case 'notifications.ack': {
                const ids = Array.isArray(body.ids) ? body.ids.filter((id) => typeof id === 'string').slice(0, 50) : []
                const claimed = store.ackNotifications(ids, DEV && body.at ? new Date(body.at).toISOString() : undefined)
                writeJson(res, 200, { ok: true, data: { acked: claimed.length, claimed } })
                return
              }
              case 'notifications.system.claim': {
                const claim = typeof body.id === 'string' ? store.claimSystemNotification(body.id) : null
                writeJson(res, 200, { ok: true, data: { claim } })
                return
              }
              case 'notifications.system': {
                let saved = false
                if (typeof body.id === 'string') {
                  if (Number.isSafeInteger(body.claim) && body.claim > 0) {
                    saved = store.finishSystemNotification(body.id, body.claim, body.sent === true)
                  } else {
                    store.ackSystemNotification(body.id)
                    saved = true
                  }
                }
                writeJson(res, 200, { ok: true, data: { saved } })
                return
              }
              case 'notifications.test': {
                const title = String(body.title || 'Life Planner').slice(0, 100)
                const message = String(body.message || '').slice(0, 400)
                const result = DEV ? { sent: false } : await hostNotify(title, message)
                writeJson(res, 200, { ok: true, data: result })
                return
              }
              case 'dev.scan': {
                // Debug hook, only mounted when LIFE_PLANNER_DEV=1.
                if (!DEV) {
                  writeJson(res, 404, { ok: false, error: 'unknown method: dev.scan' })
                  return
                }
                store.scan(body.at ? new Date(body.at) : new Date())
                writeJson(res, 200, { ok: true, data: {} })
                return
              }
              default:
                writeJson(res, 404, { ok: false, error: `unknown method: ${method}` })
                return
            }
          } catch (error) {
            if (error instanceof PlannerBackupError || error instanceof StudyProfileInputError) {
              writeJson(res, error.status, { ok: false, error: error.message })
              return
            }
            if (method.startsWith('external-study.') || method.startsWith('study-group.') || ['studytask.create', 'studytask.delete', 'study-profile.external'].includes(method)) {
              const detail = error instanceof ExternalStudyInputError ? error.message
                : ['ENOENT', 'ENOTDIR'].includes(error?.code) ? '无法找到所选文件夹或其中的学习文件。'
                  : ['EPERM', 'EACCES'].includes(error?.code) ? '无法写入所选文件夹，请检查目录权限。' : null
              if (detail) {
                writeJson(res, 400, { ok: false, error: detail })
                return
              }
            }
            const message = error instanceof Error ? error.message : String(error)
            // Validation problems are the caller's fault (400); anything else is
            // ours, so it is logged and reported without leaking internals.
            const isValidation =
              /required|not found|invalid|unknown|too large|unsupported|must be|cannot|不能|必须|无效|不存在|不支持|重复/.test(
                message,
              )
            if (isValidation) {
              writeJson(res, 400, { ok: false, error: message })
            } else {
              console.error('[life-planner] request failed', message)
              writeJson(res, 500, { ok: false, error: 'internal error' })
            }
          }
          }
          // Keep the interactive folder picker and model request outside the
          // mutation lock; these wait for a user or an external service.
          const waitsOutside = ['external-study.choose', 'notifications.test', 'study-profile.refresh-advice', 'calendar.refresh']
          if (req.method !== 'POST' || waitsOutside.includes(method)) return dispatch()
          try { await withWrite(dispatch) }
          catch (error) { writeJson(res, 503, { ok: false, error: error.message }) }
        },
      }),
    )
  })
}
