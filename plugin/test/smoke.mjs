/**
 * Local smoke test for the Host half, run with the bundled Node:
 *   node plugin/test/smoke.mjs
 * It points DSH_HOME at a temp dir, fakes the Cordis context, and exercises
 * the tool bodies plus the `when` gate without involving a running Harness.
 */

import { mkdtemp, mkdir } from 'node:fs/promises'
import { EventEmitter } from 'node:events'
import { readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { rejects } from 'node:assert/strict'
import { PassThrough } from 'node:stream'
import { calendarWithWeather, shouldRefreshCalendar, shouldRetryWeather } from '../src/host/calendar-advice.js'
import { macNotificationScript, sendWindowsToast } from '../src/host/system-notifications.js'
import { latestPeriodicReminder } from '../src/host/reminder-queue.js'
import { checkCourseManagement } from './study-course-management.mjs'

const home = await mkdtemp(join(process.env.LIFE_PLANNER_TEST_ROOT || tmpdir(), 'life-planner-smoke-'))
process.env.DSH_HOME = home
process.env.LIFE_PLANNER_DEV = '1'
// Registering a study task checks that its workspace exists.
const studySpace = join(home, 'word-space')
await mkdir(studySpace, { recursive: true })
const { DatabaseSync } = await import('node:sqlite')
const dbPath = join(home, 'life-planner', 'data.db')
await mkdir(dirname(dbPath), { recursive: true })
const oldSettings = new DatabaseSync(dbPath)
oldSettings.exec(`
  CREATE TABLE session_flags (session_id TEXT PRIMARY KEY, enabled INTEGER NOT NULL);
  INSERT INTO session_flags VALUES ('planner-test', 1), ('study-active', 1);
  CREATE TABLE external_study_permissions (id TEXT PRIMARY KEY, path TEXT NOT NULL, habits INTEGER NOT NULL, tools TEXT);
  INSERT INTO external_study_permissions VALUES ('legacy-bridge', 'fixture', 1, 'fixture-grant');
`)
oldSettings.close()

const { apply } = await import('../index.js')

const tools = new Map()
const events = new Map()
const routes = []
const injected = []
const fakeWebServer = {
  register(route) {
    routes.push(route)
    return () => {}
  },
}
const fakeConnection = { requestRejection: () => undefined }
let adviceProvider
const makeChild = () => ({
  effect(fn) {
    const dispose = fn()
    return typeof dispose === 'function' ? dispose : () => {}
  },
  webServer: fakeWebServer,
  connection: fakeConnection,
})
const ctx = {
  on(event, listener) {
    events.set(event, listener)
    return () => events.delete(event)
  },
  effect(fn) {
    const dispose = fn()
    return typeof dispose === 'function' ? dispose : () => {}
  },
  tools: {
    register(definition, options) {
      tools.set(definition.name, { definition, options })
      return () => {}
    },
  },
  // Cold boot: neither service exists yet, which is exactly the state that made
  // the page see 404s after a restart.
  get(key) {
    if (key === 'llm') return adviceProvider
    if (key === 'agents') return { get: (id) => id === 'study-active' ? { session: { id, preset: 'study-teach' } } : undefined }
    if (key === 'sessions') return { get: (id) => id === 'study-dormant' ? { id, preset: 'study-teach' } : undefined }
    if (key === 'agentPresets') return { presetForSession: (session) => session.preset }
    return undefined
  },
  inject(deps, callback) {
    injected.push(deps.join(','))
    callback(makeChild())
    return () => {}
  },
}

apply(ctx, {})

function assert(condition, message) {
  if (!condition) throw new Error(`ASSERT: ${message}`)
  console.log(`ok - ${message}`)
}

const simulatedWindowsToast = (reply, code = 0) => (_shell, args, options) => {
  const payload = JSON.parse(options.env.LP_NOTIFICATION)
  const script = Buffer.from(args.at(-1), 'base64').toString('utf16le')
  if (!args.includes('-STA') || !script.includes('CreateToastNotifier($sender.AppID)') ||
      !script.includes('electron.app.DeepSeek Harness') || payload.title !== '通知 <示例>') {
    throw new Error('The Windows sender must use the registered identity and receive text as data')
  }
  const child = new EventEmitter()
  child.stdout = new PassThrough()
  queueMicrotask(() => {
    child.stdout.end(reply)
    child.emit('close', code)
  })
  return child
}

const toast = (reply, code) => sendWindowsToast('通知 <示例>', '带引号的文本', simulatedWindowsToast(reply, code))
const acceptedToast = await toast('sent')
assert(acceptedToast.sent && acceptedToast.channel === 'windows-toast', 'Windows reports success only after the DSH toast was submitted')
assert((await toast('disabled')).reason === 'disabled' && (await toast('unregistered')).reason === 'unregistered', 'the Windows test retains the reason for disabled notifications or a missing sender')
assert(!(await toast('')).sent && !(await toast('sent', 1)).sent, 'a Windows process exit alone does not report successful delivery')
const escapedMacBody = 'a'.repeat(399) + '"'
assert(macNotificationScript('复习\\记录', escapedMacBody + '超长') ===
  'display notification "' + 'a'.repeat(399) + '\\"" with title "复习\\\\记录"',
  'the macOS notification preserves an escaped quote at the length limit')
assert(macNotificationScript('学习\n提醒', '完成 \u0000今日任务') ===
  'display notification "完成  今日任务" with title "学习 提醒"',
  'the macOS notification preserves text while replacing control characters')

const clone = (value) => JSON.parse(JSON.stringify(value))
const migratedSettings = new DatabaseSync(dbPath, { readOnly: true })
const legacyBridge = migratedSettings.prepare('SELECT habits,tools,planning FROM external_study_permissions WHERE id=?').get('legacy-bridge')
migratedSettings.close()
assert(legacyBridge.habits === 1 && legacyBridge.tools === 'fixture-grant' && legacyBridge.planning === null,
  'upgrading an old database keeps its study and habit permissions without granting planning')
const call = async (name, args) => clone(await tools.get(name).definition.execute(args || {}, { agent: name.startsWith('study_')
  ? { session: { preset: 'study-teach' } } : { id: 'planner-test' } }))

const gate = (name, sessionId) => tools.get(name).options.when({ agent: { id: sessionId } })

const courseManagementTools = ['study_group_candidates', 'study_group_create_course', 'study_group_add_course',
  'study_group_remove_course', 'study_group_delete_course']
assert(tools.size === 56 && tools.has('study_agents_md') && courseManagementTools.every((name) => tools.has(name)),
  `expected 56 registered tools including course management and preset samples, got ${tools.size}`)
assert(tools.has('item_add') && tools.has('planner_overview') && tools.has('study_answer'), 'key tools are registered')
assert(gate('item_add', 'session-a') === false, 'gate is closed before the session switch is on')
assert(gate('item_add', 'planner-test'), 'an existing ordinary conversation keeps its previous planning authorization')

const added = await call('item_add', { kind: 'task', title: '写周报' })
assert(added.kind === 'task' && added.derived.done === false, 'item_add creates an open task')

const second = await call('item_add', { kind: 'task', title: '发周报' })
await call('task_depends', { id: second.id, dependsOn: [added.id] })

const blocked = await call('planner_overview')
assert(blocked.blocked.length === 1 && blocked.blocked[0].id === second.id, 'dependent task shows as blocked')

await call('task_complete', { id: added.id })
const unblocked = (await call('planner_overview')).blocked
assert(unblocked.length === 0, 'completing the prerequisite clears blocked')

let cycleRejected = false
try {
  await call('task_depends', { id: added.id, dependsOn: [second.id] })
} catch (error) {
  cycleRejected = /循环依赖/.test(error.message)
}
assert(cycleRejected, 'cycle is rejected')

const plan = await call('planner_update_plan', { bodyMarkdown: '# 计划\n\n每天学英语。' })
assert(plan.saved === true, 'plan document saves')
const read = await call('planner_get_plan')
assert(read.bodyMarkdown.includes('每天学英语'), 'plan document reads back')

// --- route layer -----------------------------------------------------------
assert(routes.length === 1 && routes[0].path === '/life-planner/api', 'one API prefix route registered')
assert(routes[0].auth === 'required', 'new hosts authenticate planning requests before dispatch')
assert(
  injected[0] === 'webServer,connection',
  'route registration rides injected services instead of reading them at apply time',
)

function makeReq(method, url, body) {
  const listeners = { data: [], end: [], error: [] }
  const req = {
    method,
    url,
    on(event, callback) {
      if (listeners[event]) listeners[event].push(callback)
      if (event === 'end') {
        queueMicrotask(() => {
          if (body !== undefined) for (const fn of listeners.data) fn(Buffer.from(JSON.stringify(body), 'utf8'))
          for (const fn of listeners.end) fn()
        })
      }
      return req
    },
  }
  return req
}

function makeRes() {
  const res = {
    status: 0,
    headers: null,
    body: '',
    writeHead(status, headers) {
      res.status = status
      res.headers = headers
    },
    end(text) {
      res.body = text || ''
    },
  }
  return res
}

async function request(method, path, body, peer, route = routes[0]) {
  const res = makeRes()
  await route.handler(makeReq(method, path, body), res, peer)
  let json = null
  try {
    json = res.body ? JSON.parse(res.body) : null
  } catch {
    // Binary payloads (background images) are inspected through headers only.
    json = null
  }
  return { status: res.status, headers: res.headers, json }
}

const snapshot = await request('GET', '/life-planner/api/snapshot')
assert(snapshot.status === 200 && snapshot.json.ok, 'GET snapshot answers OK')
assert(snapshot.json.data.items.length === 2, 'snapshot lists both tasks')

const snapshotPath = '/life-planner/api/snapshot'
const legacyGuard = fakeConnection.requestRejection
const owner = { principal: { kind: 'owner' } }
const guest = { principal: { kind: 'guest' } }
try {
  assert((await request('GET', snapshotPath, undefined, guest)).status === 403,
    'a guest never falls through to an accepting legacy guard')
  fakeConnection.requestRejection = () => 403
  assert((await request('GET', snapshotPath)).status === 403, 'a rejecting older host still denies the request')
  assert((await request('GET', snapshotPath, undefined, owner)).status === 200,
    'new host owner identity takes precedence over the legacy guard')
  delete fakeConnection.requestRejection
  assert((await request('GET', snapshotPath, undefined, owner)).status === 200,
    'new host requests do not need the removed guard')
  assert((await request('GET', snapshotPath)).status === 403, 'requests with no usable identity are refused')
} finally {
  fakeConnection.requestRejection = legacyGuard
}

const toggled = await request('POST', '/life-planner/api/session.toggle', { sessionId: 'session-b', enabled: true })
assert(toggled.json.data.enabled === true, 'route turns the per-session switch on')
assert(gate('item_add', 'session-b') === true, 'gate opens for the switched-on session only')
assert(gate('item_add', 'session-c') === false, 'other sessions stay gated off')
const learningAgent = { session: { id: 'study-active', preset: 'study-teach' } }
assert(!(await request('GET', '/life-planner/api/session?sessionId=study-active')).json.data.enabled &&
  !tools.get('planner_calendar').options.when({ agent: learningAgent }) && tools.get('study_overview').options.when({ agent: learningAgent }),
  'a legacy automatically enabled study session has study tools but no planning permission')
assert(!gate('study_overview', 'session-b') && !gate('planner_reset', 'session-b'), 'the planning switch exposes neither study tools nor bulk reset')
await rejects(() => tools.get('item_add').definition.execute({ title: 'Unauthorized' }, { agent: { id: 'session-c' } }), /开启规划工具/,
  'planning execution rechecks permission even when a tool name is already known')
await request('POST', '/life-planner/api/session.toggle', { sessionId: 'study-active', enabled: true })
assert(tools.get('planner_calendar').options.when({ agent: learningAgent }), 'learning sessions can explicitly enable the same planner tools')
await request('POST', '/life-planner/api/session.toggle', { sessionId: 'study-active', enabled: false })
assert(!tools.get('planner_calendar').options.when({ agent: learningAgent }) && tools.get('study_overview').options.when({ agent: learningAgent }),
  'switching planning off leaves a preset’s learning tools available')

const rejected = await request('POST', '/life-planner/api/item.add', { kind: 'task', title: '' })
assert(rejected.status === 400 && rejected.json.ok === false, 'empty title is rejected with 400')

const unreadable = await request('GET', '/life-planner/api/session?sessionId=session-b')
assert(unreadable.json.data.enabled === true, 'session state reads back over the route')

// --- tree operations: add, reorder, depends ---------------------------------
const third = await request('POST', '/life-planner/api/item.add', { kind: 'task', title: '第三件' })
const fourth = await request('POST', '/life-planner/api/item.add', { kind: 'task', title: '第四件' })
assert(third.status === 200 && fourth.status === 200, 'route adds sibling tasks')

const moved = await request('POST', '/life-planner/api/item.reorder', {
  id: fourth.json.data.id,
  direction: 'up',
})
assert(moved.json.data.reordered === true, 'reorder reports a move')

const afterMove = await request('GET', '/life-planner/api/snapshot')
const rootOrder = afterMove.json.data.items
  .filter((item) => !item.parentId)
  .sort((a, b) => a.order - b.order)
  .map((item) => item.id)
assert(
  rootOrder.indexOf(fourth.json.data.id) === rootOrder.indexOf(third.json.data.id) - 1,
  'reorder puts the moved task directly before its previous sibling',
)

const linked = await request('POST', '/life-planner/api/item.depends', {
  id: third.json.data.id,
  dependsOn: [fourth.json.data.id],
})
assert(linked.json.data.derived.blocked === true, 'route applies a dependency and derives blocked')

const nested = await request('POST', '/life-planner/api/item.add', {
  kind: 'task',
  title: '子任务',
  parentId: third.json.data.id,
})
const nestedView = await request('GET', '/life-planner/api/snapshot')
const child = nestedView.json.data.items.find((item) => item.id === nested.json.data.id)
assert(child && child.parentId === third.json.data.id, 'route accepts a parent id')

const recast = await request('POST', '/life-planner/api/item.update', {
  id: child.id,
  patch: { kind: 'project', title: '改成项目' },
})
assert(recast.json.data.kind === 'task', 'every node keeps the single task kind')

const reparent = await request('POST', '/life-planner/api/item.update', {
  id: child.id,
  patch: { parentId: null },
})
assert(reparent.json.data.parentId === null, 'reparenting through update clears the parent')
const rootsNow = (await request('GET', '/life-planner/api/snapshot')).json.data.items.filter((item) => !item.parentId)
const highestOrder = Math.max(...rootsNow.map((item) => item.order))
assert(reparent.json.data.order === highestOrder, 'reparenting appends at the end of the new sibling list')

// --- implicit parent dependency ---------------------------------------------
const parentTask = await request('POST', '/life-planner/api/item.add', { kind: 'task', title: '父任务' })
assert(Boolean(parentTask.json.data.updatedAt), 'new items carry an updated timestamp')

const subtask = await request('POST', '/life-planner/api/item.add', {
  kind: 'task',
  title: '子任务A',
  parentId: parentTask.json.data.id,
})
const subView = (await request('GET', '/life-planner/api/snapshot')).json.data.items.find(
  (item) => item.id === subtask.json.data.id,
)
assert(subView.derived.blocked === false, 'a subtask is not blocked by its own parent')

const parentView = (await request('GET', '/life-planner/api/snapshot')).json.data.items.find(
  (item) => item.id === parentTask.json.data.id,
)
assert(parentView.derived.blocked === true, 'an unfinished child blocks its parent')
assert(parentView.derived.blockedBy.includes(subtask.json.data.id), 'blockedBy names the child')

await request('POST', '/life-planner/api/item.complete', { id: subtask.json.data.id, done: true })
const parentDone = (await request('GET', '/life-planner/api/snapshot')).json.data.items.find(
  (item) => item.id === parentTask.json.data.id,
)
assert(parentDone.derived.blocked === false, 'completing every child unblocks the parent')

// --- move with an explicit position -----------------------------------------
const moveA = await request('POST', '/life-planner/api/item.add', { kind: 'task', title: '移动A', taskType: '工作' })
const moveB = await request('POST', '/life-planner/api/item.add', { kind: 'task', title: '移动B', taskType: '生活', priority: 7 })
const movedCross = await request('POST', '/life-planner/api/item.move', {
  id: moveB.json.data.id,
  parentId: null,
  beforeId: moveA.json.data.id,
  taskType: '工作',
})
assert(movedCross.json.data.taskType === '工作' && movedCross.json.data.priority === 7,
  'moving across categories changes the category and keeps priority')
const afterMoved = (await request('GET', '/life-planner/api/snapshot')).json.data.items
  .filter((item) => !item.parentId && !item.derived.archived)
  .sort((a, b) => a.order - b.order)
  .map((item) => item.id)
assert(
  afterMoved.indexOf(moveB.json.data.id) === afterMoved.indexOf(moveA.json.data.id) - 1,
  'move places the row directly before the given sibling',
)

const selfMove = await request('POST', '/life-planner/api/item.move', {
  id: parentTask.json.data.id,
  parentId: subtask.json.data.id,
  taskType: '工作',
})
assert(selfMove.status === 400, 'moving a node into its own subtree is rejected')
assert(!(await request('GET', '/life-planner/api/snapshot')).json.data.items.find((item) =>
  item.id === parentTask.json.data.id).taskType, 'a rejected move leaves the original category intact')

// --- delete promotes children and clears references -------------------------
await request('POST', '/life-planner/api/item.depends', {
  id: moveA.json.data.id,
  dependsOn: [parentTask.json.data.id],
})
const deleted = await request('POST', '/life-planner/api/item.delete', { id: parentTask.json.data.id })
assert(deleted.json && deleted.json.ok, 'delete succeeded: ' + JSON.stringify(deleted.json))
assert(deleted.json.data.promoted === 1, 'delete reports how many children were promoted')
const afterDelete = (await request('GET', '/life-planner/api/snapshot')).json.data.items
assert(!afterDelete.some((item) => item.id === parentTask.json.data.id), 'deleted row is gone')
const promoted = afterDelete.find((item) => item.id === subtask.json.data.id)
assert(promoted && promoted.parentId === null, 'the child is promoted to the deleted node parent')
const cleanedDep = afterDelete.find((item) => item.id === moveA.json.data.id)
assert(!cleanedDep.dependsOn.includes(parentTask.json.data.id), 'references to the deleted row are removed')

const { existsSync, statSync } = await import('node:fs')
assert(existsSync(dbPath) && statSync(dbPath).size > 0, 'SQLite database file exists')
const db = new DatabaseSync(dbPath)
const rowCount = db.prepare('SELECT COUNT(*) AS n FROM items').get().n
const flag = db.prepare('SELECT enabled FROM session_flags WHERE session_id = ?').get('session-b')
const planRow = db.prepare('SELECT body_markdown FROM plan WHERE id = ?').get('plan')
db.close()
assert(rowCount === 8, 'items table holds every created row after the delete')
assert(flag && flag.enabled === 1, 'session flag persisted as a row')
assert(planRow && planRow.body_markdown.includes('每天学英语'), 'plan body persisted in SQLite')

// --- completion gate --------------------------------------------------------
const gateParent = await request('POST', '/life-planner/api/item.add', { kind: 'task', title: '闸门父' })
const gateChild = await request('POST', '/life-planner/api/item.add', {
  kind: 'task',
  title: '闸门子',
  parentId: gateParent.json.data.id,
})
const gateTry = await request('POST', '/life-planner/api/item.complete', { id: gateParent.json.data.id, done: true })
assert(gateTry.json.data.blocked === true, 'a parent with unfinished children cannot be completed')
assert(
  gateTry.json.data.blockers.children.some((child) => child.id === gateChild.json.data.id),
  'the gate names the unfinished child',
)
const gateForced = await request('POST', '/life-planner/api/item.complete', {
  id: gateParent.json.data.id,
  done: true,
  force: true,
})
assert(Boolean(gateForced.json.data.completedAt), 'force=true completes it anyway')

const blockerA = await request('POST', '/life-planner/api/item.add', { kind: 'task', title: '前置A' })
const blockerB = await request('POST', '/life-planner/api/item.add', { kind: 'task', title: '被前置B' })
await request('POST', '/life-planner/api/item.depends', {
  id: blockerB.json.data.id,
  dependsOn: [blockerA.json.data.id],
})
const depTry = await request('POST', '/life-planner/api/item.complete', { id: blockerB.json.data.id, done: true })
assert(depTry.json.data.blocked === true, 'a task with an unfinished prerequisite cannot be completed')
assert(
  depTry.json.data.blockers.depends.some((dep) => dep.id === blockerA.json.data.id),
  'the gate names the unfinished prerequisite',
)
await request('POST', '/life-planner/api/item.complete', { id: blockerA.json.data.id, done: true })
const depAfter = await request('POST', '/life-planner/api/item.complete', { id: blockerB.json.data.id, done: true })
assert(Boolean(depAfter.json.data.completedAt), 'finishing the prerequisite allows completion')

// --- archive restore --------------------------------------------------------
const restoreParent = await request('POST', '/life-planner/api/item.add', { kind: 'project', title: '恢复父' })
const restoreKid = await request('POST', '/life-planner/api/item.add', {
  kind: 'task',
  title: '恢复子',
  parentId: restoreParent.json.data.id,
})
await request('POST', '/life-planner/api/item.archive', { id: restoreKid.json.data.id })
const back = await request('POST', '/life-planner/api/item.restore', { id: restoreKid.json.data.id })
assert(back.json.data.archivedAt === undefined, 'restore clears the archive stamp')
assert(back.json.data.parentId === restoreParent.json.data.id, 'restore returns to its original parent')

await request('POST', '/life-planner/api/item.archive', { id: restoreParent.json.data.id })
await request('POST', '/life-planner/api/item.archive', { id: restoreKid.json.data.id })
const orphan = await request('POST', '/life-planner/api/item.restore', { id: restoreKid.json.data.id })
assert(orphan.json.data.parentId === null, 'restoring under an archived parent falls back to the root')

// --- reminders, auto-archive, auto-delete -----------------------------------
const defaults = await request('GET', '/life-planner/api/settings')
assert(defaults.json.data.leadTaskDays === 3, 'settings defaults are served')

const savedSettings = await request('POST', '/life-planner/api/settings.save', {
  patch: {
    weekdayWindows: '00:00-23:59',
    weekendWindows: '00:00-23:59',
    notifyGapMinutes: 0,
    nonUrgentQuotaPerWindow: 5,
  },
})
assert(savedSettings.json.data.notifyGapMinutes === 1, 'settings save clamps the send gap to at least one minute')

const base = Date.now()
const soon = await request('POST', '/life-planner/api/item.add', {
  kind: 'task',
  title: '提醒测试',
  dueAt: new Date(base + 60 * 60000).toISOString(),
})
await request('POST', '/life-planner/api/dev.scan', { at: new Date(base + 40 * 60000).toISOString() })
const notes = await request('GET', '/life-planner/api/notifications')
assert(notes.json.data.length >= 1, 'a scan inside the window raises a reminder')
assert(
  notes.json.data.some((note) => note.itemId === soon.json.data.id),
  'the reminder names the due-soon task',
)
assert(
  notes.json.data.some((note) => note.itemId === soon.json.data.id && note.kind === 'short'),
  'a dated reminder is tagged as short-term',
)
await request('POST', '/life-planner/api/notifications.ack', {
  ids: notes.json.data.map((note) => note.id),
})
const afterAck = await request('GET', '/life-planner/api/notifications')
assert(afterAck.json.data.length === 0, 'acking clears delivered reminders')

// Closing the panel for several hours does not lose a still relevant reminder.
const staleDb = new DatabaseSync(dbPath)
staleDb
  .prepare(
    "INSERT INTO notifications (id,item_id,title,due_at,kind,priority,created_at,delivered_at) VALUES ('stale-1',?,'旧提醒',?,'short',5,?,NULL)",
  )
  .run(soon.json.data.id, soon.json.data.dueAt, new Date(Date.now() - 3 * 3600000).toISOString())
staleDb.close()
const afterStale = await request('GET', '/life-planner/api/notifications')
assert(
  afterStale.json.data.some((note) => note.id === 'stale-1'),
  'an older reminder still appears if its deadline and task state still match',
)

// A task without a due date still enters the reminder cycle.
await request('POST', '/life-planner/api/settings.save', { patch: { nonUrgentQuotaPerWindow: 100 } })
const longTask = await request('POST', '/life-planner/api/item.add', { kind: 'task', title: '长期任务测试' })
// Isolate the case: complete every other open task so this one is the only
// candidate the next scan can pick.
const isolateDb = new DatabaseSync(dbPath)
isolateDb
  .prepare('UPDATE items SET completed_at=? WHERE id <> ? AND completed_at IS NULL')
  .run(new Date().toISOString(), longTask.json.data.id)
isolateDb.close()
await request('POST', '/life-planner/api/dev.scan', { at: new Date(base + 50 * 60000).toISOString() })
const longNotes = await request('GET', '/life-planner/api/notifications')
assert(
  longNotes.json.data.some((note) => note.itemId === longTask.json.data.id),
  'a task without a due date joins the reminder cycle',
)
assert(
  longNotes.json.data.some((note) => note.itemId === longTask.json.data.id && note.kind === 'long'),
  'an undated reminder is tagged as long-term',
)
await request('POST', '/life-planner/api/notifications.ack', {
  ids: longNotes.json.data.map((note) => note.id),
})

const db2 = new DatabaseSync(dbPath)
const completedRow = db2.prepare('SELECT id FROM items WHERE completed_at IS NOT NULL LIMIT 1').get()
const oldIso = new Date(Date.now() - 40 * 86400000).toISOString()
db2.prepare('UPDATE items SET updated_at=? WHERE id=?').run(oldIso, completedRow.id)
db2.close()
await request('POST', '/life-planner/api/dev.scan', { at: new Date().toISOString() })
const db3 = new DatabaseSync(dbPath)
const archivedRow = db3.prepare('SELECT archived_at FROM items WHERE id=?').get(completedRow.id)
db3.close()
assert(Boolean(archivedRow.archived_at), 'a task completed 40 days ago is auto-archived')

await request('POST', '/life-planner/api/item.archive', { id: soon.json.data.id })
const db4 = new DatabaseSync(dbPath)
const ancientIso = new Date(Date.now() - 100 * 86400000).toISOString()
db4.prepare('UPDATE items SET archived_at=?, updated_at=? WHERE id=?').run(ancientIso, ancientIso, soon.json.data.id)
db4.close()
await request('POST', '/life-planner/api/dev.scan', { at: new Date().toISOString() })
const db5 = new DatabaseSync(dbPath)
const goneRow = db5.prepare('SELECT id FROM items WHERE id=?').get(soon.json.data.id)
db5.close()
assert(!goneRow, 'a task archived 100 days ago is auto-deleted')

// --- tag library, export, import ---------------------------------------------
const withTags = await request('POST', '/life-planner/api/settings.save', {
  patch: { tags: ['考研', '重点'] },
})
assert(Array.isArray(withTags.json.data.tags) && withTags.json.data.tags.length === 2, 'the tag library is stored')
assert(withTags.json.data.tags.includes('考研'), 'the tag library keeps its names')

const exported = await request('GET', '/life-planner/api/export')
assert(exported.json.data.items.length > 0, 'export includes items')
assert(typeof exported.json.data.plan.bodyMarkdown === 'string', 'export includes the plan')
assert(Boolean(exported.json.data.settings), 'export includes settings')

const imported = await request('POST', '/life-planner/api/import', {
  payload: {
    items: [{ id: 'imported-1', kind: 'task', title: '导入的任务', parentId: null, order: 0 }],
    plan: { title: '规划书', bodyMarkdown: '导入的计划' },
  },
})
assert(imported.json.data.added === 1, 'import adds a new item')

const clamped = await request('POST', '/life-planner/api/item.add', {
  kind: 'task',
  title: '优先级夹紧',
  priority: 42,
})
assert(clamped.json.data.priority === 9, 'priority above 9 is clamped')
const wordPriority = await request('POST', '/life-planner/api/item.update', {
  id: clamped.json.data.id,
  patch: { priority: 'low' },
})
assert(wordPriority.json.data.priority === 1, 'a legacy word priority is mapped to 1')

const afterImport = await request('GET', '/life-planner/api/snapshot')
assert(
  afterImport.json.data.items.some((item) => item.id === 'imported-1'),
  'the imported item is readable',
)
assert(afterImport.json.data.plan.bodyMarkdown === '导入的计划', 'import replaces the plan')

const reimport = await request('POST', '/life-planner/api/import', {
  payload: { items: [{ id: 'imported-1', kind: 'task', title: '导入的任务（改）', parentId: null }] },
})
assert(reimport.json.data.updated === 1 && reimport.json.data.added === 0, 're-import replaces by id')

// --- tags and task types ----------------------------------------------------
const tagged = await request('POST', '/life-planner/api/item.add', {
  kind: 'task',
  title: '带标签的任务',
  tags: ['考试', '重点', '考试'],
  taskType: '学习',
})
assert(tagged.json.data.tags.length === 2, 'tags are trimmed to unique values')
assert(tagged.json.data.tags.includes('重点'), 'the tag survives')
assert(tagged.json.data.taskType === '学习', 'the task type is stored')

const retagged = await request('POST', '/life-planner/api/item.update', {
  id: tagged.json.data.id,
  patch: { tags: '生活, 运动', taskType: '生活' },
})
assert(retagged.json.data.tags.length === 2 && retagged.json.data.tags[1] === '运动', 'a comma string becomes tags')
assert(retagged.json.data.taskType === '生活', 'the task type can change')

const exportedTags = await request('GET', '/life-planner/api/export')
const exportedItem = exportedTags.json.data.items.find((item) => item.id === tagged.json.data.id)
assert(exportedItem.tags.includes('运动'), 'export keeps tags')
assert(exportedItem.taskType === '生活', 'export keeps the task type')

// --- per-window cap ---------------------------------------------------------
await request('POST', '/life-planner/api/settings.save', { patch: { maxRemindersPerWindow: 2 } })
for (let index = 0; index < 5; index += 1) {
  await request('POST', '/life-planner/api/item.add', {
    kind: 'task',
    title: `爆发${index}`,
    dueAt: new Date(Date.now() - 3600000).toISOString(),
  })
}
const capBase = new Date()
capBase.setHours(19, 30, 0, 0)
for (let index = 0; index < 6; index += 1) {
  await request('POST', '/life-planner/api/dev.scan', {
    at: new Date(capBase.getTime() + index * 60000).toISOString(),
  })
}
const capNotes = await request('GET', '/life-planner/api/notifications')
assert(capNotes.json.data.length <= 2, 'the per-window cap stops a burst')

// --- undo a delete ----------------------------------------------------------
const undoItem = await request('POST', '/life-planner/api/item.add', { kind: 'task', title: '撤销测试' })
await request('POST', '/life-planner/api/item.delete', { id: undoItem.json.data.id })
const goneSnap = await request('GET', '/life-planner/api/snapshot')
assert(!goneSnap.json.data.items.some((item) => item.id === undoItem.json.data.id), 'a deleted item is hidden')
const trashBefore = await request('GET', '/life-planner/api/trash')
const trashEntry = trashBefore.json.data.find((item) => item.id === undoItem.json.data.id)
assert(trashEntry?.title === '撤销测试' && trashEntry.expiresAt - Date.parse(trashEntry.deletedAt) === 300000,
  'trash lists a deleted task during its five-minute recovery window')
const undone = await request('POST', '/life-planner/api/item.undelete', { id: undoItem.json.data.id })
assert(undone.json.data.title === '撤销测试', 'undo restores the deleted item')
const backSnap = await request('GET', '/life-planner/api/snapshot')
assert(backSnap.json.data.items.some((item) => item.id === undoItem.json.data.id), 'the restored item is visible again')
const trashAfter = await request('GET', '/life-planner/api/trash')
assert(!trashAfter.json.data.some((item) => item.id === undoItem.json.data.id), 'a restored item leaves trash')
const expiredTask = await request('POST', '/life-planner/api/item.add', { kind: 'task', title: '过期撤销测试' })
const expiredTaskId = expiredTask.json.data.id
await request('POST', '/life-planner/api/item.delete', { id: expiredTaskId })
const trashDb = new DatabaseSync(dbPath)
trashDb.prepare('UPDATE trash SET deleted_at=? WHERE id=?').run(new Date(Date.now() - 6 * 60000).toISOString(), expiredTaskId)
trashDb.close()
const liveTrash = await request('GET', '/life-planner/api/trash')
const expiredUndo = await request('POST', '/life-planner/api/item.undelete', { id: expiredTaskId })
assert(!liveTrash.json.data.some((item) => item.id === expiredTaskId) && expiredUndo.status === 400,
  'expired trash is hidden and a late undo is rejected as invalid')

// --- recurring reminders ----------------------------------------------------
const repeatDue = new Date(Date.now() + 86400000).toISOString()
const repeat = await request('POST', '/life-planner/api/item.add', {
  kind: 'task',
  title: '每日复盘',
  dueAt: repeatDue,
  recurrence: { freq: 'daily' },
})
const repeatId = repeat.json.data.id
await request('POST', '/life-planner/api/item.complete', { id: repeatId, done: true })
const repeatSnap = await request('GET', '/life-planner/api/snapshot')
const repeatItems = repeatSnap.json.data.items.filter((item) => item.title === '每日复盘')
assert(repeatItems.length === 1 && repeatItems[0].id === repeatId && repeatItems[0].completedAt &&
  repeatItems[0].dueAt === repeatDue && repeatItems[0].recurrence.freq === 'daily',
  'completing a task with a recurring reminder keeps one task and its original schedule')

// --- recurrence editing -----------------------------------------------------
const editable = await request('POST', '/life-planner/api/item.add', { kind: 'task', title: '周期可编辑' })
const setWeekly = await request('POST', '/life-planner/api/item.update', {
  id: editable.json.data.id,
  patch: { recurrence: { freq: 'weekly' } },
})
assert(setWeekly.json.data.recurrence.freq === 'weekly', 'the editor can set a weekly repeat')
const cleared = await request('POST', '/life-planner/api/item.update', {
  id: editable.json.data.id,
  patch: { recurrence: null },
})
assert(cleared.json.data.recurrence === undefined, 'clearing the repeat removes the rule')

// --- one node type only -----------------------------------------------------
const singleKind = await request('POST', '/life-planner/api/item.add', {
  kind: '阶段',
  title: '单类型条目',
})
assert(singleKind.json.data.kind === 'task', 'a requested custom kind is normalised to task')
assert(singleKind.json.data.status === 'todo', 'every node starts as a todo')
const kindSnap = await request('GET', '/life-planner/api/snapshot')
assert(
  kindSnap.json.data.items.every((item) => item.kind === 'task'),
  'the snapshot exposes only task nodes',
)

// --- learning module: data layer -------------------------------------------
const subject = await request('POST', '/life-planner/api/subject.add', { title: '高等数学' })
assert(subject.json.data.title === '高等数学', 'a subject can be created')
const topic = await request('POST', '/life-planner/api/topic.add', {
  subjectId: subject.json.data.id,
  title: '极限的定义',
})
assert(topic.json.data.mastery === 4, 'a new topic starts at mastery 4')
await request('POST', '/life-planner/api/topic.mastery', {
  id: topic.json.data.id,
  mastery: 5,
  reviewAt: new Date(Date.now() - 1000).toISOString(),
})
const learning = await request('GET', '/life-planner/api/learning')
assert(learning.json.data.subjects.length >= 1, 'learning returns subjects')
const fetchedTopic = learning.json.data.topics.find((entry) => entry.id === topic.json.data.id)
assert(fetchedTopic && fetchedTopic.mastery === 5, 'mastery is persisted as a number')
assert(fetchedTopic && fetchedTopic.due === true, 'a past review time marks the topic due')

const scheduled = await request('POST', '/life-planner/api/topic.mastery', {
  id: topic.json.data.id,
  mastery: 10,
})
assert(scheduled.json.data.reviewAt === null, 'mastery 10 stops future reviews')
assert(Boolean(scheduled.json.data.masteredAt), 'mastery 10 records the mastered time')

const backToZero = await request('POST', '/life-planner/api/topic.mastery', {
  id: topic.json.data.id,
  mastery: 0,
})
assert(Boolean(backToZero.json.data.lockUntil), 'dropping to 0 starts a cooldown')
const zeroGap = (new Date(backToZero.json.data.reviewAt).getTime() - Date.now()) / 86400000
assert(zeroGap > 0 && zeroGap < 2, 'mastery 0 comes back the next day')

// --- start time and location ------------------------------------------------
const placed = await request('POST', '/life-planner/api/item.add', {
  kind: 'task',
  title: '去图书馆借书',
  startAt: new Date(Date.now() + 7200000).toISOString(),
  location: '图书馆三楼',
})
assert(placed.json.data.location === '图书馆三楼', 'a location is stored')
const placedSnap = await request('GET', '/life-planner/api/snapshot')
const placedItem = placedSnap.json.data.items.find((item) => item.id === placed.json.data.id)
assert(Boolean(placedItem.startAt), 'a start time is stored')
assert(placedItem.location === '图书馆三楼', 'the location comes back from the snapshot')

// --- preserve legacy plans; retire generation -------------------------------
const examSubject = await request('POST', '/life-planner/api/subject.add', { title: '线性代数' })
const examId = examSubject.json.data.id
const examTopic = await request('POST', '/life-planner/api/topic.add', { subjectId: examId, title: '矩阵' })
const oldMirror = (await request('POST', '/life-planner/api/item.add', { title: '矩阵 · 学习' })).json.data
const local = new Date()
if (local.getHours() < 4) local.setDate(local.getDate() - 1)
const todayKey = [local.getFullYear(), local.getMonth() + 1, local.getDate()].map((value) => String(value).padStart(2, '0')).join('-')
const legacyPlanDb = new DatabaseSync(join(home, 'life-planner', 'data.db'))
legacyPlanDb.prepare('INSERT INTO study_plan (id,date,subject_id,topic_id,title,kind,minutes,task_id,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
  .run('legacy-1', todayKey, examId, examTopic.json.data.id, '矩阵 · 学习', 'learn', 30, oldMirror.id, new Date().toISOString())
legacyPlanDb.close()
const retired = await request('POST', '/life-planner/api/plan.generate', { subjectId: examId })
assert(retired.status === 410 && !tools.has('study_plan_generate'), 'plan generation is retired in both entry points')
const legacyPlan = await request('GET', '/life-planner/api/learning')
assert(legacyPlan.json.data.plan.some((entry) => entry.id === 'legacy-1'), 'retiring generation keeps legacy plans')

// --- bookshelf --------------------------------------------------------------
const shelfUrl = await request('POST', '/life-planner/api/shelf.add', {
  kind: 'url',
  path: 'https://example.com/math',
  title: '数学参考',
  tags: ['数学'],
})
assert(shelfUrl.json.data.kind === 'url', 'a web page can be shelved')
assert(shelfUrl.json.data.fetchedAt === null, 'a new page is marked as not fetched yet')

const shelfDir = await request('POST', '/life-planner/api/shelf.add', {
  kind: 'dir',
  path: studySpace,
})
assert(
  shelfDir.json.data.listing.length === 0,
  'an empty directory scans without error',
)

const shelvedTagged = await request('POST', '/life-planner/api/shelf.tag', {
  id: shelfUrl.json.data.id,
  tags: ['数学', '题解'],
})
assert(shelvedTagged.json.data.tags.length === 2, 'a shelf item can be tagged')

const shelfList = await request('GET', '/life-planner/api/shelf')
assert(shelfList.json.data.length >= 2, 'the shelf lists its items')

const linkedPlan = await request('POST', '/life-planner/api/plan.materials', {
  planId: 'plan-demo',
  shelfIds: [shelfUrl.json.data.id],
})
assert(linkedPlan.json.data.shelfIds.length === 1, 'a plan can reference shelf materials')

const removed = await request('POST', '/life-planner/api/shelf.delete', { id: shelfDir.json.data.id })
assert(removed.json.data.deleted === true, 'a shelf item can be removed')

// --- mistakes ---------------------------------------------------------------
const mistake = await request('POST', '/life-planner/api/mistake.add', {
  question: '矩阵可逆的充要条件？',
  answer: '行列式不为零',
  reason: '混淆了秩与行列式',
  source: '线性代数课后题 3-5',
  tags: ['矩阵'],
})
assert(mistake.json.data.answer === '行列式不为零', 'a mistake keeps the correct answer')
assert(mistake.json.data.reason === '混淆了秩与行列式', 'a mistake records the reason')
const mistakeList = await request('GET', '/life-planner/api/mistakes')
assert(mistakeList.json.data.length >= 1, 'mistakes are listed')
const reviewed = await request('POST', '/life-planner/api/mistake.review', {
  id: mistake.json.data.id,
  days: 3,
})
assert(Boolean(reviewed.json.data.reviewAt), 'a mistake can be scheduled for review')
const removedMistake = await request('POST', '/life-planner/api/mistake.delete', { id: mistake.json.data.id })
assert(removedMistake.json.data.deleted === true, 'a mistake can be removed')

// --- finishing a plan entry -------------------------------------------------
const todayPlan = await request('POST', '/life-planner/api/plan.today', {})
assert(todayPlan.json.data.some((entry) => entry.id === 'legacy-1'), 'today still returns legacy plan entries')
const finished = await request('POST', '/life-planner/api/plan.done', { id: 'legacy-1' })
assert(Boolean(finished.json.data.doneAt), 'a legacy plan can still be completed')
assert(finished.json.data.mastery.mastery === 5, 'completing a legacy plan still raises topic mastery')

// --- a manual shelf edit locks automatic naming ----------------------------
const locked = await request('POST', '/life-planner/api/shelf.update', {
  id: shelfUrl.json.data.id,
  patch: { title: '我的数学参考', tags: ['人工'] },
})
assert(locked.json.data.manual === true, 'a manual edit locks the shelf entry')
const skipped = await request('POST', '/life-planner/api/shelf.tag', {
  id: shelfUrl.json.data.id,
  tags: ['自动'],
})
assert(skipped.json.data.skipped === true, 'automatic tagging is skipped once locked')

// --- study task registry ----------------------------------------------------
const registered = await request('POST', '/life-planner/api/studytask.register', {
  title: '背单词',
  workspacePath: studySpace,
  template: 'word-bank',
})
assert(registered.json.data.template === 'list', 'a study task stores the canonical list template')
assert(registered.json.data.workspacePath === studySpace, 'a study task records its workspace')
const sameSpace = await request('POST', '/life-planner/api/studytask.register', {
  title: '背单词（改名）',
  workspacePath: studySpace,
})
assert(sameSpace.json.data.id === registered.json.data.id, 'the same workspace updates instead of duplicating')
// One session owns one task even when the workspace path changes.
await mkdir(join(home, 'word-space-2'), { recursive: true })
const sameSession = await request('POST', '/life-planner/api/studytask.register', {
  title: '背单词（会话复用）',
  workspacePath: join(home, 'word-space-2'),
  sessionId: 'session-shared',
})
const sameSessionAgain = await request('POST', '/life-planner/api/studytask.register', {
  title: '背单词（会话复用2）',
  workspacePath: join(home, 'word-space-2'),
  sessionId: 'session-shared',
})
assert(sameSessionAgain.json.data.id === sameSession.json.data.id, 'one session keeps a single study task')
const badWorkspace = await request('POST', '/life-planner/api/studytask.register', {
  title: '坏路径',
  workspacePath: join(studySpace, 'missing-dir'),
})
assert(badWorkspace.status === 400, 'a missing workspace is rejected')
const withSummary = await request('POST', '/life-planner/api/studytask.summary', {
  id: registered.json.data.id,
  summary: { total: 1200, average: 4.2 },
})
assert(withSummary.json.data.summary.total === 1200, 'the summary is stored')
const taskList = await request('GET', '/life-planner/api/study-tasks')
assert(taskList.json.data.length >= 1, 'study tasks are listed')
const createFromPanel = (input) => request('POST', '/life-planner/api/studytask.create', input)
const blankRequest = {
  requestId: '11111111-2222-4333-8444-555555555555', title: '预备学习任务',
  template: 'tree', grading: 'strict', dailyNew: 3, dailyReview: 7,
  subjectId: subject.json.data.id, shelfIds: [shelfUrl.json.data.id], future: true,
}
const blankStudy = await createFromPanel(blankRequest)
const blankTask = blankStudy.json.data
assert(blankStudy.status === 200 && blankTask.state === 'todo' && blankTask.template === 'tree' &&
  blankTask.grading === 'strict' && blankTask.dailyNew === 3 && blankTask.dailyReview === 7 &&
  blankTask.subjectId === blankRequest.subjectId && blankTask.materials[0].id === blankRequest.shelfIds[0] &&
  readdirSync(blankTask.workspacePath).length === 0, 'study planning creates an empty workspace with all settings and its future status')
assert((await createFromPanel(blankRequest)).json.data.id === blankTask.id, 'retrying automatic workspace creation preserves the same task')
const attemptedOverwrite = await createFromPanel({ title: '不得覆盖', workspacePath: studySpace })
assert(attemptedOverwrite.status === 400 && (await request('GET', '/life-planner/api/study-tasks')).json.data
  .some((task) => task.id === registered.json.data.id && task.title === '背单词（改名）'),
  'the panel rejects a folder belonging to an existing task without re-registering it')
const badStart = await createFromPanel({ title: '不可保留的失败任务', future: true, startAt: new Date(Date.now() - 60000).toISOString() })
assert(badStart.status === 400 && readdirSync(join(home, 'life-planner-workspaces')).length === 1 &&
  !(await request('GET', '/life-planner/api/study-tasks')).json.data.some((task) => task.title === '不可保留的失败任务'),
  'an invalid schedule rolls back the task, settings and newly made folder')
events.get('agent/created')({ agent: { session: { id: 'attach-blank-task', preset: 'study-teach', cwd: blankTask.workspacePath } } })
const afterBinding = (await request('GET', '/life-planner/api/study-tasks')).json.data.find((task) => task.id === blankTask.id)
assert(afterBinding.sessionId === 'attach-blank-task' && afterBinding.grading === 'strict' &&
  afterBinding.dailyNew === 3 && afterBinding.materials[0].id === blankRequest.shelfIds[0],
  'opening the existing empty workspace binds the learning session without replacing panel settings')

// --- only visible study conversations accumulate time -----------------------
const beat = (sessionId, tracker, active, at) =>
  request('POST', '/life-planner/api/habit.beat', { sessionId, tracker, active, at })
const beatTime = Date.now() - 45000
assert((await beat('ordinary', 'ordinary', true, new Date(beatTime).toISOString())).status === 403,
  'ordinary conversations are excluded from habit tracking')
await beat('study-active', 'test', true, new Date(beatTime).toISOString())
await beat('study-active', 'test', true, new Date(beatTime + 20000).toISOString())
await beat('study-active', 'other', true, new Date(beatTime + 25000).toISOString())
await beat('study-active', 'test', false, new Date(beatTime + 30000).toISOString())
const habits = (await request('GET', '/life-planner/api/habits')).json.data
assert(habits.sessions[0].seconds === 30 && habits.sessions.length === 1, 'focused session time is charged once, including its last partial interval')
assert(!('legacyDays' in habits), 'the habit panel omits legacy panel-timing statistics')
const dormant = await request('GET', '/life-planner/api/session?sessionId=study-dormant')
assert(dormant.json.data.studyTracking && !dormant.json.data.studyTrackingPending, 'study mode is recognized while its agent is dormant')
assert((await request('GET', '/life-planner/api/session?sessionId=not-loaded')).json.data.studyTrackingPending,
  'the client can recheck classification when the host has not loaded the session yet')
const activityBoundary = new Date(2026, 10, 27, 4).getTime()
const spanReport = (spans) => request('POST', '/life-planner/api/habit.beat', {
  sessionId: 'study-dormant', spans, at: new Date(activityBoundary + 60000).toISOString(),
})
const overnightActivity = { from: activityBoundary - 1250, to: activityBoundary + 3250 }
assert((await spanReport([overnightActivity])).json.data.recorded, 'a span carries its actual time even when received after a long delay')
assert(!(await spanReport([overnightActivity])).json.data.recorded, 'retrying the same span is idempotent')
await spanReport([{ from: activityBoundary + 2500, to: activityBoundary + 10250 }, { from: activityBoundary + 12000, to: activityBoundary + 13250 }])
const activityDb = new DatabaseSync(dbPath, { readOnly: true })
const activityRows = activityDb.prepare('SELECT day,hour,seconds,segments FROM study_activity WHERE session_id=? ORDER BY day,hour').all('study-dormant')
activityDb.close()
assert(activityRows.length === 2 && activityRows[0].day === '2026-11-26' && activityRows[0].hour === 3 &&
  activityRows[0].seconds === 1.25 && activityRows[1].day === '2026-11-27' && activityRows[1].hour === 4 &&
  activityRows[1].seconds === 11.5 && activityRows[1].segments === 1,
  'overlaps count once, separate visits create a segment, and the 04:00 cutoff preserves fractional seconds')
const localTip = await request('GET', '/life-planner/api/tip')
assert(localTip.json.data.source === 'local' && localTip.json.data.day === todayKey, 'offline advice uses the study day and does not call a model')
const regionTip = await request('POST', '/life-planner/api/tip.settings', { region: '上海', automatic: false })
assert(regionTip.json.data.regionPreference === '上海' && regionTip.json.data.automatic === false, 'daily advice settings preserve the city override')
const refreshTip = () => request('POST', '/life-planner/api/study-profile.refresh-advice', {})
assert((await refreshTip()).json.data.refreshStatus === 'local', 'manual refresh reports when only local advice is available')
let requestsToModel = 0
adviceProvider = {
  listProviders: () => [{ id: 'deepseek-official' }],
  async *stream() {
    requestsToModel++
    await new Promise((resolve) => setTimeout(resolve, 20))
    yield { type: 'text-delta', delta: '模拟的 DeepSeek 建议' }
  },
}
const simultaneous = await Promise.all([refreshTip(), refreshTip()])
assert(requestsToModel === 1 && simultaneous.every(({ json }) => json.data.refreshStatus === 'deepseek' &&
  json.data.text === '模拟的 DeepSeek 建议' && json.data.automatic === false),
  'manual refresh calls the model with the automatic switch off and shares concurrent requests')
adviceProvider.stream = async function* () { yield { type: 'error' } }
const failedRefresh = (await refreshTip()).json.data
assert(failedRefresh.refreshStatus === 'failed' && failedRefresh.text === simultaneous[0].json.data.text &&
  failedRefresh.createdAt === simultaneous[0].json.data.createdAt, 'a model error preserves the previous successful advice')
adviceProvider = undefined
assert((await refreshTip()).json.data.refreshStatus === 'unchanged', 'an unavailable model leaves existing model advice in place')
await request('POST', '/life-planner/api/tip.settings', { automatic: true })
const stoppedAutomatic = (await request('POST', '/life-planner/api/tip.settings', { automatic: false })).json.data
assert(stoppedAutomatic.text === failedRefresh.text && !stoppedAutomatic.automatic,
  'turning off automatic generation preserves the previous manual advice')

const updatedTask = await request('POST', '/life-planner/api/studytask.update', {
  id: registered.json.data.id,
  patch: { title: '背单词（改）' },
})
assert(updatedTask.json.data.title === '背单词（改）', 'a study task can be renamed')
const withMaterials = await request('POST', '/life-planner/api/studytask.materials', {
  id: registered.json.data.id,
  shelfIds: [shelfUrl.json.data.id],
})
assert(withMaterials.json.data.shelfIds.length === 1, 'a study task can attach shelf materials')
const listedTasks = await request('GET', '/life-planner/api/study-tasks')
const listedOne = listedTasks.json.data.find((entry) => entry.id === registered.json.data.id)
assert(Boolean(listedOne && listedOne.materials.length === 1), 'materials come back with the task')

// --- importing a shelf item copies only when it lives outside the workspace --
const earlyWorkspace = registered.json.data.workspacePath
const earlyTaskId = registered.json.data.id
const insideShelfDir = join(earlyWorkspace, 'inside-notes')
await mkdir(insideShelfDir, { recursive: true })
await (await import('node:fs/promises')).writeFile(join(insideShelfDir, 'note.txt'), 'hi')
const insideShelf = await request('POST', '/life-planner/api/shelf.add', { kind: 'dir', path: insideShelfDir })
const insideImport = await call('study_import_material', {
  shelfId: insideShelf.json.data.id,
  taskId: earlyTaskId,
})
assert(insideImport.copied === false, 'a folder already inside the workspace is referenced, not copied')
const outsideDir = join(home, 'outside-notes')
await mkdir(outsideDir, { recursive: true })
await (await import('node:fs/promises')).writeFile(join(outsideDir, 'note.txt'), 'hi')
const outsideShelf = await request('POST', '/life-planner/api/shelf.add', { kind: 'dir', path: outsideDir })
const outsideImport = await call('study_import_material', {
  shelfId: outsideShelf.json.data.id,
  taskId: earlyTaskId,
})
assert(outsideImport.copied === true, 'an outside folder is copied into learning/materials')
const sameNameDir = join(home, 'another-edition', 'outside-notes')
await mkdir(sameNameDir, { recursive: true })
const { writeFile: writeFixtureFile, readFile: readFixtureFile } = await import('node:fs/promises')
await writeFixtureFile(join(sameNameDir, 'note.txt'), 'second edition')
const sameNameShelf = (await request('POST', '/life-planner/api/shelf.add', { kind: 'dir', path: sameNameDir })).json.data
const secondImport = await call('study_import_material', { shelfId: sameNameShelf.id, taskId: earlyTaskId })
assert(secondImport.relative !== outsideImport.relative &&
  await readFixtureFile(join(outsideImport.target, 'note.txt'), 'utf8') === 'hi' &&
  await readFixtureFile(join(secondImport.target, 'note.txt'), 'utf8') === 'second edition',
  'same-name editions keep distinct copies in the learning workspace')


console.log('\nsmoke test passed')
const shelfFirst = await request('POST', '/life-planner/api/shelf.add', {
  kind: 'url',
  path: 'https://example.com/demo',
  title: '示例资料',
})
const shelfTwin = await request('POST', '/life-planner/api/shelf.add', {
  kind: 'url',
  path: 'https://example.com/demo/',
  title: '示例资料（重复）',
})
assert(shelfTwin.json.data.id === shelfFirst.json.data.id, 'the same shelf target is reused')
assert(shelfTwin.json.data.deduped === true, 'reuse is reported to the caller')

// --- shelf kind is detected when omitted ------------------------------------
const autoDir = await request('POST', '/life-planner/api/shelf.add', { path: process.cwd() })
assert(autoDir.json.data.kind === 'dir', 'a directory path is detected automatically')
const autoUrl = await request('POST', '/life-planner/api/shelf.add', { path: 'https://example.com/auto' })
assert(autoUrl.json.data.kind === 'url', 'a URL is detected automatically')

// --- a subject may have no exam ---------------------------------------------
const noExam = await request('POST', '/life-planner/api/subject.update', {
  id: subject.json.data.id,
  patch: { examDate: '' },
})
assert(noExam.json.data.examDate === null, 'a subject can be saved without an exam date')

// --- mistakes remember their study task -------------------------------------
const filedMistake = await request('POST', '/life-planner/api/mistake.add', {
  question: 'adhesion',
  answer: '黏附',
  taskId: registered.json.data.id,
  itemId: 'wb-001',
})
assert(filedMistake.json.data.taskId === registered.json.data.id, 'a mistake records its task id')
const mistakesAfter = await request('GET', '/life-planner/api/mistakes')
const filedRow = mistakesAfter.json.data.find((row) => row.id === filedMistake.json.data.id)
assert(Boolean(filedRow && filedRow.taskId === registered.json.data.id), 'the list returns the task id')
assert(Boolean(filedRow && filedRow.createdAt), 'the list returns the creation time for date filters')

// --- the daily tip is generated once per study day --------------------------
const tipFirst = await request('GET', '/life-planner/api/tip')
assert(typeof tipFirst.json.data.text === 'string' && tipFirst.json.data.text.length > 0, 'a tip is produced')
const tipSecond = await request('GET', '/life-planner/api/tip')
assert(tipSecond.json.data.day === tipFirst.json.data.day, 'the tip is keyed by study day')
assert(tipSecond.json.data.cached === true, 'the second read reuses the stored tip')

// --- the daily goal is configurable ----------------------------------------
const targetSet = await request('POST', '/life-planner/api/studytask.target', {
  id: registered.json.data.id,
  dailyTarget: 12,
})
assert(targetSet.json.data.dailyTarget === 12, 'the daily target is stored')
const tasksWithGoal = await request('GET', '/life-planner/api/study-tasks')
const goalRow = tasksWithGoal.json.data.find((row) => row.id === registered.json.data.id)
assert(Boolean(goalRow && goalRow.targetToday === 12), 'the task exposes today’s goal')
assert(Boolean(goalRow && goalRow.answeredToday === 0), 'the task exposes today’s progress')

// --- the tree node is a reference owned by the study task -------------------
const linkedItemId = registered.json.data.itemId
assert(Boolean(linkedItemId), 'registering a study task creates a mirrored node')
const blockedComplete = await request('POST', '/life-planner/api/item.complete', { id: linkedItemId, done: true })
assert(blockedComplete.json.ok === false, 'a study-linked node cannot be completed manually')
await request('POST', '/life-planner/api/studytask.delete', { id: registered.json.data.id })
const afterUnlink = await request('GET', '/life-planner/api/snapshot')
assert(
  !afterUnlink.json.data.items.some((item) => item.id === linkedItemId),
  'deleting the study task removes its mirrored node',
)

// --- backgrounds live in the plugin data directory --------------------------
const bgPng =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const bgSet = await request('POST', '/life-planner/api/background.set', { area: 'planning', dataUrl: bgPng })
assert(String(bgSet.json.data.path).includes('backgrounds'), 'the image is stored in the backgrounds folder')
const bgInfo = await request('GET', '/life-planner/api/background.info')
assert(Boolean(bgInfo.json.data?.planning), `background info exposes the planning image: ${bgInfo.json.error || bgInfo.status}`)
assert(Boolean(bgInfo.json.data.default), 'background info exposes the bundled default image')
const legacyAsset = bgInfo.json.data.assets.planning
assert(legacyAsset?.includes('asset=') && (await request('GET', legacyAsset)).status === 200,
  'existing background files get an immutable reference for the default preset')
const uploaded = (await request('POST', '/life-planner/api/background.set', {
  area: 'planning', forPreset: true, dataUrl: 'data:image/png;base64,' + Buffer.from('skin sample').toString('base64'),
})).json.data.url
assert(uploaded !== legacyAsset && /immutable/.test((await request('GET', uploaded)).headers['cache-control']),
  'a preset upload has its own immutable image reference')
assert((await request('GET', '/life-planner/api/background?asset=..%2Fdata.db')).status === 404,
  'a background reference cannot address other files')
const bgDefault = await request('GET', '/life-planner/api/background?area=default&v=1')
assert(bgDefault.status === 200, 'the bundled default background is served')
const bgVersioned = await request('GET', '/life-planner/api/background?area=planning&v=1')
assert(/immutable/.test(String(bgVersioned.headers['cache-control'])), 'a versioned background is cacheable')
const bgPlain = await request('GET', '/life-planner/api/background?area=planning')
assert(/no-store/.test(String(bgPlain.headers['cache-control'])), 'an unversioned background is not cached')
const bgBadArea = await request('POST', '/life-planner/api/background.set', { area: '../escape', dataUrl: bgPng })
assert(bgBadArea.status === 400, 'an unknown background area is rejected')
await request('POST', '/life-planner/api/background.clear', { area: 'planning' })
const bgAfter = await request('GET', '/life-planner/api/background.info')
assert(bgAfter.json.data.planning === null, 'clearing removes the stored background')
assert((await request('GET', legacyAsset)).status === 200 && (await request('GET', uploaded)).status === 200,
  'changing legacy files cannot break background references already saved by a skin')

// --- weekly study time targets ---------------------------------------------
// --- appearance lives on the host -------------------------------------------
const uiEmpty = await request('GET', '/life-planner/api/ui')
assert(uiEmpty.json.ok && uiEmpty.json.data.appearance === null, 'a fresh install has no stored appearance')
await request('POST', '/life-planner/api/ui.save', {
  appearance: { font: { base: 15 }, background: { planning: { mode: 'color', color: '#101010' } } },
})
const uiSaved = await request('GET', '/life-planner/api/ui')
assert(uiSaved.json.data.appearance.font.base === 15, 'the stored appearance comes back')
assert(uiSaved.json.data.appearance.background.planning.mode === 'color', 'the background mode is stored too')
const defaultLayers = { planning: { mode: 'image', imageUrl: legacyAsset } }
const clawdLayers = { planning: { mode: 'image', imageUrl: uploaded }, study: { mode: 'none' } }
await request('POST', '/life-planner/api/ui.save', { skinBackgrounds: { 'builtin:default': defaultLayers } })
await request('POST', '/life-planner/api/ui.save', {
  activeSkin: 'clawd', skinChoice: 'builtin:clawd', skinBackgrounds: { 'builtin:clawd': clawdLayers },
})
const styled = (await request('GET', '/life-planner/api/ui')).json.data
assert(styled.activeSkin === 'clawd' && styled.appearance.font.base === 15 &&
  styled.appearance.background.planning.color === '#101010', 'the active skin is saved separately from the existing appearance')
assert(styled.skinChoice === 'builtin:clawd' &&
  styled.skinBackgrounds['builtin:default'].planning.imageUrl === legacyAsset &&
  styled.skinBackgrounds['builtin:clawd'].planning.imageUrl === uploaded,
  'changing Clawd keeps the background assigned to the Default preset')
assert((await request('POST', '/life-planner/api/ui.save', { activeSkin: {} })).status === 400,
  'an invalid skin id is refused')
await request('POST', '/life-planner/api/ui.save', { activeSkin: 'default' })
assert((await request('GET', '/life-planner/api/ui')).json.data.activeSkin === 'default',
  'switching back to the default skin persists too')
const clawdProfile = { skin: 'clawd', appearance: { font: { base: 18 }, surface: 0.42, background: clawdLayers } }
const defaultProfile = { skin: 'default', appearance: { font: { base: 16 }, surface: 0.15, background: defaultLayers } }
await request('POST', '/life-planner/api/ui.save', { skinProfiles: { 'builtin:default': defaultProfile } })
await request('POST', '/life-planner/api/ui.save', {
  activeSkin: 'clawd', skinChoice: 'user:Copy', skinProfiles: { 'builtin:clawd': clawdProfile, 'user:Copy': clawdProfile },
})
const savedProfiles = (await request('GET', '/life-planner/api/ui')).json.data
assert(savedProfiles.skinChoice === 'user:Copy' && savedProfiles.skinProfiles['user:Copy'].appearance.surface === 0.42 &&
  savedProfiles.skinProfiles['builtin:default'].appearance.font.base === 16, 'each complete profile persists alongside the active choice')
assert((await request('POST', '/life-planner/api/ui.save', {
  skinChoice: 'builtin:default', skinProfiles: { 'builtin:clawd': null },
})).status === 400, 'a built-in preset cannot be deleted')
assert((await request('GET', '/life-planner/api/ui')).json.data.skinChoice === 'user:Copy',
  'a rejected profile change leaves the active choice intact')
await request('POST', '/life-planner/api/ui.save', { skinChoice: 'builtin:clawd', skinProfiles: { 'user:Copy': null } })
assert((await request('GET', '/life-planner/api/ui')).json.data.skinProfiles['user:Copy'] === null, 'custom skin removal persists')

const weekFirst = await request('GET', '/life-planner/api/study-time')
assert(weekFirst.json.data.days.length === 7, 'a week always has seven days')
const plannedDay = weekFirst.json.data.days[0].day
const weekSet = await request('POST', '/life-planner/api/study-time.set', {
  entries: [{ day: plannedDay, minutes: 45 }],
})
assert(weekSet.json.data.days[0].planned === 45, 'a planned day stores its minutes')
const weekRead = await request('GET', '/life-planner/api/study-time')
assert(weekRead.json.data.days[0].planned === 45, 'the plan reads back')
await request('POST', '/life-planner/api/study-time.set', { entries: [{ day: plannedDay, minutes: null }] })
const weekCleared = await request('GET', '/life-planner/api/study-time')
assert(weekCleared.json.data.days[0].planned === null, 'clearing a day removes its plan')

// --- deleting from the library never touches the tasks ----------------------
const tagSeedItem = await request('POST', '/life-planner/api/item.add', {
  kind: 'task',
  title: '带标签的任务',
  tags: ['复习', '重点'],
})
assert(tagSeedItem.json.data.tags.includes('复习'), 'the task keeps its tags')
await request('POST', '/life-planner/api/settings.save', { patch: { tags: [] } })
const clearedSettings = await request('GET', '/life-planner/api/settings')
assert(
  Array.isArray(clearedSettings.json.data.tags) && clearedSettings.json.data.tags.length === 0,
  'an emptied library stays empty instead of re-seeding',
)
const stillTagged = (await request('GET', '/life-planner/api/snapshot')).json.data.items.find(
  (item) => item.id === tagSeedItem.json.data.id,
)
assert(stillTagged.tags.includes('复习'), 'removing a tag from the library keeps it on the task')

// --- category derives at creation, then stays with the task ------------------
const categoryRoot = await request('POST', '/life-planner/api/item.add', { title: '学习' })
const derived = await request('POST', '/life-planner/api/item.add', {
  title: '子任务',
  parentId: categoryRoot.json.data.id,
})
assert(derived.json.data.taskType === '学习', 'a new task takes its category from the top node')
const otherRoot = await request('POST', '/life-planner/api/item.add', { title: '工作' })
const movedTask = await request('POST', '/life-planner/api/item.update', {
  id: derived.json.data.id,
  patch: { parentId: otherRoot.json.data.id },
})
assert(movedTask.json.data.taskType === '学习', 'moving a task keeps its category')
const recolored = await request('POST', '/life-planner/api/item.update', {
  id: derived.json.data.id,
  patch: { taskType: '工作' },
})
assert(recolored.json.data.taskType === '工作', 'the category can be changed explicitly')

// --- knowledge base: new vs review split, learned flag, zero-lock ------------
const learnSpace = join(home, 'learn-space')
await mkdir(join(learnSpace, 'learning'), { recursive: true })
const { DatabaseSync: LearnDb } = await import('node:sqlite')
const knowledge = new LearnDb(join(learnSpace, 'learning', 'knowledge.db'))
const nowStamp = new Date().toISOString()
knowledge.exec(`
  CREATE TABLE cards (
    id TEXT PRIMARY KEY,
    front TEXT NOT NULL,
    back TEXT NOT NULL,
    extra TEXT DEFAULT '',
    proficiency INTEGER NOT NULL DEFAULT 4,
    learned INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT
  );
`)
const insertCard = knowledge.prepare(
  'INSERT INTO cards (id, front, back, proficiency, learned, created_at, updated_at) VALUES (?,?,?,?,?,?,?)',
)
insertCard.run('new-1', '新词', 'new word', 4, 0, nowStamp, nowStamp)
insertCard.run('review-1', '旧词', 'old word', 2, 1, nowStamp, nowStamp)
insertCard.run('zero-1', '零分词', 'zero word', 0, 1, nowStamp, nowStamp)
knowledge.close()

const learnTask = await call('study_register_task', {
  title: '知识库任务',
  workspacePath: learnSpace,
  template: 'word-bank',
  dailyNew: 2,
  dailyReview: 3,
})
assert(learnTask.dailyNew === 2 && learnTask.dailyReview === 3, 'registration stores the split daily targets')
const learnTasks = (await request('GET', '/life-planner/api/study-tasks')).json.data
const learnRow = learnTasks.find((entry) => entry.id === learnTask.id)
assert(learnRow && learnRow.targetNew === 2 && learnRow.targetReview === 3, 'the split targets reach the page')

const progressBefore = await call('study_progress', { taskId: learnTask.id, days: 7 })
assert(progressBefore.history.length === 7, 'study_progress returns one row per day')
assert(progressBefore.history.every((entry, index) => index === 0 || progressBefore.history[index - 1].day < entry.day),
  'history is ordered oldest to newest')
assert(progressBefore.trackedDays === 1 && progressBefore.history.slice(0, -1).every((entry) => !entry.tracked),
  'days before task registration do not count as failures')

await request('POST', '/life-planner/api/settings.save', { patch: { gradingDefault: 'custom:+-0--', gradingPrompt: 'never' } })
await request('POST', '/life-planner/api/studytask.update', { id: learnTask.id, patch: { grading: 'inherit' } })
const policyProbe = await call('study_next_questions', { taskId: learnTask.id, count: 1 })
assert(policyProbe.grading === 'custom:+-0--' && !policyProbe.confirmGrading, 'inherited custom policy and disabled prompt reach the native tool')
await request('POST', '/life-planner/api/settings.save', { patch: { gradingDefault: 'neutral', gradingPrompt: 'first' } })
const quiz = await call('study_next_questions', { taskId: learnTask.id, count: 5 })
const newItem = quiz.questions.find((entry) => entry.itemId === 'new-1')
const zeroItem = quiz.questions.find((entry) => entry.itemId === 'zero-1')
assert(Boolean(newItem && newItem.isNew), 'an unlearned entry is offered as new content')
assert(Boolean(zeroItem), 'a zero-proficiency entry is still asked every day')

assert(quiz.confirmGrading && quiz.resetsAt === '04:00' && !('answer' in newItem) && !('extra' in newItem),
  'native question withholds reference, includes study boundary and confirmation')
const nativeAttempt = { taskId: learnTask.id, itemId: newItem.itemId, answerId: newItem.answerId }
await call('study_answer', { ...nativeAttempt, action: 'confirm' })
const submittedReference = await call('study_answer', { ...nativeAttempt, action: 'submit', response: 'fixture answer' })
const resumedQuiz = await call('study_next_questions', { taskId: learnTask.id, count: 1 })
assert(submittedReference.answer && !resumedQuiz.confirmGrading && resumedQuiz.questions[0].answerId === newItem.answerId &&
  resumedQuiz.questions[0].hasResponse && !('answer' in resumedQuiz.questions[0]), 'native clients recover the same pending submission without a spoiler')
const zeroAnswer = await call('study_answer', { taskId: learnTask.id, itemId: 'zero-1', correct: true })
assert(zeroAnswer.locked === true, 'a zero-proficiency entry reports the three-day scoring lock')
const zeroDb = new LearnDb(join(learnSpace, 'learning', 'knowledge.db'), { readOnly: true })
const zeroRow = zeroDb.prepare('SELECT proficiency, learned FROM cards WHERE id=?').get('zero-1')
zeroDb.close()
assert(Number(zeroRow.proficiency) === 0, 'a locked correct answer does not raise the score')
assert(Number(zeroRow.learned) === 1, 'answering marks the entry as learned')

const newAnswer = await call('study_answer', { ...nativeAttempt, action: 'grade', verdict: 'correct' })
assert(newAnswer.isNew === true && newAnswer.locked !== true, 'a new entry scores normally on first answer')
const afterDb = new LearnDb(join(learnSpace, 'learning', 'knowledge.db'), { readOnly: true })
const afterRow = afterDb.prepare('SELECT proficiency, learned FROM cards WHERE id=?').get('new-1')
afterDb.close()
assert(Number(afterRow.proficiency) === 5 && Number(afterRow.learned) === 1, 'the new entry is learned after the first answer')

// --- tree integrity: a node can never become its own descendant -------------
const cycleRoot = await call('item_add', { title: '环测试根', kind: 'task' })
const cycleChild = await call('item_add', { title: '环测试子', parentId: cycleRoot.id })
const selfParent = await request('POST', '/life-planner/api/item.update', {
  id: cycleRoot.id,
  patch: { parentId: cycleRoot.id },
})
assert(selfParent.status === 400, `a node cannot be its own parent (got ${selfParent.status}: ${JSON.stringify(selfParent.json)})`)
const intoChild = await request('POST', '/life-planner/api/item.update', {
  id: cycleRoot.id,
  patch: { parentId: cycleChild.id },
})
assert(intoChild.status === 400, 'a node cannot move under its own child')
const stillAlive = await request('GET', '/life-planner/api/snapshot')
assert(stillAlive.status === 200, 'the tree still renders after a rejected move')

// --- plan completion runs in a single transaction ---------------------------
const cycleSubject = await call('study_add_subject', { title: '事务测试科目' })
const cycleTopic = await call('study_add_topic', { subjectId: cycleSubject.id, title: '事务测试知识点' })
const planSeed = new DatabaseSync(dbPath)
planSeed
  .prepare(
    'INSERT INTO study_plan (id, subject_id, topic_id, date, kind, minutes, done_at, created_at) VALUES (?,?,?,?,?,?,?,?)',
  )
  .run('plan-tx-test', cycleSubject.id, cycleTopic.id, '2026-11-15', 'review', 15, null, new Date().toISOString())
planSeed.close()
const completed = await request('POST', '/life-planner/api/plan.done', { id: 'plan-tx-test' })
assert(completed.status === 200, 'completing a plan row with a topic works in one transaction')
const doneRow = new DatabaseSync(dbPath)
const donePlanRow = doneRow.prepare('SELECT done_at FROM study_plan WHERE id=?').get('plan-tx-test')
doneRow.close()
assert(Boolean(donePlanRow && donePlanRow.done_at), 'the plan row is actually marked done')

// --- study targets: zero is a legal half, counts never exceed the batch ----
const zeroTarget = await request('POST', '/life-planner/api/studytask.target', {
  id: learnTask.id,
  dailyNew: 0,
  dailyReview: 10,
})
assert(zeroTarget.json.data.dailyNew === 0, 'a zero new target is stored, not replaced by the default')
const overAsk = await call('study_next_questions', {
  taskId: learnTask.id,
  count: 5,
  newCount: 20,
  reviewCount: 20,
})
assert(overAsk.questions.length <= 5, 'explicit pool counts never exceed the batch size')

// --- an exhausted knowledge base closes the day instead of returning empty --
await request('POST', '/life-planner/api/studytask.target', { id: learnTask.id, dailyNew: 0, dailyReview: 0 })
const emptySpace = join(home, 'empty-space')
await mkdir(join(emptySpace, 'learning'), { recursive: true })
const emptyDb = new LearnDb(join(emptySpace, 'learning', 'knowledge.db'))
emptyDb.exec(`
  CREATE TABLE cards (
    id TEXT PRIMARY KEY, front TEXT NOT NULL, back TEXT NOT NULL, extra TEXT DEFAULT '',
    proficiency INTEGER NOT NULL DEFAULT 4, learned INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL, updated_at TEXT
  );
  INSERT INTO cards (id, front, back, proficiency, learned, created_at) VALUES ('done-1', 'a', 'b', 10, 1, '2026-01-01');
`)
emptyDb.close()
const emptyTask = await call('study_register_task', {
  title: '空库任务',
  workspacePath: emptySpace,
  template: 'word-bank',
})
const emptyAsk = await call('study_next_questions', { taskId: emptyTask.id, count: 5 })
const masteredPick = await call('study_next_questions', { taskId: emptyTask.id, itemIds: ['done-1'] })
assert(masteredPick.questions.length === 0, 'a focused round also excludes mastered items')
assert(emptyAsk.questions.length === 0 && emptyAsk.poolNew === 0, 'an exhausted pool returns no questions')
assert(emptyAsk.finishedToday === true, 'an exhausted pool closes the day automatically')

// --- leftover fixes: rename sync, input validation, temp script cleanup -----
const renameTarget = await call('study_register_task', {
  title: '改名前',
  workspacePath: learnSpace,
  template: 'word-bank',
})
await request('POST', '/life-planner/api/studytask.update', {
  id: renameTarget.id,
  patch: { title: '改名后' },
})
const renamedSnapshot = await request('GET', '/life-planner/api/snapshot')
const renamedNode = renamedSnapshot.json.data.items.find((item) => item.id === renameTarget.itemId)
assert(Boolean(renamedNode && renamedNode.title === '改名后'), 'renaming a study task syncs its mirrored node title')

const badExam = await request('POST', '/life-planner/api/subject.add', { title: '坏日期科目', examDate: 'not-a-date' })
assert(badExam.status === 400, 'an invalid exam date is rejected')
const badSubject = await call('study_add_topic', { subjectId: 'subject-missing', title: '孤儿知识点' }).catch(
  (error) => error,
)
assert(badSubject instanceof Error, 'a topic cannot be attached to a missing subject')

const cleanupTask = await call('study_register_task', {
  title: '临时脚本任务',
  workspacePath: learnSpace,
  template: 'word-bank',
})
const runInfo = await call('study_run_program', {
  taskId: cleanupTask.id,
  code: "import { writeFileSync } from 'node:fs'\nwriteFileSync('learning/.run-check.txt', 'ok')\nconsole.log('done')\n",
})
// The DSH sandbox blocks piped child stdio (EPERM), so assert the run itself
// only when this environment can actually spawn one.
const sandboxed = /EPERM/.test(runInfo.error || '')
if (!sandboxed) assert(runInfo.exitCode === 0, `a program runs inside the workspace (${runInfo.error || runInfo.stderr})`)
const leftover = readdirSync(join(learnSpace, 'learning', '.run')).filter((name) => name.endsWith('.mjs'))
assert(leftover.length === 0, 'the temporary program file is removed after the run')

// --- a very large shelf directory reports that its listing was cut ----------
const bigDir = join(home, 'big-shelf')
await mkdir(bigDir, { recursive: true })
for (let index = 0; index < 805; index += 1) {
  await (await import('node:fs/promises')).writeFile(join(bigDir, `f${String(index).padStart(4, '0')}.txt`), 'x')
}
const bigShelf = await request('POST', '/life-planner/api/shelf.add', { kind: 'dir', path: bigDir })
assert(bigShelf.json.data.listing.length === 800, 'the listing keeps the first 800 entries')
assert(bigShelf.json.data.truncated === true, 'a truncated listing is flagged')
const bigListed = (await request('GET', '/life-planner/api/shelf')).json.data.find((row) => row.path === bigDir)
assert(bigListed && bigListed.truncated === true, 'the flag survives the shelf list round-trip')

// --- question-bank template: questions are the items, points follow answers ---
const bankTemplate = await call('study_template', { name: 'bank' })
assert(bankTemplate.name === 'bank', 'templates accept their canonical names')
const legacyTemplate = await call('study_template', { name: 'word-bank' })
assert(legacyTemplate.name === 'list', 'legacy template ids are accepted as aliases')
const treeTask = await call('study_register_task', {
  title: '????',
  workspacePath: learnSpace,
  template: 'outline',
})
assert(treeTask.template === 'tree', 'a legacy template id is normalised on registration')
assert(String(bankTemplate.content || '').includes('question_points'), 'the outline-bank template ships its schema')
const bankSpace = join(home, 'bank-space')
await mkdir(join(bankSpace, 'learning'), { recursive: true })
const bankDb = new LearnDb(join(bankSpace, 'learning', 'knowledge.db'))
bankDb.exec(`
  CREATE TABLE chapters (id TEXT PRIMARY KEY, title TEXT NOT NULL, ord INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE points (
    id TEXT PRIMARY KEY, chapter_id TEXT, title TEXT NOT NULL, detail TEXT DEFAULT '',
    proficiency INTEGER NOT NULL DEFAULT 4, learned INTEGER NOT NULL DEFAULT 0,
    source TEXT DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT
  );
  CREATE TABLE questions (
    id TEXT PRIMARY KEY, prompt TEXT NOT NULL, answer TEXT NOT NULL,
    options TEXT NOT NULL DEFAULT '[]', explanation TEXT DEFAULT '', kind TEXT DEFAULT 'short',
    difficulty INTEGER NOT NULL DEFAULT 3, proficiency INTEGER NOT NULL DEFAULT 4,
    learned INTEGER NOT NULL DEFAULT 0, source TEXT DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT
  );
  CREATE TABLE question_points (
    question_id TEXT NOT NULL, point_id TEXT NOT NULL, weight REAL NOT NULL DEFAULT 1,
    PRIMARY KEY (question_id, point_id)
  );
`)
const bankStamp = new Date().toISOString()
bankDb.prepare('INSERT INTO points (id,title,proficiency,learned,created_at) VALUES (?,?,?,?,?)').run('p1', '心电图', 3, 1, bankStamp)
bankDb.prepare('INSERT INTO points (id,title,proficiency,learned,created_at) VALUES (?,?,?,?,?)').run('p2', '电解质', 2, 1, bankStamp)
bankDb
  .prepare(
    'INSERT INTO questions (id,prompt,answer,options,explanation,kind,proficiency,learned,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
  )
  .run('q1', '室颤的首选处理是？', '电除颤', '["电除颤","利多卡因","补钾","观察","转运"]', '室颤首选电除颤', 'choice', 4, 0, bankStamp)
bankDb
  .prepare(
    'INSERT INTO questions (id,prompt,answer,options,explanation,kind,proficiency,learned,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
  )
  .run('q2', '低钾血症的心电图表现？', 'U波', '[]', '低钾出现 U 波', 'short', 6, 1, bankStamp)
bankDb
  .prepare(
    'INSERT INTO questions (id,prompt,answer,options,explanation,kind,proficiency,learned,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
  )
  .run('q3', '???????', '3.5-5.5', '[]', '???', 'short', 7, 1, bankStamp)
bankDb.prepare('INSERT INTO question_points (question_id,point_id,weight) VALUES (?,?,?)').run('q1', 'p2', 1)
bankDb.prepare('INSERT INTO question_points (question_id,point_id,weight) VALUES (?,?,?)').run('q3', 'p1', 1)
bankDb.prepare('INSERT INTO question_points (question_id,point_id,weight) VALUES (?,?,?)').run('q2', 'p2', 0.8)
bankDb.prepare('INSERT INTO points (id,title,created_at) VALUES (?,?,?)').run('q1', '与题目同编号的知识点', bankStamp)
bankDb.close()

const bankTask = await call('study_register_task', {
  title: '题库任务',
  workspacePath: bankSpace,
  template: 'outline-bank',
  dailyNew: 1,
  dailyReview: 1,
})
assert(bankTask.template === 'bank', 'the question-bank template is stored under its canonical name')
const bankQuiz = await call('study_next_questions', { taskId: bankTask.id, count: 5, newCount: 1, reviewCount: 2 })
const focusedQuiz = await call('study_next_questions', {
  taskId: bankTask.id, count: 1, newCount: 0, itemIds: ['q2', 'absent', 'q1', 'q2'],
})
assert(focusedQuiz.questions.map((q) => q.itemId).join(',') === 'q2,q1' &&
  !focusedQuiz.questions[0].isNew && focusedQuiz.questions[1].isNew &&
  focusedQuiz.questions.every((q) => q.answerId), 'a focused lesson preserves item order, actual pools and answer receipts')
const missingPick = await call('study_next_questions', { taskId: bankTask.id, itemIds: ['absent'] })
assert(missingPick.questions.length === 0 && !missingPick.finishedToday && missingPick.poolNew > 0,
  'no matches in a focused lesson neither fills with unrelated items nor finishes a nonempty course')
assert(bankQuiz.kind === 'bank', 'a question-bank knowledge base is asked from its questions table')
assert(bankQuiz.questions.length === 3 && new Set(bankQuiz.questions.map((item) => item.itemId)).size === 3,
  'a short review pool never repeats questions to fill the round')
const bankNew = bankQuiz.questions.find((item) => item.itemId === 'q1')
assert(Boolean(bankNew && bankNew.isNew), 'an unlearned question is offered as new content')
assert(bankNew.options.join('|') === '电除颤|利多卡因|补钾|观察|转运', 'all original choice options are returned in order')
const bankReview = bankQuiz.questions.find((item) => item.itemId === 'q2')
assert(Boolean(bankReview && bankReview.options.length === 0), 'short-answer questions carry no options')
const bankReviewIds = bankQuiz.questions.filter((item) => !item.isNew).map((item) => item.itemId)
assert(bankReviewIds[0] === 'q2' && bankReviewIds[1] === 'q3', 'review questions are ordered by the weakest covered point')

const bankAnswer = await call('study_answer', { taskId: bankTask.id, itemId: 'q1', correct: true })
assert(bankAnswer.isNew === true && bankAnswer.label === '室颤的首选处理是？', 'grading uses the question prompt as its label')
const bankCheck = new LearnDb(join(bankSpace, 'learning', 'knowledge.db'), { readOnly: true })
const questionRow = bankCheck.prepare('SELECT proficiency, learned FROM questions WHERE id=?').get('q1')
const pointRow = bankCheck.prepare('SELECT proficiency, learned FROM points WHERE id=?').get('p2')
bankCheck.close()
assert(Number(questionRow.proficiency) === 5 && Number(questionRow.learned) === 1, 'the question itself scores and is marked learned')
assert(Number(pointRow.proficiency) === 3, 'a covered knowledge point follows the answer')

const singleTableSpace = join(home, 'single-table-bank')
await mkdir(join(singleTableSpace, 'learning'), { recursive: true })
const singleTableBank = new LearnDb(join(singleTableSpace, 'learning', 'knowledge.db'))
singleTableBank.exec(`CREATE TABLE questions (
  id TEXT PRIMARY KEY, prompt TEXT, answer TEXT, proficiency INTEGER DEFAULT 4, learned INTEGER DEFAULT 0, updated_at TEXT
); INSERT INTO questions(id,prompt,answer) VALUES
  ('s1','第一行' || char(10) || '第二行和完整条件','答一'), ('s2','另一个题目','答二');`)
singleTableBank.close()
const singleTableTask = await call('study_register_task', { title: '独立题库', workspacePath: singleTableSpace, template: 'bank' })
const singleTableQuiz = await call('study_next_questions', { taskId: singleTableTask.id, count: 5, newCount: 1, reviewCount: 2 })
assert(singleTableQuiz.questions.length === 2 && new Set(singleTableQuiz.questions.map((item) => item.itemId)).size === 2 &&
  singleTableQuiz.questions.find((item) => item.itemId === 's1').prompt === '第一行\n第二行和完整条件',
  'a standalone question bank fills from unique new questions and returns full multiline prompts')
assert((await call('study_answer', { taskId: singleTableTask.id, itemId: 's1', verdict: 'correct' })).answeredToday === 1,
  'grading standalone questions also records progress without a knowledge-point table')

const post = (name, body) => request('POST', '/life-planner/api/' + name, body)
const get = (name) => request('GET', '/life-planner/api/' + name)
const taskA = (await post('item.add', { title: '看板 A', priority: 2 })).json.data
const taskB = (await post('item.add', { title: '看板 B', priority: 9 })).json.data
await post('item.board', { id: taskA.id, column: 'todo', anchorId: taskB.id })
const board = (await get('snapshot')).json.data.items
const cardA = board.find((item) => item.id === taskA.id)
const cardB = board.find((item) => item.id === taskB.id)
assert(cardA.boardOrder < cardB.boardOrder && cardA.priority === 2 && cardB.priority === 9 && cardA.order === taskA.order,
  'board order persists independently of work-tree order and priority')
assert((await post('item.board', { id: taskA.id, column: 'doing' })).json.data.item.status === 'doing', 'dragging sets the task status')
await post('item.depends', { id: taskA.id, dependsOn: [taskB.id] })
const unavailableMove = await post('item.board', { id: taskA.id, column: 'todo' })
assert(unavailableMove.json.ok === false, 'moving a blocked card does not remove a dependency')
const blockedMove = await post('item.board', { id: taskA.id, column: 'done' })
assert(blockedMove.json.data.blocked && blockedMove.json.data.blockers.depends[0].id === taskB.id, 'board completion preserves the confirmation gate')
const completedMove = await post('item.board', { id: taskA.id, column: 'done', force: true })
assert(completedMove.json.data.item.derived.done, 'confirmed board move completes the task')
assert((await get('habits')).json.data.planningCompleted > 0, 'completion contributes to planning habits')

const otherSubject = (await post('subject.add', { title: '微积分' })).json.data
await post('subject.move', { id: otherSubject.id, anchorId: examId })
await post('subject.task', { subjectId: otherSubject.id, taskId: bankTask.id })
const reorganized = (await get('learning')).json.data
const orderedSubjectIds = reorganized.subjects.map((subject) => subject.id)
assert(orderedSubjectIds.indexOf(otherSubject.id) === orderedSubjectIds.indexOf(examId) - 1 &&
  reorganized.subjects.find((subject) => subject.id === otherSubject.id).taskIds.includes(bankTask.id),
  'subject order and linked tasks persist')
const mirrored = (await get('snapshot')).json.data.items.find((item) => item.id === bankTask.itemId)
assert(mirrored.taskType === '学习' && mirrored.parentId === null, 'new study task is directly in the Learning category')
assert((await get('study-tasks')).json.data.some((row) => row.id === bankTask.id), 'linking keeps the original task')
await post('subject.task', { subjectId: examId, taskId: bankTask.id })
const movedSubject = (await get('learning')).json.data.subjects.filter((subject) => subject.taskIds.includes(bankTask.id))
assert(movedSubject.length === 1 && movedSubject[0].id === examId, 'linking to another subject replaces the previous association')
assert((await get('snapshot')).json.data.items.find((item) => item.id === bankTask.itemId).derived.boardColumn === 'doing',
  'ongoing studies appear in the doing column')
await post('item.board', { id: bankTask.itemId, column: 'todo' })
assert((await get('study-tasks')).json.data.find((row) => row.id === bankTask.id).state === 'todo',
  'board postponement moves the study task to future arrangements')
let scheduledNativeAnswer
try { await call('study_answer', { taskId: bankTask.id, itemId: 'q2', verdict: 'correct', answerId: focusedQuiz.questions[0].answerId }) }
catch (error) { scheduledNativeAnswer = error }
assert(scheduledNativeAnswer?.message.includes('未来安排'), 'a retained native question cannot create progress while its task is postponed')
await post('item.board', { id: bankTask.itemId, column: 'doing' })
assert((await get('study-tasks')).json.data.find((row) => row.id === bankTask.id).state === 'doing',
  'starting a study task from the board clears its schedule')
await post('studytask.schedule', { id: bankTask.id, future: true })
await post('dev.scan', { at: new Date(Date.now() + 20000).toISOString() })
assert((await get('study-tasks')).json.data.find((row) => row.id === bankTask.id).scheduled,
  'undated future tasks wait for a manual start')
assert(!(await get('notifications')).json.data.some((entry) => entry.itemId === bankTask.itemId),
  'future study tasks do not enqueue ordinary task reminders')
const startAt = new Date(Date.now() + 60000).toISOString()
await post('studytask.schedule', { id: bankTask.id, future: true, startAt })
await post('dev.scan', { at: startAt })
await post('dev.scan', { at: startAt })
assert((await get('study-tasks')).json.data.find((row) => row.id === bankTask.id).scheduled === false,
  'scheduled study tasks become active at their start time')
assert((await get('notifications')).json.data.filter((entry) => entry.kind === 'study' && entry.itemId === bankTask.itemId).length === 1,
  'a scheduled task enqueues one start notification even when no panel is open')

await call('study_next_questions', { taskId: bankTask.id, itemIds: ['q1'] })
const partial = await call('study_answer', { taskId: bankTask.id, itemId: 'q1', verdict: 'partial' })
assert(partial.correct === null && partial.grading === 'neutral', 'partial answers default to a neutral judgement')
const score = () => {
  const connection = new LearnDb(join(bankSpace, 'learning', 'knowledge.db'), { readOnly: true })
  try { return connection.prepare("SELECT proficiency FROM questions WHERE id='q1'").get().proficiency }
  finally { connection.close() }
}
assert(score() === 5, 'neutral grading keeps mastery unchanged')
await post('studytask.update', { id: bankTask.id, patch: { grading: 'strict' } })
await call('study_next_questions', { taskId: bankTask.id, itemIds: ['q1'] })
assert((await call('study_answer', { taskId: bankTask.id, itemId: 'q1', verdict: 'partial' })).correct === false && score() === 4,
  'strict grading subtracts mastery on partial answers')
await post('studytask.update', { id: bankTask.id, patch: { grading: 'lenient' } })
await call('study_next_questions', { taskId: bankTask.id, itemIds: ['q1'] })
assert((await call('study_answer', { taskId: bankTask.id, itemId: 'q1', verdict: 'partial' })).correct === true && score() === 5,
  'lenient grading adds mastery on partial answers')

const citations = [{ table: 'questions', itemId: 'q1', shelfId: shelfUrl.json.data.id, section: '示例段落' },
  { table: 'questions', itemId: 'q1', shelfId: shelfUrl.json.data.id, file: '手册.pdf', pdfPage: 4, bookPage: 'iii' }]
await call('study_record_sources', { taskId: bankTask.id, entries: citations })
await call('study_record_sources', { taskId: bankTask.id, entries: citations })
await call('study_record_sources', { taskId: bankTask.id, entries: [
  { table: 'points', itemId: 'q1', shelfId: shelfUrl.json.data.id, section: '同编号的另一出处' },
] })
const sourcedQuestion = (await call('study_next_questions', { taskId: bankTask.id, count: 5 })).questions
  .find((item) => item.itemId === 'q1')
assert(sourcedQuestion.sources.length === 2 && sourcedQuestion.sources.every((source) => source.section !== '同编号的另一出处'),
  'a quiz keeps book and PDF references separate from those of other knowledge items with the same id')
const citedMistake = await call('study_mistake_add', {
  taskId: bankTask.id, itemId: 'q1', question: '原始完整题干\nA. 第一个选项\nB. 第二个选项', memoryTip: '用对比题回忆正确条件',
})
assert(citedMistake.sources.length === 2 && citedMistake.sources.some((source) => source.pdfPage === 4 && source.bookPage === 'iii'),
  'multi-source page citations are stored once and follow the mistake')
assert(citedMistake.sources[0].url === 'https://example.com/math' && citedMistake.memoryTip.length > 0,
  'mistakes preserve their shelf URL and retrieval prompt')
const brief = (await post('mistake.brief', { id: citedMistake.id })).json.data.prompt
assert(brief.includes(citedMistake.question) && brief.includes(citedMistake.memoryTip) &&
  brief.includes('PDF 第 4 页') && brief.includes('印刷页 iii') && brief.includes('https://example.com/math') &&
  !brief.includes('同编号的另一出处'),
  'quick explanation carries the full question, retrieval cue, and correct web, print, and PDF citations')

await post('item.update', { id: bankTask.itemId, patch: { title: '同步改名' } })
assert((await get('study-tasks')).json.data.find((row) => row.id === bankTask.id).title === '同步改名',
  'renaming the work-tree mirror updates the learning panel')
assert((await post('item.delete', { id: bankTask.itemId })).status === 400 &&
  (await post('item.archive', { id: bankTask.itemId })).status === 400, 'planning cannot delete or hide a live study task')
await call('study_finish_today', { taskId: bankTask.id })
const dispatched = (await get('snapshot')).json.data.items.find((item) => item.id === bankTask.itemId)
assert(dispatched.derived.boardColumn === 'done' && dispatched.derived.done, 'study progress completes the task everywhere')
assert((await post('item.board', { id: bankTask.itemId, column: 'doing' })).status === 400 &&
  (await post('item.complete', { id: bankTask.itemId, done: false })).status === 400,
  'board and work tree both reject manual reopening of studies')
assert((await post('studytask.schedule', { id: bankTask.id, future: true })).status === 400,
  'completed studies cannot be rescheduled until the new day')
const boundary = new Date(todayKey + 'T04:00:00')
boundary.setDate(boundary.getDate() + 1)
const boardAt = async (at) => (await get('snapshot?at=' + encodeURIComponent(at.toISOString()))).json.data.items
assert((await boardAt(new Date(boundary.getTime() - 1))).find((item) => item.id === bankTask.itemId).derived.boardColumn === 'done',
  'study completion remains through the last instant before 04:00')
assert((await boardAt(boundary)).find((item) => item.id === bankTask.itemId).derived.boardColumn === 'doing',
  'the open board restarts study tasks at 04:00 without waiting for a scan')
const midnightTask = (await get('study-tasks?at=' + encodeURIComponent(boundary.toISOString()))).json.data.find((row) => row.id === bankTask.id)
assert(midnightTask.state === 'doing' && midnightTask.answeredToday === 0, 'learning and planning start the same new day')

const scheduledStart = new Date(Date.now() + 3600000)
const datedTask = (await post('item.add', { title: '有开始时间', startAt: scheduledStart.toISOString() })).json.data
assert(datedTask.derived.boardColumn === 'todo' &&
  (await boardAt(scheduledStart)).find((item) => item.id === datedTask.id).derived.boardColumn === 'doing',
  'a normal task is pending until its configured start time')
const mixedGraphParent = (await post('item.add', { title: '父任务' })).json.data
const mixedGraphChild = (await post('item.add', { title: '子任务', parentId: mixedGraphParent.id })).json.data
const cycle = await post('item.update', { id: mixedGraphChild.id, patch: { title: '应回滚', dependsOn: [mixedGraphParent.id] } })
assert(cycle.status === 400 && (await get('snapshot')).json.data.items.find((item) => item.id === mixedGraphChild.id).title === '子任务',
  'combined hierarchy/dependency cycles are rejected without saving unrelated edits')
const external = (await post('item.add', { title: '前置任务' })).json.data
await post('item.depends', { id: mixedGraphChild.id, dependsOn: [external.id] })
assert((await post('item.move', { id: mixedGraphChild.id, parentId: external.id })).status === 400,
  'dragging into a prerequisite cannot create a mixed dependency cycle')

const beforeNoon = new Date(2026, 10, 27, 11, 59, 59, 999)
const noon = new Date(2026, 10, 27, 12)
const cachedCalendar = { autoDay: '2026-11-26' }
assert(!shouldRefreshCalendar(beforeNoon, '2026-11-27', cachedCalendar, true) &&
  shouldRefreshCalendar(noon, '2026-11-27', cachedCalendar, true), 'calendar advice refreshes at noon')
assert(!shouldRefreshCalendar(noon, '2026-11-27', { autoDay: '2026-11-27' }, true) &&
  !shouldRefreshCalendar(noon, '2026-11-27', cachedCalendar, false), 'calendar refresh runs once per day and respects manual mode')
const failedAtNoon = { autoDay: '2026-11-27', weatherAttemptAt: noon.toISOString(), days: { '2026-11-27': { weather: null } } }
assert(!shouldRetryWeather(noon, '2026-11-27', failedAtNoon, true) &&
  shouldRetryWeather(new Date(+noon + 5 * 60_000), '2026-11-27', failedAtNoon, true) &&
  !shouldRetryWeather(new Date(+noon + 5 * 60_000), '2026-11-27', failedAtNoon, false),
  'missing weather retries after five minutes independently of the noon advice and respects manual mode')
const calendarDay = '2026-11-27'
const region = { label: 'Example City', country: 'CN', latitude: 32, longitude: 118 }
const cachedNoon = { ...failedAtNoon, region, adviceDay: calendarDay, updatedAt: noon.toISOString(),
  advice: { top: 'Keep existing plan', due: 3 }, days: { [calendarDay]: { holiday: { name: 'Local day' } } } }
const retryClock = new Date(+noon + 5 * 60_000)
const repairedWeather = calendarWithWeather(cachedNoon, '', {
  region, days: { [calendarDay]: { weather: { wmoCode: 63 } } },
}, retryClock, calendarDay)
assert(repairedWeather.advice.top === cachedNoon.advice.top && repairedWeather.advice.weatherAdvice === 'rain' &&
  repairedWeather.days[calendarDay].holiday.name === 'Local day' && repairedWeather.updatedAt === cachedNoon.updatedAt,
  'recovering weather updates only the advice weather segment and preserves the noon timestamp and planning advice')
const anotherCity = calendarWithWeather(repairedWeather, '', {
  region: { ...region, label: 'Other City', latitude: 39 }, days: { [calendarDay]: { weather: null } }, error: 'timeout',
}, retryClock, calendarDay)
assert(!anotherCity.days[calendarDay].weather && !anotherCity.days[calendarDay].holiday && !anotherCity.advice.weatherAdvice,
  'a failing location change never uses another city’s cached weather or holiday')

const realFetch = globalThis.fetch
let geocodings = 0
let forecasts = 0
let holdHoliday
let failedForecast = false
globalThis.fetch = async (input) => {
  const url = new URL(input)
  if (url.hostname === 'geocoding-api.open-meteo.com') {
    geocodings += 1
    return Response.json({ results: [{ name: url.searchParams.get('name'), country_code: 'CN', latitude: 32, longitude: 118 }] })
  }
  if (url.hostname === 'api.open-meteo.com') {
    forecasts += 1
    if (failedForecast) return new Response(null, { status: 503 })
    const dates = [url.searchParams.get('start_date'), url.searchParams.get('end_date')]
    return Response.json({ daily: { time: dates, weather_code: [63, 0], temperature_2m_min: [4, 8],
      temperature_2m_max: [13, 17], precipitation_probability_max: [84, 5], sunrise: [24, null] } })
  }
  if (url.hostname === 'timor.tech') {
    await holdHoliday
    return Response.json({ code: 0, type: { type: 0, name: '工作日' } })
  }
  throw new Error('unexpected fetch: ' + url.hostname)
}
const waitForCalendar = async () => {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const context = (await get('calendar.context')).json.data
    if (!context.updating) return context
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('calendar context did not settle')
}
try {
  const planningTitle = '日历建议优先事项'
  const due = new Date()
  due.setHours(23, 59, 59, 999)
  await post('item.add', { title: planningTitle, dueAt: due.toISOString(), priority: 9 })
  const prefs = (await post('settings.save', {
    adviceRegion: '  南京  ', adviceRegionLocked: true, calendarAutoRefresh: false, dailyAdvice: false,
  })).json.data
  const firstContext = await waitForCalendar()
  assert(prefs.adviceRegion === '南京' && prefs.calendarAutoRefresh === false && prefs.adviceRegionLocked === true &&
    firstContext.region === '南京' && firstContext.weather.precipitationProbability === 84 &&
    firstContext.advice.weatherAdvice === 'rain' && firstContext.advice.top === planningTitle,
    'changing region refreshes calendar weather and planning guidance even in manual mode')
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  const nextDay = (await get('calendar.context?at=' + encodeURIComponent(tomorrow.toISOString()))).json.data
  assert(nextDay.weather.wmoCode === 0 && nextDay.adviceDay === firstContext.day,
    'tomorrow weather is available before the next noon without refreshing advice')
  await post('settings.save', { adviceRegion: '南京' })
  await waitForCalendar()
  assert(forecasts === 1, 'saving an unchanged region does not refresh advice a second time')
  await post('calendar.refresh', {})
  const manuallyRefreshed = await waitForCalendar()
  assert(manuallyRefreshed.region === '南京' && geocodings === 1 && forecasts === 2,
    'refreshing a locked region reuses the saved coordinates and fetches its weather')
  await post('settings.save', { adviceRegion: '杭州' })
  assert((await waitForCalendar()).region === '杭州' && geocodings === 2 && forecasts === 3,
    'the lock still allows an explicit change to a new city')
  assert((await get('tip')).json.data.region === '杭州',
    'the learning advice shares the latest region even when model generation is off')
  let releaseHoliday
  holdHoliday = new Promise((resolve) => { releaseHoliday = resolve })
  await post('settings.save', { adviceRegion: '合成地区' })
  try {
    let early
    for (let attempt = 0; attempt < 20; attempt++) {
      early = (await get('calendar.context')).json.data
      if (early.weather) break
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    assert(early.weather?.maxC === 13 && !early.weatherUpdating && early.updating,
      'weather is visible as soon as it arrives even while the holiday service is still pending')
  } finally { releaseHoliday() }
  await waitForCalendar()
  failedForecast = true
  await post('settings.save', { adviceRegion: '合成失败地区' })
  const failedContext = await waitForCalendar()
  assert(!failedContext.weather && failedContext.weatherError === 'http-503' &&
    failedContext.holiday && failedContext.advice?.top === planningTitle,
    'an upstream failure remains visible even when holidays and planning guidance were updated')
  failedForecast = false
  await post('calendar.refresh', {})
  const recovered = await waitForCalendar()
  assert(recovered.weather?.wmoCode === 63 && !recovered.weatherError, 'a fresh request fills an earlier weather failure')
} finally {
  globalThis.fetch = realFetch
}

const workspaceRoot = join(home, '外部学习')
const oldWorkspaceRoot = join(home, '原学习目录')
await mkdir(workspaceRoot)
await mkdir(join(oldWorkspaceRoot, 'learning', 'materials'), { recursive: true })
const { readFile: readExternalFile, writeFile: writeExternalFile, rename: renameExternalFolder } = await import('node:fs/promises')
const { spawnSync: runExternalNode, spawn: startExternalNode } = await import('node:child_process')
const { studyDayInZone } = await import('../src/host/study-workspace-protocol.mjs')
const originalRules = '# Existing project rules\r\n\r\nPreserve this text.\r\n'
const samples = (await get('external-study.samples')).json.data
const packagedSample = async (file) => (await readExternalFile(new URL('../templates/' + file, import.meta.url), 'utf8')).trim()
assert(Object.keys(samples).sort().join(',') === 'course,group' &&
  samples.course === await packagedSample('external-agent.md') &&
  samples.group === await packagedSample('external-group-agent.md') &&
  Object.values(samples).every(text => text.startsWith('<!-- BEGIN DSH LEARNING PRESET -->') &&
    text.endsWith('<!-- END DSH LEARNING PRESET -->') && text.split('DSH LEARNING PRESET').length === 3 &&
    text.includes('action=submit') && text.includes('action=grade')),
  'both standalone samples come directly from the packaged Markdown with a single pair of markers')
const getAgentSample = tools.get('study_agents_md').definition.execute
const courseSample = await call('study_agents_md')
const groupSample = await call('study_agents_md', { kind: 'group', ifRevision: courseSample.revision })
assert(courseSample.kind === 'course' && courseSample.content === samples.course && !courseSample.unchanged &&
  groupSample.kind === 'group' && groupSample.content === samples.group && !groupSample.unchanged &&
  /^[a-f0-9]{64}$/.test(groupSample.revision) && courseSample.revision !== groupSample.revision,
  'an unbound study session can read the same two complete preset blocks as the panel')
const sameSample = await call('study_agents_md', { kind: 'auto', ifRevision: courseSample.revision })
assert(sameSample.unchanged && sameSample.revision === courseSample.revision && !('content' in sameSample),
  'a matching revision avoids downloading the same instructions again')
for (const args of [{ kind: null }, { kind: '../AGENTS.md' }, { kind: '__proto__' }, { path: 'AGENTS.md' }, { ifRevision: 12 }]) {
  await rejects(() => call('study_agents_md', args), /请选择|只接受|ifRevision/)
}
await rejects(() => getAgentSample({}, { agent: { session: { id: 'ordinary' } } }), /学习模式/)
await writeExternalFile(join(workspaceRoot, 'AGENTS.md'), originalRules)
await writeExternalFile(join(workspaceRoot, 'AGENTS.override.md'), '# Existing Codex override\n')
await writeExternalFile(join(oldWorkspaceRoot, 'learning', 'materials', 'fixture.txt'), 'Isolated study fixture')
const oldTask = (await post('studytask.register', {
  title: '迁移模拟任务', workspacePath: oldWorkspaceRoot, template: 'bank', dailyNew: 1, dailyReview: 0,
})).json.data
const oldKnowledgePath = join(oldWorkspaceRoot, 'learning', 'knowledge.db')
const originalBank = new DatabaseSync(oldKnowledgePath)
originalBank.exec("CREATE TABLE questions(id TEXT PRIMARY KEY,prompt TEXT,answer TEXT,options TEXT,explanation TEXT,proficiency INTEGER,learned INTEGER,updated_at TEXT); INSERT INTO questions VALUES ('retained','已学旧题','旧答案','[]','',7,1,NULL), ('new-question','未学旧题','旧答案','[]','',4,0,NULL);")
originalBank.close()
await call('study_answer', { taskId: oldTask.id, itemId: 'retained', verdict: 'correct' })
const installForm = { path: workspaceRoot, taskId: oldTask.id }
let externalPreview = (await post('external-study.preview', installForm)).json.data
assert(externalPreview.needsApproval && externalPreview.transfer && externalPreview.preview.includes('Life Planner 学习模式') &&
  externalPreview.preview.includes('AGENTS.override.md'), 'taking over an old task previews the existing rules and the learning file transfer')
const noApproval = await post('external-study.attach', { ...installForm, revision: externalPreview.revision })
assert(noApproval.status === 400 && await readExternalFile(join(workspaceRoot, 'AGENTS.md'), 'utf8') === originalRules, 'unconfirmed import leaves both the directory and the project instructions as they were')
const changedRules = originalRules + '\r\nA later edit.\r\n'
await writeExternalFile(join(workspaceRoot, 'AGENTS.md'), changedRules)
const staleApproval = await post('external-study.attach', { ...installForm, append: true, revision: externalPreview.revision })
assert(staleApproval.status === 400 && !existsSync(join(workspaceRoot, 'learning')), 'a stale preview cannot overwrite rules or copy files')
externalPreview = (await post('external-study.preview', installForm)).json.data
const attachResponse = await post('external-study.attach', { ...installForm, append: true, revision: externalPreview.revision })
assert(attachResponse.status === 200, 'an approved takeover installs the agent tools (' + (attachResponse.json.error || '') + ')')
const registeredExternal = attachResponse.json.data
const mergedRules = await readExternalFile(join(workspaceRoot, 'AGENTS.md'), 'utf8')
assert(registeredExternal.taskId === oldTask.id && mergedRules.startsWith(changedRules) &&
  mergedRules.includes('study.mjs answer'), 'takeover keeps the exact task ID and original AGENTS.md content')
assert((await readExternalFile(join(workspaceRoot, 'AGENTS.override.md'), 'utf8')).startsWith('# Existing Codex override\n\n'),
  'an existing Codex override is preserved and points to the learning instructions')
const paired = await post('external-study.attach', { ...installForm, append: true, revision: externalPreview.revision })
assert(paired.json.data.id === registeredExternal.id, 'retrying a completed import preserves the same association')
assert(await readExternalFile(join(workspaceRoot, 'learning', 'materials', 'fixture.txt'), 'utf8') === 'Isolated study fixture' &&
  existsSync(oldKnowledgePath), 'takeover copies learning files while preserving the old directory')
const verifyBank = new DatabaseSync(join(workspaceRoot, 'learning', 'knowledge.db'), { readOnly: true })
assert(verifyBank.prepare("SELECT proficiency FROM questions WHERE id='retained'").get().proficiency === 8, 'the transferred question retains its mastery')
verifyBank.close()
let otherProviderRejected = false
try { await call('study_next_questions', { taskId: oldTask.id }) }
catch (error) { otherProviderRejected = /外部工作区/.test(error.message) }
assert(otherProviderRejected, 'the old DSH workflow cannot compete with the external owner')

function externalTool(root, args, input) {
  const result = runExternalNode(process.execPath, [join(root, '.dsh-study', 'study.mjs'), ...args], {
    cwd: root, input: input === undefined ? undefined : JSON.stringify(input), encoding: 'utf8', windowsHide: true,
  })
  assert(result.status === 0, 'external tool ' + args[0] + ' (' + (result.stderr || result.error?.message || '').trim() + ')')
  return JSON.parse(result.stdout)
}
externalTool(workspaceRoot, ['claim', 'Codex'])
const sources = [{ title: '合成课本', url: 'https://example.com/source', pdfPage: 18, bookPage: '12' }]
externalTool(workspaceRoot, ['add', '-'], [
  { kind: 'question', id: 'new-question', prompt: '完整合成题干\n请选出符合条件的一项。', answer: '甲', options: ['甲', '乙'], sources },
])
const openedRound = externalTool(workspaceRoot, ['next', '1'])
assert(openedRound.questions[0].itemId === 'new-question', 'the inherited daily goals prioritize the new question')
externalTool(workspaceRoot, ['claim', 'Antigravity'])
const resumedRound = externalTool(workspaceRoot, ['next', '1'])
assert(resumedRound.resumed && resumedRound.roundId === openedRound.roundId, 'a second Agent resumes the outstanding round from the same directory')
const selection = [{ itemId: 'new-question', verdict: 'partial', reason: '混淆两个条件', memoryTip: '先回忆第一条，再区分第二条' }]
selection[0].presentedQuestion = '完整合成题干\n请选出符合条件的一项。\nA. 甲\nB. 乙'
assert(externalTool(workspaceRoot, ['answer', openedRound.roundId, '-'], selection).recorded === 1 &&
  externalTool(workspaceRoot, ['answer', openedRound.roundId, '-'], selection).recorded === 0, 'saving the same round again does not regrade an answer')
const beforeExternalSync = (await get('study-tasks')).json.data.find((row) => row.id === oldTask.id)
assert(beforeExternalSync.answeredReview === 1 && beforeExternalSync.answeredNew === 0, 'the external helper can record with no host connection')
await post('external-study.sync', {})
await post('external-study.sync', {})
const partialTask = (await get('study-tasks')).json.data.find(row => row.id === oldTask.id)
assert(!partialTask.doneToday && partialTask.answeredNew === 0, 'partial answer never credits the daily goal')
const retryRound = externalTool(workspaceRoot, ['pick', '-'], ['new-question'])
externalTool(workspaceRoot, ['answer', retryRound.roundId, '-'], [{ itemId: 'new-question', verdict: 'correct' }])
await post('external-study.sync', {})
const externalIndex = (await get('external-studies')).json.data.find((row) => row.id === registeredExternal.id)
const externalTask = (await get('study-tasks')).json.data.find((row) => row.id === oldTask.id)
assert(externalIndex.agent === 'Antigravity' && externalTask.externalWorkspaceId === registeredExternal.id &&
  externalTask.answeredNew === 1 && externalTask.answeredReview === 1, 'only one copy of external progress is added to the existing task; current Agent follows handoff')
const externalMirror = (await get('snapshot')).json.data.items.find((item) => item.id === oldTask.itemId)
assert(externalTask.doneToday && externalMirror.derived.boardColumn === 'done', 'external progress completes the same work tree and board task')
const externalMistakes = (await get('mistakes')).json.data.filter((item) => item.taskId === oldTask.id)
assert(externalMistakes.length === 1 && externalMistakes[0].question.includes('完整合成题干\n') &&
  externalMistakes[0].question === selection[0].presentedQuestion &&
  externalMistakes[0].memoryTip === selection[0].memoryTip && externalMistakes[0].sources[0].pdfPage === 18 &&
  externalMistakes[0].sources[0].bookPage === '12', 'external mistakes have a single complete question, recall cue and verified source')
assert(studyDayInZone(new Date('2026-11-28T19:59:59Z'), 'Asia/Shanghai') === '2026-11-28' &&
  studyDayInZone(new Date('2026-11-28T20:00:00Z'), 'Asia/Shanghai') === '2026-11-29', 'the external helper uses the DSH study day in the configured time zone')
const historyAt = new Date()
historyAt.setDate(historyAt.getDate() - 2)
historyAt.setHours(3, 59, 59, 0)
const hostZone = Intl.DateTimeFormat().resolvedOptions().timeZone
const studyHistoryDay = studyDayInZone(historyAt, hostZone)
const externalBankForHistory = new DatabaseSync(join(workspaceRoot, 'learning', 'knowledge.db'))
externalBankForHistory.prepare('INSERT INTO lp_external_journal(workspace_id,at,kind,payload) VALUES (?,?,?,?)')
  .run(registeredExternal.id, historyAt.toISOString(), 'answer', JSON.stringify({ answers: [
    { itemId: 'retained', isNew: false, correct: true, poolNewEmpty: true, poolReviewEmpty: true },
  ] }))
externalBankForHistory.close()
await post('external-study.sync', {})
const externalHistory = await call('study_progress', { taskId: oldTask.id, days: 7 })
assert(externalHistory.history.some((row) => row.day === studyHistoryDay && row.answeredReview === 1 && row.done) &&
  (await get('study-tasks')).json.data.find((row) => row.id === oldTask.id).lastDoneDay === externalTask.lastDoneDay,
  'a queued answer from before 04:00 lands on the previous study day without changing a later completion')

const workspaceMoved = join(home, '外部学习已搬移')
await renameExternalFolder(workspaceRoot, workspaceMoved)
assert((await get('external-studies')).json.data.find((row) => row.id === registeredExternal.id).missing, 'a moved external folder is shown as unavailable')
const relocated = await post('external-study.relocate', { id: registeredExternal.id, path: workspaceMoved })
assert(relocated.status === 200 && (await get('study-tasks')).json.data.find((row) => row.id === oldTask.id).id === oldTask.id,
  'the same workspace ID relocates without a second task')
await post('external-study.detach', { id: registeredExternal.id })
const missingExternalLink = (await get('external-studies')).json.data
const detachedTask = (await get('study-tasks')).json.data.find((row) => row.id === oldTask.id)
assert(!missingExternalLink.some((row) => row.id === registeredExternal.id) && !detachedTask.externalWorkspaceId &&
  detachedTask.answeredNew === 1 && existsSync(join(workspaceMoved, 'learning', 'knowledge.db')),
  'disconnect keeps learning files, existing task and imported history')

const freshWorkspace = join(home, '新外部学习')
await mkdir(freshWorkspace)
const freshPreview = (await post('external-study.preview', { path: freshWorkspace })).json.data
const freshImport = await post('external-study.attach', { path: freshWorkspace, revision: freshPreview.revision })
assert(freshImport.status === 200 && existsSync(join(freshWorkspace, 'AGENTS.md')), 'a fresh folder installs the preset without a rules merge confirmation')
const newCard = externalTool(freshWorkspace, ['add', '-'], [
  { kind: 'card', prompt: 'A synthetic term', answer: 'A synthetic definition' },
])
const freshRound = externalTool(freshWorkspace, ['next', '1'])
assert(freshRound.questions[0].itemId === newCard.ids[0], 'a new folder can take its first quiz using the automatically installed preset')
externalTool(freshWorkspace, ['answer', freshRound.roundId, '-'], [{ itemId: newCard.ids[0], verdict: 'correct' }])
const studyWeek = (await get('study-time')).json.data
const unplanned = studyWeek.days.find((row) => row.planned === null)
assert(Boolean(unplanned), 'the synthetic week contains an unplanned day')
externalTool(freshWorkspace, ['week', '-'], [{ day: unplanned.day, minutes: 38 }])
await post('external-study.sync', {})
assert((await get('study-time')).json.data.days.find((row) => row.day === unplanned.day).planned === 38 &&
  (await get('study-tasks')).json.data.find((row) => row.id === freshImport.json.data.taskId).answeredNew === 1,
  'a fresh workspace syncs its first learning progress and fills an unplanned day')

const lessonCards = externalTool(freshWorkspace, ['add', '-'], [
  { kind: 'card', prompt: 'Lesson A', answer: 'First idea' },
  { kind: 'card', prompt: 'Lesson B', answer: 'Second idea' },
])
const lessonIds = [...lessonCards.ids].reverse()
const lessonRound = externalTool(freshWorkspace, ['pick', '-'], lessonIds)
assert(lessonRound.questions.map((q) => q.itemId).join(',') === lessonIds.join(',') &&
  externalTool(freshWorkspace, ['status']).pendingEvents === 0, 'selecting a two-item lesson does not record study progress')
const firstSubmission = [{ itemId: lessonIds[0], verdict: 'correct' }]
const part = externalTool(freshWorkspace, ['answer', lessonRound.roundId, '-'], firstSubmission)
const resumedLesson = externalTool(freshWorkspace, ['pick', '-'], [newCard.ids[0]])
assert(part.recorded === 1 && !part.finished && resumedLesson.roundId === lessonRound.roundId && resumedLesson.resumed &&
  resumedLesson.questions.length === 1 && resumedLesson.questions[0].itemId === lessonIds[1],
  'a different requested topic resumes only the unanswered item of an existing lesson')
const lessonPending = resumedLesson.questions[0]
const sendAction = (action, fields = {}) => externalTool(freshWorkspace, ['answer', lessonRound.roundId, '-'],
  [{ itemId: lessonPending.itemId, answerId: lessonPending.answerId, action, ...fields }])
assert(sendAction('hint', { hintLevel: 2, hint: 'synthetic clue' }).recorded === 0,
  'offline hints do not submit grades')
const resumedHint = externalTool(freshWorkspace, ['next', '1']).questions[0]
assert(resumedHint.hintLevel === 2 && resumedHint.answerId === lessonPending.answerId &&
  !('hint' in resumedHint) && !('answer' in resumedHint) && !('extra' in resumedHint) &&
  sendAction('previousHint').results[0].hint === 'synthetic clue', 'handoff keeps the hint level and hides the text by default')
const agentsPath = join(freshWorkspace, 'AGENTS.md')
const kitPath = join(freshWorkspace, '.dsh-study', 'study.mjs')
const lessonDbPath = join(freshWorkspace, 'learning', 'knowledge.db')
await writeExternalFile(agentsPath, '# Custom project rules\r\n\r\n<!-- BEGIN DSH LEARNING PRESET -->\nold kit instructions\n<!-- END DSH LEARNING PRESET -->\n\nKeep this trailing note.\n')
await writeExternalFile(kitPath, '// old tool\n')
const savedKnowledge = await readExternalFile(lessonDbPath)
const configPath = join(freshWorkspace, '.dsh-study', 'workspace.json')
const savedConfig = await readExternalFile(configPath)
const upgrade = { path: freshWorkspace, refreshId: freshImport.json.data.id }
const upgradePreview = (await post('external-study.preview', upgrade)).json.data
assert(upgradePreview.preview === 'AGENTS.md\n\n' + samples.course,
  'the single-course example exactly matches the managed block in an update preview')
assert(upgradePreview.needsApproval && upgradePreview.preview.includes('study.mjs pick') &&
  (await post('external-study.attach', { ...upgrade, revision: upgradePreview.revision })).status === 400,
  'updating a registered preset shows the new instructions before applying')
const priorInstructions = await readExternalFile(agentsPath, 'utf8')
await writeExternalFile(agentsPath, priorInstructions + 'Another local note.\n')
assert((await post('external-study.attach', { ...upgrade, revision: upgradePreview.revision, append: true })).status === 400 &&
  await readExternalFile(kitPath, 'utf8') === '// old tool\n', 'stale update previews leave the installed kit untouched')
const latestPreview = (await post('external-study.preview', upgrade)).json.data
const upgraded = await post('external-study.attach', { ...upgrade, revision: latestPreview.revision, append: true })
assert(upgraded.json.data.id === freshImport.json.data.id &&
  (await readExternalFile(lessonDbPath)).equals(savedKnowledge) &&
  (await readExternalFile(configPath)).equals(savedConfig) &&
  (await readExternalFile(agentsPath, 'utf8')).startsWith('# Custom project rules\r\n') &&
  (await readExternalFile(agentsPath, 'utf8')).endsWith('Keep this trailing note.\nAnother local note.\n') &&
  externalTool(freshWorkspace, ['next', '2']).questions[0].itemId === lessonIds[1],
  'a registered workspace upgrades in place and keeps custom text, config, knowledge and the open round')
assert(externalTool(freshWorkspace, ['answer', lessonRound.roundId, '-'], firstSubmission).recorded === 0 &&
  externalTool(freshWorkspace, ['status']).pendingEvents === 1, 'retrying an answer does not create a second pending event')
await post('external-study.sync', {})
assert(externalTool(freshWorkspace, ['status']).pendingEvents === 0 &&
  (await get('study-tasks')).json.data.find((row) => row.id === freshImport.json.data.taskId).answeredNew === 2,
  'the host imports only the submitted part of a lesson')
const activeLessonTask = (await get('study-tasks')).json.data.find((row) => row.id === freshImport.json.data.taskId)
await post('item.board', { id: activeLessonTask.itemId, column: 'todo' })
const blockedPick = runExternalNode(process.execPath, [kitPath, 'next', '2'], { cwd: freshWorkspace, encoding: 'utf8', windowsHide: true })
assert(externalTool(freshWorkspace, ['status']).scheduled && blockedPick.status !== 0 &&
  /scheduled for later/.test(blockedPick.stderr), 'moving a task on the board immediately pauses even an existing external round')
await post('item.board', { id: activeLessonTask.itemId, column: 'doing' })
assert(!externalTool(freshWorkspace, ['status']).scheduled &&
  externalTool(freshWorkspace, ['next', '2']).roundId === lessonRound.roundId, 'starting the task returns the same unfinished round')
const ended = externalTool(freshWorkspace, ['end-round', lessonRound.roundId])
assert(ended.skipped === 1 && externalTool(freshWorkspace, ['status']).pendingEvents === 0 &&
  externalTool(freshWorkspace, ['pick', '-'], [newCard.ids[0]]).roundId !== lessonRound.roundId,
  'ending a round closes only the remaining questions without creating progress')
const replacementRound = externalTool(freshWorkspace, ['next','1'])
externalTool(freshWorkspace, ['end-round', replacementRound.roundId])
const reissued = externalTool(freshWorkspace, ['pick','-'], [lessonPending.itemId])
assert(reissued.questions[0].hintLevel === 2, 'ending a round does not clear a same-day hint')
const assistedInput = [{ itemId: lessonPending.itemId, answerId: reissued.questions[0].answerId, verdict: 'correct', hintLevel: 0 }]
const submitAssisted = () => externalTool(freshWorkspace, ['answer', reissued.roundId, '-'], assistedInput)
const gradedOnce = submitAssisted()
const repeatedGrade = submitAssisted()
assert(gradedOnce.results[0].correct === null && !gradedOnce.results[0].credited && gradedOnce.progress.answeredNew === 2 &&
  repeatedGrade.recorded === 0 && repeatedGrade.results[0].answerId === gradedOnce.results[0].answerId,
  'assisted success preserves mastery and cannot be regraded by another agent')
await post('external-study.sync', {})
assert((await get('habits')).json.data.practice.hintedCorrect >= 1 &&
  (await get('mistakes')).json.data.some(row => row.itemId === lessonPending.itemId && row.hintLevel === 2),
  'assisted activity reaches habit statistics and hint labels on mistakes')
const restDay = (await get('study-time')).json.data.days.find((row) => row.planned === null).day
externalTool(freshWorkspace, ['week', '-'], [{ day: restDay, minutes: 0 }])
await post('external-study.sync', {})
assert((await get('study-time')).json.data.days.some((row) => row.day === restDay && row.planned === 0),
  'a confirmed external rest day is synchronized as zero minutes')
const earlierBank = new DatabaseSync(join(workspaceMoved, 'learning', 'knowledge.db'))
earlierBank.exec(`
  CREATE TABLE chapters(id TEXT PRIMARY KEY, title TEXT);
  CREATE TABLE points(id TEXT PRIMARY KEY, chapter_id TEXT, title TEXT, detail TEXT, proficiency INTEGER DEFAULT 4, updated_at TEXT);
  INSERT INTO chapters VALUES ('ch-a','Edition A'),('ch-b','Edition B');
  INSERT INTO points VALUES ('legacy','ch-a','Same term','A legacy explanation',7,NULL);
`)
earlierBank.close()
const replayExternal = await call('study_answer', { taskId: oldTask.id, itemId: 'new-question',
  answerId: retryRound.questions[0].answerId, verdict: 'correct' })
assert(replayExternal.answerId === retryRound.questions[0].answerId &&
  (await get('study-tasks')).json.data.find(row => row.id === oldTask.id).answeredToday === detachedTask.answeredToday,
  'a detached workspace cannot re-import an existing external grade through the native path')
const reattach = { path: workspaceMoved, taskId: oldTask.id }
const reattachPreview = (await post('external-study.preview', reattach)).json.data
assert((await post('external-study.attach', { ...reattach, revision: reattachPreview.revision })).status === 200,
  'a disconnected legacy folder can be reopened with its existing task')
const samePoint = { kind: 'point', prompt: 'Same term' }
const chapterImport = externalTool(workspaceMoved, ['add', '-'], [
  { ...samePoint, chapterId: 'ch-a', answer: 'Edition A explanation' },
  { ...samePoint, chapterId: 'ch-b', answer: 'Edition B explanation' },
])
const checkedLegacyBank = new DatabaseSync(join(workspaceMoved, 'learning', 'knowledge.db'), { readOnly: true })
const sameTitleRows = checkedLegacyBank.prepare('SELECT chapter_id,proficiency FROM points ORDER BY chapter_id').all()
checkedLegacyBank.close()
assert(chapterImport.ids[0] === 'legacy' && chapterImport.ids[1] !== 'legacy' &&
  sameTitleRows.map((row) => [row.chapter_id, row.proficiency].join(':')).join(',') === 'ch-a:7,ch-b:4',
  'incremental imports keep the old ID and mastery in one chapter and a distinct item in the other')

// Reproduce the queue failures with an injected sender, without OS toasts.
const { createReminderQueue } = await import('../src/host/reminder-queue.js')
const retryTask = (await post('item.add', { title: 'Isolated reminder retry' })).json.data
const queueDb = new DatabaseSync(dbPath)
const previousQueueIds = queueDb.prepare('SELECT id FROM notifications').all()
for (const { id } of previousQueueIds) queueDb.prepare('UPDATE notifications SET host_notified=1,delivered_at=? WHERE id=?').run(new Date().toISOString(), id)
let accepted = false
let deliveries = 0
let queueId = 0
const queue = createReminderQueue(queueDb, { readSettings: () => ({}), newId: () => `test-queue-${++queueId}`,
  send: async () => { deliveries++; return { sent: accepted } } })
const attemptAt = new Date()
queue.enqueue(retryTask, attemptAt, 'long')
for (let attempt = 0; attempt < 3; attempt++) await queue.deliver(attemptAt)
assert(deliveries === 3 && !queue.waiting(retryTask.id, attemptAt) && queue.pending(attemptAt).some((note) => note.browserFallback),
  'exhausted OS attempts allow a new scheduled cycle and retain a browser fallback until then')
accepted = true
queue.enqueue(retryTask, new Date(attemptAt.getTime() + 60_000), 'long')
await queue.deliver(new Date(attemptAt.getTime() + 60_000))
assert(deliveries === 4 && queue.pending(attemptAt).filter((note) => note.itemId === retryTask.id).length === 1,
  'a recovered system receives one fresh reminder without a duplicate browser fallback')
queue.enqueue(retryTask, attemptAt, 'long')
await post('item.complete', { id: retryTask.id })
await post('item.complete', { id: retryTask.id, done: false })
await queue.deliver(attemptAt)
assert(deliveries === 4 && !queue.pending(attemptAt).some((note) => note.itemId === retryTask.id),
  'completing and reopening a task cannot revive its old reminder')
const otherQueueDb = new DatabaseSync(dbPath)
let releaseDelivery
let startedDeliveries = 0
const peerQueue = createReminderQueue(otherQueueDb, { readSettings: () => ({}), newId: () => 'peer-note',
  send: (_title, _body, id) => {
    startedDeliveries++
    assert(id === 'peer-note', 'the native sender receives a stable reminder ID')
    return new Promise((resolve) => { releaseDelivery = resolve })
  } })
peerQueue.enqueue(retryTask, attemptAt, 'long')
const inFlight = peerQueue.deliver(attemptAt)
await queue.deliver(attemptAt)
assert(startedDeliveries === 1 && deliveries === 4, 'two SQLite connections cannot submit the same OS notification during handover')
const claimAt = attemptAt.toISOString()
assert(queue.acknowledge(['peer-note', 'peer-note'], claimAt).length === 1 &&
  peerQueue.acknowledge(['peer-note'], claimAt).length === 0, 'only one open panel can display a reminder')
releaseDelivery({ sent: false })
await inFlight
accepted = false
await queue.deliver(attemptAt)
await queue.deliver(attemptAt)
const firstFallback = queue.claimSystem('peer-note', attemptAt)
assert(firstFallback && !peerQueue.claimSystem('peer-note', attemptAt),
  'only one browser fallback can claim a failed system delivery')
const recoveredFallback = peerQueue.claimSystem('peer-note', new Date(attemptAt.getTime() + 61000))
assert(recoveredFallback && !queue.finishSystem('peer-note', firstFallback, true) &&
  peerQueue.finishSystem('peer-note', recoveredFallback, true) && queue.pending(attemptAt).length === 0,
  'an expired claim can be recovered once and its previous owner cannot overwrite the result')
peerQueue.close()
otherQueueDb.close()
queue.close()
queueDb.close()

const monthly = { dueAt: new Date(2027, 0, 31, 9).toISOString(), recurrence: { freq: 'monthly' } }
const monthlyTask = (await post('item.add', { title: 'Month-end test', ...monthly })).json.data
await post('item.complete', { id: monthlyTask.id })
assert(latestPeriodicReminder(monthly, new Date(2027, 1, 28, 10)) === new Date(2027, 1, 28, 9).getTime() &&
  latestPeriodicReminder(monthly, new Date(2027, 2, 30, 10)) === new Date(2027, 1, 28, 9).getTime() &&
  latestPeriodicReminder(monthly, new Date(2027, 2, 31, 10)) === new Date(2027, 2, 31, 9).getTime(),
  'monthly reminders use the last day of shorter months and resume the configured date later')
const weekly = { startAt: new Date(2027, 0, 4, 18).toISOString(), recurrence: { freq: 'weekly', interval: 2 } }
assert(latestPeriodicReminder(weekly, new Date(2027, 0, 18, 17)) === new Date(2027, 0, 4, 18).getTime() &&
  latestPeriodicReminder(weekly, new Date(2027, 0, 18, 19)) === new Date(2027, 0, 18, 18).getTime(),
  'weekly reminders honor the original local time and a configured interval')

const delayedWorkspace = freshImport.json.data
const delayedTask = (await get('study-tasks')).json.data.find((task) => task.id === delayedWorkspace.taskId)
externalTool(freshWorkspace, ['finish']) // Journaled before the user's reschedule, synced afterwards.
await post('studytask.schedule', { id: delayedTask.id, future: true, startAt: new Date(Date.now() + 3600000).toISOString() })
await post('external-study.sync', {})
assert((await get('study-tasks')).json.data.find((task) => task.id === delayedTask.id).state === 'todo' &&
  (await get('snapshot')).json.data.items.find((item) => item.id === delayedTask.itemId).derived.boardColumn === 'todo',
  'late external completion never overrides a later future schedule or puts its board card in completed')

const groupRoot = join(home, 'Group learning')
const parent = (await post('study-group.create', { title: 'Group study', root: groupRoot })).json.data
const courseRoot = join(home, 'Independent course')
await mkdir(join(courseRoot, 'learning'), { recursive: true })
await writeFixtureFile(join(courseRoot, 'handout.txt'), 'Preserve the course handout')
const course = (await post('studytask.register', { title: 'Independent course', workspacePath: courseRoot, template: 'tree' })).json.data
const joined = await post('study-group.attach', { id: parent.id, taskId: course.id })
assert(joined.status === 200, 'an existing course can join the parent group: ' + (joined.json.error || ''))
const migrated = joined.json.data.tasks[0]
assert(migrated.id === course.id && migrated.workspacePath === join(groupRoot, 'Independent course') &&
  await readFixtureFile(join(migrated.workspacePath, 'handout.txt'), 'utf8') === 'Preserve the course handout' &&
  existsSync(join(courseRoot, 'handout.txt')) && existsSync(join(groupRoot, 'AGENTS.md')),
  'group migration copies complete course content and keeps the same task and backup')
const parentExec = { agent: { session: { id: 'parent-group', preset: 'study-teach' } } }
const sampleOnly = await getAgentSample({}, { agent: { session: {
  id: 'sample-only', preset: 'study-teach', header: { cwd: groupRoot },
} } })
assert(sampleOnly.content === samples.group && !(await get('study-groups')).json.data.find((g) => g.id === parent.id).sessionId,
  'automatic sample selection recognizes the group folder without binding the conversation')
const boundGroup = await tools.get('study_group_status').definition.execute({ workspacePath: groupRoot }, parentExec)
assert((await getAgentSample({}, parentExec)).kind === 'group' &&
  (await getAgentSample({ kind: 'course' }, parentExec)).content === samples.course,
  'a bound parent gets the group example by default and can request the course example')
assert(boundGroup.group.id === parent.id && boundGroup.group.sessionId === 'parent-group',
  'an existing learning preset session can bind a parent folder')
const kit = join(migrated.workspacePath, '.dsh-study', 'study.mjs')
const courseTool = tools.get('study_group_course').definition
const courseArgs = { workspacePath: groupRoot, taskId: course.id }
const outsideOptions = { cwd: migrated.workspacePath, encoding: 'utf8', windowsHide: true }
const defaultsResult = runExternalNode(process.execPath, [kit, 'acquire'], outsideOptions)
assert(migrated.dshOnly && defaultsResult.status !== 0 &&
  !(await get('external-studies')).json.data.some((row) => row.taskId === course.id),
  'a newly moved child is managed by its parent and hidden from the external workspace list')
const parentOnlyStatus = await courseTool.execute({ ...courseArgs, operation: 'status' }, parentExec)
assert(parentOnlyStatus.grouped, 'the bound parent can use the default managed course immediately')
const separateManagement = await post('study-group.management', { id: parent.id, taskId: course.id, externalManagement: true })
const separatelyManaged = separateManagement.json.data.tasks.find((row) => row.id === course.id)
assert(separateManagement.status === 200 && separatelyManaged.workspacePath === migrated.workspacePath &&
  separatelyManaged.externalWorkspaceId === migrated.externalWorkspaceId && !separatelyManaged.dshOnly &&
  (await get('external-studies')).json.data.some((row) => row.taskId === course.id),
  'explicit separate management reuses the same child identity and directory')
const attempts = await Promise.all([1, 2].map(() => new Promise((resolve, reject) => {
  const child = startExternalNode(process.execPath, [kit, 'acquire'], { cwd: migrated.workspacePath, windowsHide: true });
  let stdout = ''
  let stderr = ''
  child.stdout.setEncoding('utf8').on('data', (data) => { stdout += data })
  child.stderr.setEncoding('utf8').on('data', (data) => { stderr += data })
  child.on('error', reject)
  child.on('close', (code) => resolve({ code, stdout, stderr }))
})))
assert(attempts.filter((result) => result.code === 0).length === 1 &&
  attempts.some((result) => result.code !== 0 && /another agent/.test(result.stderr)),
  'two simultaneous processes cannot both acquire the same course')
const firstHolder = JSON.parse(attempts.find((result) => result.code === 0).stdout).holder
const competing = runExternalNode(process.execPath, [kit, 'acquire'], { cwd: migrated.workspacePath, encoding: 'utf8', windowsHide: true })
assert(competing.status !== 0 && competing.stderr.includes('another agent'), 'concurrent assistants may not acquire the same course')
const withLease = (token, args, input) => {
  const result = runExternalNode(process.execPath, [kit, ...args], {
    cwd: migrated.workspacePath, env: { ...process.env, LP_STUDY_HOLDER: token }, input: input && JSON.stringify(input),
    windowsHide: true, encoding: 'utf8',
  })
  assert(result.status === 0, 'grouped course tool ' + args[0] + ' ' + result.stderr)
  return JSON.parse(result.stdout)
}
const points = withLease(firstHolder, ['add', '-'], [
  { kind: 'point', prompt: 'Example topic', answer: 'Example answer' },
  { kind: 'point', prompt: 'Another topic', answer: 'Another answer' },
])
const groupRound = withLease(firstHolder, ['pick', '-'], points.ids)
const firstAnswer = [{ itemId: points.ids[0], verdict: 'correct' }]
assert(withLease(firstHolder, ['answer', groupRound.roundId, '-'], firstAnswer).recorded === 1, 'the first agent can submit part of a round')
withLease(firstHolder, ['release'])
const secondHolder = externalTool(migrated.workspacePath, ['acquire']).holder
const remainingQuestions = withLease(secondHolder, ['next', '1'])
assert(remainingQuestions.roundId === groupRound.roundId && remainingQuestions.questions.length === 1 &&
  remainingQuestions.questions[0].itemId === points.ids[1], 'handoff resumes only the unanswered question in the original round')
const staleWriter = runExternalNode(process.execPath, [kit, 'next', '1'], {
  ...outsideOptions, env: { ...process.env, LP_STUDY_HOLDER: firstHolder },
})
assert(staleWriter.status !== 0 && staleWriter.stderr.includes('another agent'), 'the first holder cannot write after handing off')
const selectToday = tools.get('study_group_today').definition
const selectedByAgent = await selectToday.execute({ workspacePath: groupRoot, taskIds: [course.id] }, parentExec)
assert(!selectedByAgent.doneToday && selectedByAgent.selectedTaskIds[0] === course.id &&
  (await get('study-groups')).json.data.find((row) => row.id === parent.id).selectedTaskIds[0] === course.id,
  'the agent can choose today’s courses and the plugin reads the same selection')
await rejects(
  () => selectToday.execute({ workspacePath: groupRoot, taskIds: [] }, { agent: { session: { id: 'another-parent', preset: 'study-teach' } } }),
  /绑定另一条/, 'an unrelated DSH agent cannot change the parent course selection',
)
const preparedExternal = externalTool(workspaceMoved, ['pick', '-'], ['retained'])
const activeBankWriter = new DatabaseSync(join(workspaceMoved, 'learning', 'knowledge.db'))
activeBankWriter.exec('BEGIN IMMEDIATE')
try {
  const blockedMove = await post('study-group.attach', { id: parent.id, taskId: oldTask.id, externalManagement: true })
  const oldConfig = JSON.parse(await readExternalFile(join(workspaceMoved, '.dsh-study', 'workspace.json'), 'utf8'))
  assert(blockedMove.status === 400 && /正在写入/.test(blockedMove.json.error) && oldConfig.active &&
    !existsSync(join(groupRoot, basename(workspaceMoved))), 'a concurrent answer blocks migration and the original folder is unfrozen')
} finally {
  activeBankWriter.exec('ROLLBACK')
  activeBankWriter.close()
}
const movedExternal = await post('study-group.attach', { id: parent.id, taskId: oldTask.id, externalManagement: true })
assert(movedExternal.status === 200, 'an existing external course migrates into the group: ' + (movedExternal.json.error || ''))
const otherCourse = movedExternal.json.data.tasks.find((task) => task.id === oldTask.id)
const oldExternalConfig = JSON.parse(await readExternalFile(join(workspaceMoved, '.dsh-study', 'workspace.json'), 'utf8'))
const otherLease = externalTool(otherCourse.workspacePath, ['acquire']).holder
const otherKit = join(otherCourse.workspacePath, '.dsh-study', 'study.mjs')
const otherRun = runExternalNode(process.execPath, [otherKit, 'next', '1'], {
  cwd: otherCourse.workspacePath, env: { ...process.env, LP_STUDY_HOLDER: otherLease }, encoding: 'utf8', windowsHide: true,
})
assert(otherRun.status === 0 && JSON.parse(otherRun.stdout).roundId === preparedExternal.roundId &&
  !oldExternalConfig.active && otherCourse.externalWorkspaceId === oldExternalConfig.id,
  'separate courses can be held in parallel and a migrated external course keeps its identity and open round')
assert(withLease(secondHolder, ['answer', groupRound.roundId, '-'], firstAnswer).recorded === 0,
  'a submission retried by the next agent is not counted twice')
withLease(secondHolder, ['answer', groupRound.roundId, '-'], [{ itemId: points.ids[1], verdict: 'correct' }])
withLease(secondHolder, ['finish'])
await post('external-study.sync', {})
assert((await get('study-groups')).json.data.find((row) => row.id === parent.id).doneToday, 'completed course rolls up exactly once')
const restricted = await post('study-group.restrict', { id: parent.id, taskId: course.id })
assert(restricted.status === 200 && restricted.json.data.tasks.find((row) => row.id === course.id).dshOnly,
  'restricting external use retains the child in its parent group')
assert(!(await get('external-studies')).json.data.some((row) => row.taskId === course.id) &&
  (await get('external-studies')).json.data.some((row) => row.taskId === oldTask.id),
  'only the restricted course is removed from the external management list')
const externalDenied = runExternalNode(process.execPath, [kit, 'next', '1'], { cwd: migrated.workspacePath,
  env: { ...process.env, LP_STUDY_HOLDER: secondHolder }, encoding: 'utf8', windowsHide: true })
assert(externalDenied.status !== 0 && externalDenied.stderr.includes('parent study conversation only'), 'an existing external holder loses write access')
const parentLease = await courseTool.execute({ ...courseArgs, operation: 'acquire' }, parentExec)
const competingParent = { agent: { id: 'next-agent', session: parentExec.agent.session } }
await rejects(() => courseTool.execute({ ...courseArgs, operation: 'acquire' }, competingParent),
  /another agent/, 'a second DSH holder also cannot replace the live holder')
const viaParent = await courseTool.execute({ ...courseArgs, operation: 'status' }, parentExec)
assert(parentLease.holder && viaParent.doneToday && viaParent.answeredNew === 2,
  'the bound DSH parent can access a restricted course with its progress intact')
await courseTool.execute({ ...courseArgs, operation: 'release', holder: parentLease.holder }, parentExec)
const nextParentLease = await courseTool.execute({ ...courseArgs, operation: 'acquire' }, competingParent)
assert(nextParentLease.holder !== parentLease.holder, 'a new DSH holder can acquire after handoff')
await courseTool.execute({ ...courseArgs, operation: 'release', holder: nextParentLease.holder }, parentExec)
const nestedCourse = join(groupRoot, 'Already nested course')
await mkdir(join(nestedCourse, 'learning'), { recursive: true })
const nestedKnowledge = join(nestedCourse, 'learning', 'knowledge.db')
const nestedDatabase = new DatabaseSync(nestedKnowledge)
nestedDatabase.exec('CREATE TABLE fixture(id INTEGER PRIMARY KEY)')
nestedDatabase.close()
const { chmod, stat } = await import('node:fs/promises')
await chmod(nestedKnowledge, 0o444)
await writeFixtureFile(join(nestedCourse, 'notes.md'), 'Existing course notes')
const nestedTask = (await post('studytask.register', { title: 'Already nested', workspacePath: nestedCourse, template: 'tree' })).json.data
const nestedJoined = await post('study-group.attach', { id: parent.id, taskId: nestedTask.id })
assert(nestedJoined.status === 200 && nestedJoined.json.data.tasks.some((task) => task.id === nestedTask.id &&
  task.dshOnly && task.workspacePath === nestedCourse) &&
  await readFixtureFile(join(nestedCourse, 'notes.md'), 'utf8') === 'Existing course notes' &&
  Boolean((await stat(nestedKnowledge)).mode & 0o200),
  'a course already under the parent is added in place and its sealed knowledge base is made usable by the course tool')
const shareGroupForm = { path: groupRoot, groupId: parent.id, share: true }
const groupSharePreview = (await post('external-study.preview', shareGroupForm)).json.data
assert(groupSharePreview?.needsApproval && groupSharePreview.preview.includes('group.mjs'), 'sharing previews the parent’s agent instructions')
const sharedGroup = await post('external-study.attach', { ...shareGroupForm, revision: groupSharePreview.revision, append: true })
assert(sharedGroup.status === 200 && (await get('external-studies')).json.data.some((row) => row.groupId === parent.id) &&
  !(await get('external-studies')).json.data.some((row) => row.taskId === nestedTask.id),
  'sharing a parent shows the group and keeps its default courses attached only through the parent: ' + (sharedGroup.json.error || ''))
const parentRulesPath = join(groupRoot, 'AGENTS.md')
const parentBefore = await readExternalFile(parentRulesPath, 'utf8')
assert(parentBefore.includes(samples.group) && parentBefore.includes('<!-- BEGIN DSH STUDY GROUP -->'),
  'the shared group example matches installation and is separate from the base group instructions')
const groupUpgrade = { groupId: parent.id, path: groupRoot, refreshId: sharedGroup.json.data.id }
const presetLocalNotes = '### 本机补充说明\r\n\r\nPersonal fixture line.'
const oldPreset = '<!-- BEGIN DSH LEARNING PRESET -->\nprevious group instructions\n' + presetLocalNotes + '\r\n<!-- END DSH LEARNING PRESET -->'
const editedParent = parentBefore.replace(samples.group, oldPreset) + '\n# Local end note\n'
await writeExternalFile(parentRulesPath, editedParent)
const groupUpgradePreview = (await post('external-study.preview', groupUpgrade)).json.data
assert(groupUpgradePreview.needsApproval && groupUpgradePreview.preview === 'AGENTS.md\n\n' + samples.group &&
  (await post('external-study.attach', { ...groupUpgrade, revision: groupUpgradePreview.revision })).status === 400 &&
  await readExternalFile(parentRulesPath, 'utf8') === editedParent,
  'refreshing a group always shows the new instructions and requires confirmation')
assert((await post('external-study.preview', { ...groupUpgrade, refreshId: 'different' })).status === 400 &&
  JSON.stringify((await get('external-study.samples')).json.data) === JSON.stringify(samples),
  'an invalid group refresh cannot change the link and samples never include local text')
const groupUpgradeResult = await post('external-study.attach', { ...groupUpgrade, revision: groupUpgradePreview.revision, append: true })
const expectedParent = parentBefore.replace(samples.group, samples.group + '\n\n' + presetLocalNotes) + '\n# Local end note\n'
assert(groupUpgradeResult.status === 200 && await readExternalFile(parentRulesPath, 'utf8') === expectedParent,
  'group updates preserve group instructions and local notes, moving legacy supplements outside the managed block')
const repeatGroupPreview = (await post('external-study.preview', groupUpgrade)).json.data
assert((await post('external-study.attach', { ...groupUpgrade, revision: repeatGroupPreview.revision, append: true })).status === 200 &&
  await readExternalFile(parentRulesPath, 'utf8') === expectedParent,
  'a second update does not duplicate managed instructions or notes')
const { randomUUID: makeCourseRequestId } = await import('node:crypto')
const groupCourseInput = { groupId: parent.id, title: 'New planned course', future: true, requestId: makeCourseRequestId() }
const groupCourse = await post('study-group.course.create', groupCourseInput)
const groupCourseRetry = await post('study-group.course.create', groupCourseInput)
assert(groupCourse.status === 200 && groupCourse.json.data.parentGroupId === parent.id &&
  groupCourse.json.data.dshOnly && groupCourse.json.data.scheduled &&
  dirname(groupCourse.json.data.workspacePath) === groupRoot && groupCourseRetry.json.data.id === groupCourse.json.data.id &&
  !(await get('external-studies')).json.data.some((row) => row.taskId === groupCourse.json.data.id),
  'creating a future course directly in a shared group uses a child folder and does not create a direct entry')
const pickedCourseRoot = join(groupRoot, 'Existing course folder')
await mkdir(pickedCourseRoot)
await writeFixtureFile(join(pickedCourseRoot, 'notes.md'), 'Keep these notes')
const pickedCourse = await post('study-group.course.create', { groupId: parent.id, title: 'Picked folder', workspacePath: pickedCourseRoot })
assert(pickedCourse.status === 200 && pickedCourse.json.data.workspacePath === pickedCourseRoot && pickedCourse.json.data.dshOnly &&
  await readFixtureFile(join(pickedCourseRoot, 'notes.md'), 'utf8') === 'Keep these notes',
  'a course can be created in an existing direct subfolder without changing its files')
const rejectedGroupCourse = await post('study-group.course.create', { groupId: parent.id, title: 'Outside the group', workspacePath: courseRoot })
assert(rejectedGroupCourse.status === 400 && !(await get('study-tasks')).json.data.some((task) => task.title === 'Outside the group'),
  'a directory outside the group cannot leave a partial task behind')
const groupKit = join(groupRoot, '.dsh-study', 'group.mjs')
const groupExternal = (args, input, holder = '') => {
  const result = runExternalNode(process.execPath, [groupKit, ...args], {
    cwd: groupRoot, windowsHide: true, encoding: 'utf8', input: input === undefined ? undefined : JSON.stringify(input),
    env: { ...process.env, LP_STUDY_HOLDER: holder },
  })
  assert(result.status === 0, 'parent helper ' + args.join(' ') + ': ' + result.stderr)
  return JSON.parse(result.stdout)
}
assert(groupExternal(['status']).tasks.some((row) => row.id === nestedTask.id), 'the parent helper lists existing courses')
assert(groupExternal(['status']).tasks.some((row) => row.id === groupCourse.json.data.id && !row.missing && row.scheduled),
  'a parent agent sees newly created future courses immediately')
const plannedCourseId = groupCourse.json.data.id
assert((await post('studytask.schedule', { id: plannedCourseId, future: false })).status === 200 &&
  groupExternal(['status']).tasks.some((row) => row.id === plannedCourseId && !row.scheduled),
  'starting a future course updates the shared group immediately')
events.get('agent/created')({ agent: { session: { id: 'parent-group', preset: 'study-teach', cwd: groupRoot } } })
const parentBeat = Date.now() - 30000
await beat('parent-group', 'group-audit', true, new Date(parentBeat).toISOString())
await beat('parent-group', 'group-audit', false, new Date(parentBeat + 12000).toISOString())
assert((await get('habits')).json.data.sessions.some((session) => session.title === parent.title && session.seconds === 12),
  'DSH group sessions are named in measured study activity without multiplying their duration by course count')
const goalsBeforeSelection = (await get('habits')).json.data.studyGoalDays
assert((await post('study-group.today', { id: parent.id, taskIds: [plannedCourseId] })).status === 200 &&
  (await get('habits')).json.data.studyGoalDays === goalsBeforeSelection + 1,
  'selected group goals are included in completion habits before an answer is recorded')
const refreshLocalTip = async () => {
  return (await refreshTip()).json.data.text
}
assert((await refreshLocalTip()).includes(groupCourseInput.title), 'local study advice prioritizes the selected group course')
const beforeDeferral = groupExternal(['status'])
assert((await post('item.board', { id: groupCourse.json.data.itemId, column: 'todo' })).status === 200,
  'the planning board accepts a group course in the to-do column')
const deferredGroup = groupExternal(['status'])
assert(deferredGroup.tasks.some((task) => task.id === plannedCourseId && task.scheduled) &&
  !deferredGroup.selectedTaskIds.includes(plannedCourseId) && deferredGroup.revision > beforeDeferral.revision &&
  (await get('habits')).json.data.studyGoalDays === goalsBeforeSelection,
  'board deferral updates external scheduling and clears the active study day selection')
assert((await post('item.board', { id: groupCourse.json.data.itemId, column: 'doing' })).status === 200 &&
  groupExternal(['status']).tasks.some((task) => task.id === plannedCourseId && !task.scheduled) &&
  !(await refreshLocalTip()).includes(groupCourseInput.title),
  'bringing a course back starts it immediately without putting it back in today’s selected goals')
const shelfFolderBefore = join(groupRoot, 'Shelf before relinking')
const shelfFolderAfter = join(groupRoot, 'Shelf after relinking')
await mkdir(shelfFolderBefore)
await mkdir(shelfFolderAfter)
await writeFixtureFile(join(shelfFolderBefore, 'before.txt'), 'Prior listing')
await writeFixtureFile(join(shelfFolderAfter, 'after.txt'), 'Current listing')
const groupedShelf = (await post('shelf.add', { kind: 'dir', path: shelfFolderBefore })).json.data
await post('studytask.materials', { id: plannedCourseId, shelfIds: [groupedShelf.id] })
const groupedMistake = await post('mistake.add', { taskId: plannedCourseId, question: 'A cited exercise', answer: 'A complete answer',
  sources: [{ shelfId: groupedShelf.id, file: 'exercise.pdf', pdfPage: 7, bookPage: '11' }] })
assert(groupedMistake.status === 200 && groupedMistake.json.data.sources[0].path === shelfFolderBefore,
  'adding a mistake fills its exact citation from the registered shelf item')
await post('shelf.update', { id: groupedShelf.id, patch: { path: shelfFolderAfter } })
const movedShelf = (await get('shelf')).json.data.find((item) => item.id === groupedShelf.id)
assert(movedShelf.listing.includes('after.txt') && !movedShelf.listing.includes('before.txt') &&
  groupExternal(['course', plannedCourseId, 'status']).shelf.some((shelf) => shelf.id === groupedShelf.id && shelf.path === shelfFolderAfter),
  'changing a shelf folder rebuilds its listing and updates the attached course snapshot')
await post('shelf.delete', { id: groupedShelf.id })
assert(!groupExternal(['course', plannedCourseId, 'status']).shelf.some((shelf) => shelf.id === groupedShelf.id) &&
  existsSync(join(shelfFolderAfter, 'after.txt')), 'removing a shelf link updates the course without removing the source file')
const citationBrief = (await post('mistake.brief', { id: groupedMistake.json.data.id })).json.data.prompt
assert(citationBrief.includes(shelfFolderBefore) && citationBrief.includes('exercise.pdf') && citationBrief.includes('PDF 第 7 页') &&
  citationBrief.includes('印刷页 11'), 'a stored mistake retains its exact citation after the shelf is relocated and removed')
const pickedCourseId = pickedCourse.json.data.id
const pickedManifest = join(pickedCourseRoot, '.dsh-study', 'workspace.json')
await renameExternalFolder(pickedManifest, pickedManifest + '.backup')
try {
  assert((await get('study-groups')).json.data.find((row) => row.id === parent.id).tasks.some((row) => row.id === pickedCourseId && row.missing) &&
    groupExternal(['status']).tasks.some((row) => row.id === pickedCourseId && row.missing) &&
    (await post('study-group.today', { id: parent.id, taskIds: [pickedCourseId] })).status === 400,
    'a course without its manifest is unavailable on both sides and cannot be newly selected today')
} finally {
  await renameExternalFolder(pickedManifest + '.backup', pickedManifest)
}
const pickedSelection = await post('study-group.today', { id: parent.id, taskIds: [pickedCourseId] })
const pickedRevision = groupExternal(['status']).revision
const removedGroupCourse = await post('studytask.delete', { id: pickedCourseId })
const afterCourseRemoval = groupExternal(['status'])
assert(pickedSelection.status === 200 && removedGroupCourse.status === 200 &&
  !afterCourseRemoval.tasks.some((row) => row.id === pickedCourseId) && !afterCourseRemoval.selectedTaskIds.includes(pickedCourseId) &&
  afterCourseRemoval.revision > pickedRevision && !JSON.parse(await readExternalFile(pickedManifest, 'utf8')).active &&
  await readFixtureFile(join(pickedCourseRoot, 'notes.md'), 'utf8') === 'Keep these notes',
  'deleting a group course clears its selection and share while retaining its files')
const sharedBeforeGroupingRoot = join(home, 'Shared before grouping')
await mkdir(sharedBeforeGroupingRoot)
const sharedBeforeGrouping = (await post('studytask.create', { title: 'Shared before grouping', workspacePath: sharedBeforeGroupingRoot })).json.data
const standaloneShare = { taskId: sharedBeforeGrouping.id, path: sharedBeforeGroupingRoot, share: true }
const standalonePreview = (await post('external-study.preview', standaloneShare)).json.data
const standaloneAttached = await post('external-study.attach', { ...standaloneShare, revision: standalonePreview.revision, append: true })
assert(standaloneAttached.status === 200,
  'a planned course can be shared before it joins a group')
const oldCourseLease = externalTool(sharedBeforeGroupingRoot, ['acquire']).holder
const oldCourseWorkspace = standaloneAttached.json.data.id
const groupJoin = await post('study-group.attach', { id: parent.id, taskId: sharedBeforeGrouping.id })
const movedCourse = groupJoin.json.data?.tasks.find((row) => row.id === sharedBeforeGrouping.id)
assert(groupJoin.status === 200 && movedCourse?.dshOnly && !movedCourse.shared && movedCourse.externalWorkspaceId === oldCourseWorkspace &&
  !(await get('external-studies')).json.data.some((row) => row.taskId === sharedBeforeGrouping.id),
  'joining an already shared course transfers it to group management by default and preserves its workspace identity')
const newCourseLease = groupExternal(['course', sharedBeforeGrouping.id, 'acquire']).holder
assert(newCourseLease && newCourseLease !== oldCourseLease, 'a shared group can take over from the retired standalone folder immediately')
groupExternal(['course', sharedBeforeGrouping.id, 'release'], undefined, newCourseLease)
const requestTool = async (root, script, name, payload) => {
  const args = name === 'tools' ? ['tools'] : ['call', name, ...(payload === undefined ? [] : ['-'])]
  const child = startExternalNode(process.execPath, [script, ...args], { cwd: root, windowsHide: true })
  let stdout = '', stderr = ''
  child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk })
  child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk })
  let closed = false
  const done = new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('close', (code) => { closed = true; resolve(code) })
  })
  child.stdin.end(payload === undefined ? undefined : JSON.stringify(payload))
  const queue = join(root, '.dsh-study', 'tool-requests')
  for (let i = 0; i < 100 && !closed; i++) {
    if (existsSync(queue) && readdirSync(queue).some((file) => file.endsWith('.request.json'))) {
      await post('external-study.sync', {})
      break
    }
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  assert(await done === 0, 'external bridge ' + name + ': ' + stderr)
  return JSON.parse(stdout)
}
const externalPermissions = (id, capability, enabled = true) => post('external-study.permissions', { id, capability, enabled })
await checkCourseManagement({ home, tools, post, get, requestTool, assert, courseManagementTools })
const profileView = async () => (await get('study-profile')).json.data
const profilePermission = (consumer, kind, enabled = true) => post('study-profile.permission', { consumer, kind, enabled })
const externalProfile = (kind, access, enabled = true) => post('study-profile.external', { id: parent.id, kind, access, enabled })
const profileEntry = { kind: 'longTerm', topic: 'Recall practice', summary: 'Useful after review',
  basis: 'observed', evidence: 'Observed during fixtures', observedOn: '2026-11-26', expectedRevision: 0 }
assert(Object.keys(await call('study_profile_read')).length === 0 && (await profileView()).pending.length === 0,
  'profile permissions are off by default')
assert((await post('study-profile.edit', profileEntry)).status === 200 && Object.keys(await call('study_profile_read')).length === 0,
  'owner profile editing does not grant DSH access')
assert((await profilePermission('dsh', 'recent')).status === 200 && !('longTerm' in await call('study_profile_read')),
  'DSH can read only its authorized profile categories')
const recentEntry = { ...profileEntry, kind: 'recent', topic: 'Current lesson' }
assert((await call('study_profile_update', recentEntry)).source.kind === 'dsh', 'an opted-in DSH learning preset can update a profile')
await rejects(() => call('study_profile_update', recentEntry), /已更新/, 'a stale DSH update cannot replace a newer entry')
assert((await profilePermission('dsh', 'longTerm')).status === 200, 'the owner can authorize DSH to maintain the long-term profile')
await rejects(() => call('study_profile_update', { ...profileEntry, expectedRevision: 1 }), /用户确认/,
  'automatic updates preserve entries edited by the owner')
assert((await externalProfile('longTerm', 'submit')).status === 200 && groupExternal(['status']).profileShared &&
  !Object.hasOwn(groupExternal(['status']), 'profileGrant'), 'the group can submit using a dedicated scope without exposing the credential')
const profileTools = (await requestTool(groupRoot, groupKit, 'tools')).data.tools
assert(profileTools.map(({ name }) => name).join() === 'study_profile_update', 'a submission-only workspace discovers only the submission tool')
assert(!('longTerm' in (await requestTool(groupRoot, groupKit, 'study_profile_read', {})).data), 'submission authority cannot read the profile')
const proposedProfile = await requestTool(groupRoot, groupKit, 'study_profile_update', { ...profileEntry, summary: 'Suggestion before review' })
assert(proposedProfile.ok && (await profileView()).profiles.longTerm.entries[0].summary === profileEntry.summary &&
  (await profileView()).pending[0].id === proposedProfile.data.id, 'an external suggestion stays out of active profiles until accepted')
assert((await externalProfile('longTerm', 'read')).status === 200, 'profile read access can be approved separately')
const externallyVisible = (await requestTool(groupRoot, groupKit, 'study_profile_read', {})).data
assert(externallyVisible.longTerm.entries[0].summary === profileEntry.summary && !('evidence' in externallyVisible.longTerm.entries[0]) &&
  !('recent' in externallyVisible), 'external reads return only authorized accepted summaries')
assert((await post('study-profile.review', { id: proposedProfile.data.id, action: 'accept', expectedRevision: 0 })).status === 409,
  'review requires the current owner-visible profile revision')
assert((await post('study-profile.review', { id: proposedProfile.data.id, action: 'accept', expectedRevision: 1,
  entry: { summary: 'Edited by owner during review' } })).status === 200 &&
  (await profileView()).profiles.longTerm.entries[0].summary === 'Edited by owner during review', 'review can edit a suggestion before accepting it')
const outstanding = await requestTool(groupRoot, groupKit, 'study_profile_update', { ...profileEntry, topic: 'Pending change' })
assert(outstanding.ok && (await externalProfile('longTerm', 'submit', false)).status === 200 &&
  !(await profileView()).pending.length, 'revoking submissions drops their pending changes and leaves the read grant alone')
assert((await requestTool(groupRoot, groupKit, 'study_profile_read', {})).data.longTerm.entries.length === 1 &&
  (await externalProfile('longTerm', 'read', false)).status === 200 && !groupExternal(['status']).profileShared,
  'revoking the final profile permission removes the dedicated external scope')
assert((await post('study-profile.remove', { kind: 'longTerm', expectedRevision: 2, confirm: true })).status === 200 &&
  !(await profileView()).profiles.longTerm.entries.length, 'clearing the profile removes approved content')
const missingHabits = runExternalNode(process.execPath, [groupKit, 'habits'], { cwd: groupRoot, encoding: 'utf8', windowsHide: true })
assert(missingHabits.status !== 0 && missingHabits.stderr.includes('not shared'),
  'sharing a parent never shares private habit data without authorization')
assert((await externalPermissions(parent.id, 'habits')).status === 200, 'the owner can share a group habit summary separately')
const approvedHabits = groupExternal(['habits'])
assert(approvedHabits.windowDays === 14 && !Object.hasOwn(approvedHabits, 'sessions') &&
  !Object.hasOwn(approvedHabits, 'hours') && !groupExternal(['status']).toolsShared,
  'habit sharing exposes an anonymized summary and leaves the broader tools disabled')
assert((await externalPermissions(parent.id, 'planning')).status === 200, 'the owner can authorize planning for the group independently')
const planningStatus = groupExternal(['status'])
const planningCatalog = (await requestTool(groupRoot, groupKit, 'tools')).data.tools
assert(planningStatus.planningShared && !planningStatus.toolsShared && !Object.hasOwn(planningStatus, 'planningGrant') &&
  planningCatalog.length === 12 && planningCatalog.some((tool) => tool.name === 'planner_calendar') &&
  !planningCatalog.some((tool) => tool.name.startsWith('study_') || tool.name === 'planner_reset'),
  'planning-only discovery exposes the native planning tools without revealing a grant or study tools')
const fixtureStart = new Date(2026, 10, 26, 14).toISOString()
const agentPlan = await requestTool(groupRoot, groupKit, 'item_add', { title: 'External calendar fixture', startAt: fixtureStart })
const agentCalendar = await requestTool(groupRoot, groupKit, 'planner_calendar', { from: '2026-11-26', to: '2026-11-26' })
assert(agentPlan.ok && agentCalendar.data.items.some((item) => item.id === agentPlan.data.id && item.day === '2026-11-26'),
  'the external planner can create a start-only task and read it by calendar date')
assert((await call('planner_calendar', { from: '2026-11-26' })).items.some((item) => item.id === agentPlan.data.id),
  'native chat and external workspace read the same calendar')
const protectedMirror = await requestTool(groupRoot, groupKit, 'item_update', { id: migrated.itemId, title: 'Wrong tool for course' })
assert(!protectedMirror.ok && /学习工具/.test(protectedMirror.error), 'planning permission does not allow changing a study-managed task')
assert((await requestTool(groupRoot, groupKit, 'item_update', { id: agentPlan.data.id, title: 'Edited by external planner' })).ok &&
  (await get('snapshot')).json.data.items.some((item) => item.id === agentPlan.data.id && item.title === 'Edited by external planner'),
  'external planning changes are visible in the ordinary planner')
assert((await externalPermissions(parent.id, 'tools')).status === 200, 'the owner can authorize the full DSH study tools')
const catalog = (await requestTool(groupRoot, groupKit, 'tools')).data.tools
assert(catalog.some((tool) => tool.name === 'planner_calendar') && catalog.some((tool) => tool.name === 'study_overview'),
  'an external workspace with both grants sees both scoped tool lists')
await externalPermissions(parent.id, 'planning', false)
assert(!(await requestTool(groupRoot, groupKit, 'tools')).data.tools.some((tool) => tool.name === 'planner_calendar') &&
  (await requestTool(groupRoot, groupKit, 'study_group_status', {})).ok &&
  !groupExternal(['result', agentCalendar.id]).ok,
  'revoking external planning removes its tools and pending results while leaving study authorization active')
const scopedOverview = (await requestTool(groupRoot, groupKit, 'study_overview', {})).data
assert(scopedOverview.mistakes.some((mistake) => mistake.id === groupedMistake.json.data.id) &&
  !scopedOverview.mistakes.some((mistake) => mistake.id === citedMistake.id),
  'the external study overview shows this group’s mistakes without leaking unrelated courses')
await externalProfile('recent', 'read')
await externalProfile('recent', 'submit')
const profileEnabledCatalog = (await requestTool(groupRoot, groupKit, 'tools')).data.tools
assert([...tools.keys()].filter((name) => name.startsWith('study_')).every((name) => profileEnabledCatalog.some((tool) => tool.name === name)),
  'the external discovery list provides an interface or equivalent for every native study tool')
await externalProfile('recent', 'read', false)
await externalProfile('recent', 'submit', false)
assert(catalog.every((tool) => tool.parameters?.type === 'object') &&
  catalog.find((tool) => tool.name === 'study_answer').parameters.required.includes('roundId') &&
  catalog.find((tool) => tool.name === 'study_report_activity').parameters.required.includes('spans'),
  'discovery includes usable parameter schemas for the adapted answer and activity tools')
const lookupCourse = await requestTool(groupRoot, groupKit, 'study_register_task', { workspacePath: nestedCourse, template: 'outline' })
assert(lookupCourse.ok && lookupCourse.data.id === nestedTask.id,
  'the native registration arguments can find an already enrolled course by its path and legacy template alias')
const groupArgs = { taskId: nestedTask.id }
assert((await requestTool(groupRoot, groupKit, 'study_set_target', { ...groupArgs, dailyNew: 3, dailyReview: 0 })).ok &&
  (await requestTool(groupRoot, groupKit, 'study_set_day_target', { ...groupArgs, newTarget: 2, reviewTarget: 0 })).ok &&
  (await requestTool(groupRoot, groupKit, 'study_set_summary', { ...groupArgs, summary: { total: 12 } })).ok &&
  (await requestTool(groupRoot, groupKit, 'study_progress', groupArgs)).ok,
  'a parent Agent can adjust targets, summarize, and query history for a course')
const forbiddenScope = await requestTool(groupRoot, groupKit, 'study_set_target', { taskId: delayedWorkspace.taskId, dailyNew: 99, dailyReview: 0 })
assert(!forbiddenScope.ok && /shared workspace/.test(forbiddenScope.error), 'a parent Agent cannot use a task id outside its group')
const privateHabitResult = await requestTool(groupRoot, groupKit, 'study_habits', {})
assert(privateHabitResult.ok && privateHabitResult.data.windowDays === 14 && !Object.hasOwn(privateHabitResult.data, 'sessions'),
  'the generic interface also applies the separate habit grant')
assert(groupExternal(['result', privateHabitResult.id]).ok && groupExternal(['result', privateHabitResult.id]).ok,
  'a result can be recovered more than once after a terminal interruption')
const groupExternalLease = groupExternal(['course', nestedTask.id, 'acquire']).holder
const nestedArgs = { workspacePath: groupRoot, taskId: nestedTask.id }
await rejects(() => courseTool.execute({ ...nestedArgs, operation: 'acquire' }, parentExec), /another agent/,
  'the DSH parent respects an external holder on a course shared through the parent')
const externalPoint = groupExternal(['course', nestedTask.id, 'add', '-'], [{ kind: 'point', prompt: 'Shared topic', answer: 'Shared answer' }], groupExternalLease).ids[0]
const externalRound = groupExternal(['course', nestedTask.id, 'next', '1'], undefined, groupExternalLease)
groupExternal(['course', nestedTask.id, 'release'], undefined, groupExternalLease)
const nodeLease = (await courseTool.execute({ ...nestedArgs, operation: 'acquire' }, parentExec)).holder
assert((await courseTool.execute({ ...nestedArgs, operation: 'next', holder: nodeLease }, parentExec)).roundId === externalRound.roundId,
  'the DSH parent resumes the round started through the external parent folder')
await courseTool.execute({ ...nestedArgs, operation: 'answer', holder: nodeLease, roundId: externalRound.roundId,
  payload: [{ itemId: externalPoint, verdict: 'correct' }] }, parentExec)
await courseTool.execute({ ...nestedArgs, operation: 'release', holder: nodeLease }, parentExec)
const proposed = groupExternal(['today', '-'], [nestedTask.id])
const competingChoice = groupExternal(['today', '-'], [oldTask.id])
await post('external-study.sync', {})
const sharedStatus = groupExternal(['status'])
assert(sharedStatus.selectedTaskIds[0] === nestedTask.id && sharedStatus.tasks.find((row) => row.id === nestedTask.id).answeredNew === 1 &&
  sharedStatus.receipts.some((receipt) => receipt.id === proposed.id && receipt.accepted) &&
  sharedStatus.receipts.some((receipt) => receipt.id === competingChoice.id && !receipt.accepted),
  'external selection and progress sync to the original group and a competing stale selection cannot replace the first')
const groupStatePath = join(groupRoot, '.dsh-study', 'group.json')
const inbox = new DatabaseSync(join(groupRoot, '.dsh-study', 'group-requests.db'))
inbox.prepare('INSERT INTO requests VALUES (?,?,?,?,?)')
  .run(proposed.id, sharedStatus.share, sharedStatus.day, sharedStatus.revision - 1, JSON.stringify([nestedTask.id]))
inbox.close()
const cachedGroupState = { ...sharedStatus, selectedTaskIds: [], receipts: [] }
await writeExternalFile(groupStatePath, JSON.stringify(cachedGroupState))
await post('external-study.sync', {})
const recoveredGroup = groupExternal(['status'])
assert(recoveredGroup.selectedTaskIds[0] === nestedTask.id &&
  recoveredGroup.receipts.filter((receipt) => receipt.id === proposed.id).length === 1 &&
  recoveredGroup.receipts.some((receipt) => receipt.id === proposed.id && receipt.accepted),
  'a lost group snapshot and a replayed request recover the authoritative selection and original receipt once')
const { randomUUID: makeRequestId } = await import('node:crypto')
const priorGrant = JSON.parse(await readExternalFile(groupStatePath, 'utf8')).toolGrant
const mailbox = join(groupRoot, '.dsh-study', 'tool-requests')
const invalidMailboxEntry = join(mailbox, makeRequestId() + '.request.json')
await mkdir(invalidMailboxEntry)
assert((await externalPermissions(parent.id, 'tools', false)).status === 200 && existsSync(invalidMailboxEntry),
  'an unexpected mailbox directory cannot prevent revocation and is left alone')
assert(groupExternal(['habits']).windowDays === 14 && !groupExternal(['status']).toolsShared,
  'revoking DSH tools leaves an independently approved habit summary available')
await externalPermissions(parent.id, 'tools')
const oldRequestId = makeRequestId()
await writeExternalFile(join(groupRoot, '.dsh-study', 'tool-requests', oldRequestId + '.request.json'), JSON.stringify({
  id: oldRequestId, name: 'study_set_target', args: { taskId: nestedTask.id, dailyNew: 70, dailyReview: 0 },
  grant: priorGrant, createdAt: new Date().toISOString(),
}))
await post('external-study.sync', {})
assert((await get('study-tasks')).json.data.find((row) => row.id === nestedTask.id).dailyNew === 3,
  'requests from a revoked authorization do not execute after the tools are re-enabled')
assert(groupExternal(['result', oldRequestId]).ok === false, 'an unavailable old request does not report pending forever')
const currentGrant = JSON.parse(await readExternalFile(groupStatePath, 'utf8')).toolGrant
const orderedSet = async (id, dailyNew, when) => {
  const file = join(mailbox, id + '.request.json')
  await writeExternalFile(file, JSON.stringify({
    id, name: 'study_set_target', args: { taskId: nestedTask.id, dailyNew, dailyReview: 0 },
    grant: currentGrant, createdAt: when.toISOString(),
  }))
  const { utimes } = await import('node:fs/promises')
  await utimes(file, when, when)
}
await orderedSet('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 6, new Date(Date.now() - 1000))
await orderedSet('ffffffff-ffff-ffff-ffff-ffffffffffff', 5, new Date(Date.now() - 2000))
await post('external-study.sync', {})
assert((await get('study-tasks')).json.data.find((row) => row.id === nestedTask.id).dailyNew === 6,
  'queued updates are processed in submission order even when request filenames sort in the opposite order')
const childShareBase = { path: nestedCourse, taskId: nestedTask.id, share: true }
const unconfirmedShare = await post('external-study.preview', childShareBase)
assert(unconfirmedShare.status === 400 && !(await get('external-studies')).json.data.some((row) => row.taskId === nestedTask.id),
  'a grouped course requires an explicit direct-sharing choice')
const childShareForm = { ...childShareBase, independent: true }
const childPreview = (await post('external-study.preview', childShareForm)).json.data
const directShare = await post('external-study.attach', { ...childShareForm, revision: childPreview.revision, append: true })
assert(directShare.status === 200 && externalTool(nestedCourse, ['status']).answeredNew === 1 &&
  (await get('external-studies')).json.data.some((row) => row.taskId === nestedTask.id && row.parentGroupId === parent.id),
  'the same picker can share a parent-managed course independently while retaining its history and parent')
const directHolder = externalTool(nestedCourse, ['acquire']).holder
const returnedCourse = await post('study-group.management', { id: parent.id, taskId: nestedTask.id, externalManagement: false })
const returnedWorkspaces = (await get('external-studies')).json.data
assert(returnedCourse.status === 200 && returnedCourse.json.data.selectedTaskIds.includes(nestedTask.id) &&
  !returnedWorkspaces.some((row) => row.taskId === nestedTask.id) && returnedWorkspaces.some((row) => row.groupId === parent.id) &&
  groupExternal(['course', nestedTask.id, 'status']).answeredNew === 1,
  'returning a course removes its direct entry and preserves access and progress through its shared parent')
const returnedHolder = groupExternal(['course', nestedTask.id, 'acquire']).holder
assert(returnedHolder !== directHolder, 'the shared parent can take over immediately when the direct entry closes')
groupExternal(['course', nestedTask.id, 'release'], undefined, returnedHolder)
await post('external-study.detach', { id: parent.id, groupId: parent.id })
assert(runExternalNode(process.execPath, [groupKit, 'status'], { cwd: groupRoot, encoding: 'utf8' }).status !== 0 &&
  (await get('external-studies')).json.data.some((row) => row.taskId === oldTask.id) &&
  (await get('study-groups')).json.data.find((group) => group.id === parent.id).selectedTaskIds[0] === nestedTask.id,
  'disabling parent sharing preserves independently shared courses and group data')

const sharedRoot = join(home, 'Shared in place')
await mkdir(sharedRoot)
const standaloneExec = { agent: { session: { id: 'shared-native-session', cwd: sharedRoot, preset: 'study-teach' } } }
const standalone = await tools.get('study_register_task').definition.execute({
  title: 'Existing course', workspacePath: sharedRoot, template: 'list', dailyNew: 2, dailyReview: 0,
}, standaloneExec)
const shareForm = { path: sharedRoot, taskId: standalone.id, share: true }
const previewShare = (await post('external-study.preview', shareForm)).json.data
const shareInPlace = await post('external-study.attach', { ...shareForm, revision: previewShare.revision })
assert(shareInPlace.status === 200 && shareInPlace.json.data.taskId === standalone.id && externalTool(sharedRoot, ['status']).shared,
  'an existing DSH task is shared in place: ' + (shareInPlace.json.error || ''))
const standaloneArgs = { workspacePath: sharedRoot, taskId: standalone.id }
await rejects(() => courseTool.execute({ ...standaloneArgs, operation: 'acquire' },
  { agent: { session: { id: 'other-native-session', cwd: sharedRoot, preset: 'study-teach' } } }), /原有的学习工作区/,
  'an unrelated DSH conversation cannot access the standalone course')
const standaloneLease = (await courseTool.execute({ ...standaloneArgs, operation: 'acquire' }, standaloneExec)).holder
const standaloneKit = join(sharedRoot, '.dsh-study', 'study.mjs')
assert((await externalPermissions(shareInPlace.json.data.id, 'tools')).status === 200,
  'the standalone workspace can be authorized without enabling habit sharing')
assert((await externalPermissions(shareInPlace.json.data.id, 'planning')).status === 200 &&
  (await requestTool(sharedRoot, standaloneKit, 'planner_calendar', { from: '2026-11-26' })).ok,
  'standalone shared workspaces can read the same calendar under a separate grant')
await externalPermissions(shareInPlace.json.data.id, 'tools', false)
assert((await requestTool(sharedRoot, standaloneKit, 'planner_calendar', {})).ok,
  'revoking study tools does not revoke standalone planning access')
await externalPermissions(shareInPlace.json.data.id, 'tools')
await externalPermissions(shareInPlace.json.data.id, 'planning', false)
assert(!(await requestTool(sharedRoot, standaloneKit, 'study_habits', {})).ok, 'granting broader tools alone does not expose habits')
await writeExternalFile(join(sharedRoot, 'lesson.txt'), 'Isolated resource')
const shelfFromAgent = await requestTool(sharedRoot, standaloneKit, 'study_shelf_add', { kind: 'file', path: 'lesson.txt', title: 'External test resource' })
assert(shelfFromAgent.ok && (await requestTool(sharedRoot, standaloneKit, 'study_attach_shelves', { shelfIds: [shelfFromAgent.data.id] })).ok,
  'a single-course external Agent can add local shelf materials and attach them to its course')
assert((await requestTool(sharedRoot, standaloneKit, 'study_read_file', { relative: 'lesson.txt' })).data.content === 'Isolated resource' &&
  !(await requestTool(sharedRoot, standaloneKit, 'study_read_file', { relative: '../life-planner/data.db' })).ok,
  'workspace file tools read approved material and refuse an outside path')
const sourceShelf = (await post('shelf.add', { kind: 'file', path: join(nestedCourse, 'notes.md'), title: 'Registered handout' })).json.data
const importedHandout = await requestTool(sharedRoot, standaloneKit, 'study_import_material', { shelfId: sourceShelf.id })
assert(importedHandout.ok && importedHandout.data.copied &&
  await readExternalFile(join(sharedRoot, importedHandout.data.relative), 'utf8') === 'Existing course notes',
  'an external course can import a registered shelf file into its own materials folder')
const explicitNo = runExternalNode(process.execPath, [standaloneKit, 'call', 'planner_reset', '-'], {
  cwd: sharedRoot, input: '{}', encoding: 'utf8', windowsHide: true,
})
assert(explicitNo.status !== 0 && explicitNo.stderr.includes('study tool name'), 'the external study bridge does not grant planner administration')
const contender = runExternalNode(process.execPath, [standaloneKit, 'acquire'], { cwd: sharedRoot, encoding: 'utf8', windowsHide: true })
assert(contender.status !== 0 && contender.stderr.includes('another agent'), 'a shared standalone task serializes DSH and external writes')
await courseTool.execute({ ...standaloneArgs, operation: 'release', holder: standaloneLease }, standaloneExec)
const afterHandoff = externalTool(sharedRoot, ['acquire'])
assert(afterHandoff.holder !== standaloneLease, 'another agent can take the standalone task after DSH releases it')
const readyToDetach = (args, input) => {
  const result = runExternalNode(process.execPath, [standaloneKit, ...args], { cwd: sharedRoot,
    encoding: 'utf8', windowsHide: true, input: input && JSON.stringify(input),
    env: { ...process.env, LP_STUDY_HOLDER: afterHandoff.holder } })
  assert(result.status === 0, 'standalone shared tool ' + args[0] + ': ' + result.stderr)
  return JSON.parse(result.stdout)
}
await writeExternalFile(join(sharedRoot, 'local-program.mjs'), "console.log(process.cwd() === process.env.LP_WORKSPACE ? 'course-local' : 'wrong-workspace')\n")
const programLocation = await requestTool(sharedRoot, standaloneKit, 'study_run_program', { code: 'throw new Error("must not run in the host")' })
assert(programLocation.ok && programLocation.data.local && readyToDetach(['run', 'local-program.mjs']).stdout.trim() === 'course-local',
  'the program interface launches the file locally under the same course lease, not in the DSH request host')
const detachItem = readyToDetach(['add', '-'], [{ kind: 'card', prompt: 'One card', answer: 'One answer' }]).ids[0]
const citation = await requestTool(sharedRoot, standaloneKit, 'study_record_sources', {
  holder: afterHandoff.holder, entries: [{ table: 'cards', itemId: detachItem, shelfId: shelfFromAgent.data.id, pdfPage: 2 }],
})
assert(citation.ok && citation.data.count === 1, 'external source registration uses the same course lease')
const detachRound = (await requestTool(sharedRoot, standaloneKit, 'study_next_questions', {
  holder: afterHandoff.holder, count: 1, newCount: 1, reviewCount: 0,
})).data
assert(detachRound.questions[0].sources[0].pdfPage === 2, 'the bridge returns newly recorded provenance on the shared quiz item')
assert((await requestTool(sharedRoot, standaloneKit, 'study_answer', {
  holder: afterHandoff.holder, roundId: detachRound.roundId, itemId: detachItem, correct: true,
})).data.recorded === 1, 'the external tool accepts the native legacy boolean answer format')
const atExternal = Date.now() - 1000
const externalSpans = { spans: [{ from: atExternal - 70000, to: atExternal - 35000 }, { from: atExternal - 35000, to: atExternal }] }
assert((await requestTool(sharedRoot, standaloneKit, 'study_report_activity', externalSpans)).data.recorded &&
  !(await requestTool(sharedRoot, standaloneKit, 'study_report_activity', externalSpans)).data.recorded,
  'reported external activity uses the existing interval deduplication')
const delayedEnd = Date.now() - 12 * 60000
const delayedResult = (await requestTool(sharedRoot, standaloneKit, 'study_report_activity', {
  spans: [{ from: delayedEnd - 91000, to: delayedEnd }, { from: delayedEnd - 100000, to: delayedEnd - 80000 },
    { from: delayedEnd - 25 * 3600000, to: delayedEnd - 25 * 3600000 + 1000 },
    { from: delayedEnd - 3 * 3600000, to: delayedEnd }, { from: delayedEnd, to: delayedEnd }],
})).data
assert(delayedResult.recordedSeconds === 100 && delayedResult.spans.map(({ status }) => status).join() ===
  'recorded,recorded,too_old,too_long,invalid', 'external activity accepts a 91s span reported 12 minutes late, merges overlaps and reports rejections')
const delayedReplay = (await requestTool(sharedRoot, standaloneKit, 'study_report_activity', {
  spans: [{ from: delayedEnd - 100000, to: delayedEnd }],
})).data
assert(!delayedReplay.recorded && delayedReplay.spans[0].status === 'duplicate', 'replaying a delayed report does not change study time')
await externalPermissions(shareInPlace.json.data.id, 'habits')
assert(externalTool(sharedRoot, ['habits']).externalMinutes >= 1, 'the approved summary distinguishes reported external time')
await post('external-study.detach', { id: shareInPlace.json.data.id })
assert((await get('study-tasks')).json.data.some((row) => row.id === standalone.id && row.workspacePath === sharedRoot &&
  !row.shared && row.answeredNew === 1), 'disconnecting standalone sharing syncs pending answers and retains the task and directory')
assert((await get('study-groups?at=' + encodeURIComponent(new Date(Date.now() + 86400000).toISOString()))).status === 200,
  'the group overview is available through the normal study route')

const backup = (await get('export')).json.data
assert(backup.version === 2 && backup.tables.study_tasks.length > 0 && backup.tables.mistakes.length > 0 &&
  backup.tables.study_day_progress.length > 0 && Object.keys(backup.assets).length > 0 && backup.ui.skinProfiles,
  'backup exports study progress, mistakes, indexed learning tasks and background assets')
process.env.DSH_HOME = join(home, 'restore-target')
const { apply: applyRestore } = await import('../index.js?backup-restore')
applyRestore(ctx, {})
const restoreRequest = (method, endpoint, body) => request(method, '/life-planner/api/' + endpoint, body, undefined, routes.at(-1))
const badImage = JSON.parse(JSON.stringify(backup))
badImage.assets[Object.keys(badImage.assets)[0]] = Buffer.from('bad image').toString('base64')
assert((await restoreRequest('POST', 'import', { payload: badImage })).status >= 400 &&
  (await restoreRequest('GET', 'snapshot')).json.data.items.length === 0, 'a bad backup asset cannot partially import records')
const mixedBackup = structuredClone(backup)
const legacyProgress = mixedBackup.tables.study_day_progress[0]
for (const key of ['tracked_attempts', 'independent_correct', 'hinted', 'hinted_correct', 'recovered_independent']) delete legacyProgress[key]
const legacyMistake = mixedBackup.tables.mistakes[0]
delete legacyMistake.hint_level
delete legacyMistake.attempt_id
const recovered = await restoreRequest('POST', 'import', { payload: mixedBackup })
assert(recovered.status === 200 && recovered.json.data.restored > 0 && recovered.json.data.added === backup.items.length,
  'restoring the backup into an empty plugin database adds tasks and study records')
const afterRestore = (await restoreRequest('GET', 'export')).json.data
const historical = afterRestore.tables.study_day_progress.find(r => r.task_id === legacyProgress.task_id && r.day === legacyProgress.day)
assert(historical.answered === legacyProgress.answered && historical.answered_new === legacyProgress.answered_new &&
  historical.tracked_attempts === 0 && historical.hinted === 0 &&
  afterRestore.tables.mistakes.some(r => r.id === legacyMistake.id && r.hint_level == null),
  'a pre-grading backup keeps old progress and mistakes without inferring hint usage')
assert(Object.entries(backup.tables).every(([name, rows]) => afterRestore.tables[name].length === rows.length) &&
  Object.entries(backup.assets).every(([name, bytes]) => afterRestore.assets[name] === bytes),
  'all backup table groups, linked external workspace records and background bytes make the round trip')
await restoreRequest('POST', 'item.update', { id: monthlyTask.id, patch: { title: 'Newer local edit' } })
await restoreRequest('POST', 'ui.save', { skins: { 'Local legacy skin': { skin: 'default', appearance: { surface: 0.32 } } } })
const secondRestore = await restoreRequest('POST', 'import', { payload: { ...backup, ui: { ...backup.ui,
  skinProfiles: { ...backup.ui.skinProfiles, 'user:Local legacy skin': { skin: 'clawd', appearance: { surface: 0.75 } } },
} } })
assert(secondRestore.json.data.added === 0 && secondRestore.json.data.restored === 0 &&
  (await restoreRequest('GET', 'snapshot')).json.data.items.some((item) => item.id === monthlyTask.id && item.title === 'Newer local edit'),
  'repeated restore preserves local edits and never duplicates learning progress')
const locallyStyled = (await restoreRequest('GET', 'ui')).json.data
assert(locallyStyled.skins['Local legacy skin'].appearance.surface === 0.32 && !Object.hasOwn(locallyStyled.skinProfiles, 'user:Local legacy skin'),
  'a backup with a modern profile cannot overwrite a same-named local legacy skin')
const validMerge = await restoreRequest('POST', 'import', { payload: { items: [
  { id: 'cycle-1', title: 'Cyclic parent', dependsOn: ['cycle-2'] },
  { id: 'cycle-2', parentId: 'cycle-1', title: 'Valid sibling' },
] } })
// Parent depends on this child already; the opposite explicit link creates the cycle.
assert(validMerge.status === 200, 'an explicit dependency on an existing child is harmless')
const rejectedMerge = await restoreRequest('POST', 'import', { payload: { items: [{ id: 'cycle-2', parentId: 'cycle-1',
  title: 'Cyclic child', dependsOn: ['cycle-1'] }] } })
assert(rejectedMerge.status === 400 && (await restoreRequest('GET', 'snapshot')).json.data.items.some((item) => item.id === 'cycle-2' && item.title === 'Valid sibling'),
  'import of a combined parent and prerequisite cycle rolls back the whole edit')
const reset = await call('planner_reset', { scope: 'tasks', confirm: true })
const remaining = await restoreRequest('GET', 'snapshot')
assert(reset.removedItems > 0 && remaining.json.data.items.every((item) => item.derived.studyTask) &&
  (await restoreRequest('GET', 'export')).json.data.tables.study_task_materials.length === backup.tables.study_task_materials.length,
  'clearing ordinary planning preserves study mirrors and their shelf links')

const windowConfig = { weekdayWindows: '19:00-02:00', weekendWindows: '', notifyGapMinutes: 1, maxRemindersPerWindow: 1 }
await restoreRequest('POST', 'settings.save', { patch: windowConfig })
const badWindow = await restoreRequest('POST', 'settings.save', { patch: { weekdayWindows: '25:01-01:00' } })
assert(badWindow.status === 400 && (await restoreRequest('GET', 'settings')).json.data.weekdayWindows === windowConfig.weekdayWindows,
  'invalid notification windows leave the previous configuration intact')
const friday = new Date(2030, 10, 1, 23, 54)
const saturday = new Date(2030, 10, 2, 1)
const shortOne = (await restoreRequest('POST', 'item.add', { title: 'Friday overnight reminder', dueAt: new Date(2030, 10, 2, 2).toISOString() })).json.data
const shortTwo = (await restoreRequest('POST', 'item.add', { title: 'Friday quota reminder', dueAt: new Date(2030, 10, 2, 2, 2).toISOString() })).json.data
await restoreRequest('POST', 'dev.scan', { at: friday.toISOString() })
await restoreRequest('POST', 'dev.scan', { at: saturday.toISOString() })
const restoredDb = new DatabaseSync(join(process.env.DSH_HOME, 'life-planner', 'data.db'))
const queued = restoredDb.prepare('SELECT item_id FROM notifications WHERE item_id IN (?,?)').all(shortOne.id, shortTwo.id)
assert(queued.length === 1 && queued[0].item_id === shortOne.id,
  'the weekday reminder cap applies before and after midnight even when weekend reminders are disabled')
restoredDb.close()

const resetRoot = join(home, 'Reset shared learning fixture')
const resetGroup = (await restoreRequest('POST', 'study-group.create', { title: 'Reset shared group', root: resetRoot })).json.data
const resetCourse = (await restoreRequest('POST', 'study-group.course.create', { groupId: resetGroup.id, title: 'Keep files' })).json.data
const resetShare = { groupId: resetGroup.id, path: resetRoot, share: true }
const resetPreview = (await restoreRequest('POST', 'external-study.preview', resetShare)).json.data
assert((await restoreRequest('POST', 'external-study.attach', { ...resetShare, revision: resetPreview.revision, append: true })).status === 200,
  'a test group shares its managed course through the parent')
await writeFixtureFile(join(resetCourse.workspacePath, 'saved-notes.md'), 'Retain these files')
await call('planner_reset', { scope: 'all', confirm: true })
const resetSnapshot = JSON.parse(await readExternalFile(join(resetRoot, '.dsh-study', 'group.json'), 'utf8'))
const resetChildSnapshot = JSON.parse(await readExternalFile(join(resetCourse.workspacePath, '.dsh-study', 'workspace.json'), 'utf8'))
assert(!resetSnapshot.active && !resetChildSnapshot.active && (await restoreRequest('GET', 'external-studies')).json.data.length === 0 &&
  await readFixtureFile(join(resetCourse.workspacePath, 'saved-notes.md'), 'utf8') === 'Retain these files',
  'resetting the isolated planner retires group and child entry points while keeping course files')
const recreatedGroup = (await restoreRequest('POST', 'study-group.create', { title: 'Reuse the group folder', root: resetRoot })).json.data
const recreatedCourse = await restoreRequest('POST', 'study-group.course.create', {
  groupId: recreatedGroup.id, title: 'Reuse the course folder', workspacePath: resetCourse.workspacePath,
})
const recreatedShare = { groupId: recreatedGroup.id, path: resetRoot, share: true }
const recreatedPreview = (await restoreRequest('POST', 'external-study.preview', recreatedShare)).json.data
assert(recreatedCourse.status === 200 && recreatedCourse.json.data.dshOnly &&
  (await restoreRequest('POST', 'external-study.attach', { ...recreatedShare, revision: recreatedPreview.revision, append: true })).status === 200,
  'retired group and course folders can be registered again without replacing their files')

await restoreRequest('POST', 'settings.save', { patch: { weekdayWindows: '00:00-23:59', weekendWindows: '00:00-23:59' } })
const periodicTitle = 'A task with recurring reminders'
const periodic = (await restoreRequest('POST', 'item.add', { title: periodicTitle,
  startAt: new Date(2030, 10, 4, 10).toISOString(), recurrence: { freq: 'daily' } })).json.data
const periodicDb = new DatabaseSync(join(process.env.DSH_HOME, 'life-planner', 'data.db'))
const scanPeriodic = (day, hour) => restoreRequest('POST', 'dev.scan', { at: new Date(2030, 10, day, hour).toISOString() })
const periodicQueue = () => periodicDb.prepare('SELECT id,delivered_at FROM notifications WHERE item_id=?').all(periodic.id)
await scanPeriodic(4, 9)
assert(periodicQueue().length === 0, 'a recurring reminder waits for its configured start time')
await scanPeriodic(4, 10)
const firstPeriodic = periodicQueue()
assert(firstPeriodic.length === 1, 'a recurring reminder enqueues for the original task')
const periodicAck = await restoreRequest('POST', 'notifications.ack', {
  ids: [firstPeriodic[0].id], at: new Date(2030, 10, 4, 10, 1).toISOString(),
})
assert(periodicAck.json.data.acked === 1, 'a periodic notification is acknowledged on its simulated delivery day')
await scanPeriodic(4, 12)
assert(periodicQueue().length === 1, 'the same recurrence slot does not notify twice')
await scanPeriodic(8, 10)
assert(periodicQueue().length === 2, 'after missed days only one new reminder is enqueued for the same task')
await restoreRequest('POST', 'item.board', { id: periodic.id, column: 'done' })
assert(periodicQueue().every((note) => note.delivered_at) &&
  periodicDb.prepare('SELECT COUNT(*) AS n FROM items WHERE title=?').get(periodicTitle).n === 1,
  'completing from the board clears pending reminders without creating a task')
periodicDb.close()

console.log('\nsmoke test passed')
// The host half starts its minute tick; this harness has no teardown, so exit.
process.exit(0)
