/**
 * Offline smoke test for the Client half: loads client.js with a fake module
 * loader and a minimal React stub, then runs the plugin's apply() against a fake
 * client context. Catches throwing code without a browser.
 *
 * Run: node plugin/test/smoke-client.mjs
 */

import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const code = await readFile(join(here, '..', 'client.js'), 'utf8')

function assert(condition, message) {
  if (!condition) throw new Error(`ASSERT: ${message}`)
  console.log(`ok - ${message}`)
}

let captured

// The page fetches its bundled background through blob URLs; stub just enough
// for the offline harness.
Object.defineProperty(URL, 'createObjectURL', { value: () => 'blob:stub', configurable: true, writable: true })
Object.defineProperty(URL, 'revokeObjectURL', { value: () => {}, configurable: true, writable: true })
globalThis.fetch = async () => ({ ok: true, blob: async () => ({ size: 8, type: 'image/webp' }) })
const ReactStub = {
  createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useEffect: () => {},
  useRef: (initial) => ({ current: initial }),
  useCallback: (fn) => fn,
  useMemo: (fn) => fn(),
  useReducer: (_reduce, initial) => [initial, () => {}],
}

const fakeWindow = {
  __ModuleLoader__: {
    load(input) {
      captured = input
    },
  },
}

const run = new Function('window', code.replace('__internals: {',
  '__internals: { api, createStudyClock, queueStudyActivity, BoardView, CalendarView, TreeView, ArchiveView, PlannerNotice, Modal, DialogActions, DialogDisclosure, MistakeTab, SettingsModal, StudyOverview, TodayStudyProgress, ExternalStudyTab, StudyPlanTab, StudyHabitTab, StudyProfilePanel, StudyAdviceRefresh, studyLaneNodes, studyLocalDayKey, listSkinOptions, applySkin, applySkinChoice, setHostUi, setLegacyBackgroundAssets, anchoredMenuPosition, profileForSkin, normalizeAppearance, colorOfName, adviceBlocks, adviceExcerpt,'))
run(fakeWindow)

if (!captured) throw new Error('client.js never called window.__ModuleLoader__.load')
assert(code.includes('--lp-modal-bg'), 'dialogs use their own opacity token')
console.log(`ok - registered module id: ${captured.id}`)

const plugin = captured.factory((name) => {
  if (name === 'react') return ReactStub
  throw new Error(`unexpected require: ${name}`)
})

if (typeof plugin.apply !== 'function') throw new Error('factory returned no apply()')
console.log('ok - factory returned a plugin with apply()')

const dictionaries = []
const bindings = []
const slotRegistrations = []
const injections = []

const ctx = {
  locale: {
    register(...args) {
      dictionaries.push(args)
      return () => {}
    },
    bind(ns) {
      bindings.push(ns)
      return (key) => `${ns}:${key}`
    },
  },
  slots: {
    inject(slot, callback) {
      injections.push(slot)
      const dispose = callback()
      return typeof dispose === 'function' ? dispose : () => {}
    },
    register(options, component) {
      slotRegistrations.push({ options, component })
      return () => {}
    },
  },
}

plugin.apply(ctx)
console.log('ok - apply() ran without throwing')

const slots = slotRegistrations.map((entry) => `${entry.options.name}#${entry.options.id || entry.options.key}`)
console.log('   slots:', slots.join(', '))
console.log('   injections:', injections.join(', '))
console.log('   locales:', dictionaries.map((d) => `${d[0]}/${d[1]}`).join(', '))

const expected = [
  'sidebar.panellist#life-planner',
  'sidebar.panellist#life-planner-study',
  'main#life-planner',
  'main#life-planner-study',
  'conversation.session.header.utilities#life-planner-switch',
]
for (const want of expected) {
  if (!slots.includes(want)) throw new Error(`missing slot registration: ${want}`)
}
console.log('ok - all five expected slot registrations present')

if (dictionaries.length !== 2) throw new Error('expected two locale dictionaries')
if (bindings[0] !== 'life-planner') throw new Error('locale namespace mismatch')
console.log('ok - locale namespace and dictionaries registered')

for (const entry of slotRegistrations) {
  if (typeof entry.component !== 'function') throw new Error(`component for ${entry.options.name} is not a function`)
}
console.log('ok - every registration exposes a component')

// --- calendar helpers ------------------------------------------------------
const { groupByDay, monthMatrix, weekMatrix, topTask } = plugin.__internals
const at = (year, month, day, hour) => new Date(year, month - 1, day, hour, 0, 0).toISOString()
const sample = [
  { id: 'a', kind: 'task', title: '低优先级', dueAt: at(2026, 11, 10, 9), priority: 2, derived: { done: false, archived: false } },
  { id: 'b', kind: 'task', title: '高优先级', dueAt: at(2026, 11, 10, 13), priority: 8, derived: { done: false, archived: false } },
  { id: 'c', kind: 'task', title: '隔天任务', dueAt: at(2026, 11, 12, 9), priority: 5, derived: { done: false, archived: false } },
  { id: 'd', kind: 'task', title: '无截止', dueAt: null, priority: 9, derived: { done: false, archived: false } },
]

const grouped = groupByDay(sample)
assert(grouped.size === 2, 'groupByDay puts due items on two local days')
assert((grouped.get('2026-11-10') || []).length === 2, 'both same-day items land on one key')
assert((grouped.get('2026-11-12') || []).length === 1, 'the later item lands on its own key')
assert(topTask(grouped.get('2026-11-10')).id === 'b', 'topTask picks by priority, not insertion order')
const scheduledStudy = { ...sample[0], dueAt: null, startAt: at(2026, 11, 14, 9) }
assert(groupByDay([scheduledStudy]).get('2026-11-14')[0] === scheduledStudy, 'start-only tasks appear on the calendar at their scheduled day')

const month = monthMatrix(new Date(2026, 10, 1))
assert(month.length === 42, 'monthMatrix always yields 6 weeks')
assert(month[0].date.getDay() === 1, 'monthMatrix starts on Monday')
assert(month.filter((cell) => cell.inMonth).length === 30, 'November 2026 contributes 30 in-month cells')

const week = weekMatrix('2026-11-10')
assert(week.length === 7, 'weekMatrix yields seven days')
assert(week[0].date.getDay() === 1, 'weekMatrix starts on Monday')
assert(week.some((cell) => cell.key === '2026-11-10'), 'weekMatrix contains the selected day')
const { lunarDateLabel } = plugin.__internals
assert(lunarDateLabel(new Date(2026, 10, 27, 12)) === '丙午年 十月十九', 'today uses the Chinese lunar calendar')
assert(lunarDateLabel(new Date(2025, 6, 25, 12)).includes('闰六月初一'), 'lunar dates preserve the leap month')

const descendants = (value) => Array.isArray(value) ? value.flatMap(descendants) :
  value && typeof value === 'object' ? [value, ...descendants(value.children)] : []
const sameDayTasks = [
  { ...sample[0], boardOrder: 0 },
  { ...sample[1], boardOrder: 2 },
  { ...sample[1], id: 'earlier-on-board', title: '看板靠前', boardOrder: 1, dueAt: at(2026, 11, 10, 17) },
]
const monthView = plugin.__internals.CalendarView({ t: (key) => key, items: sameDayTasks, draft: '',
  selectedKey: '2026-11-10', anchor: new Date(2026, 10, 1) })
const monthCell = descendants(monthView).find((node) => node.props.className === 'lp-cell' && node.props.key === '2026-11-10')
const cellTitles = descendants(monthCell).filter((node) => node.props.className === 'lp-cell-title')
assert(cellTitles.length === 1 && cellTitles[0].children[0] === '看板靠前' &&
  descendants(monthCell).some((node) => node.props.className === 'lp-count' && node.children.includes('3')),
  'the month cell displays one highest-priority title, breaks ties by board order, and retains the count')
assert(descendants(monthView).filter((node) => node.props.className === 'lp-tree-row').length === 3,
  'the selected day still shows all tasks')

const noticeActions = []
const noticeProps = { t: (key) => key, note: { id: 'undo-a', undoId: 'a', body: '测试任务' },
  onDismiss: (id) => noticeActions.push(['dismiss', id]), onUndo: (id) => noticeActions.push(['undo', id]) }
const notice = descendants(plugin.__internals.PlannerNotice(noticeProps))
notice.find((node) => node.props.className === 'lp-notice-dismiss').props.onClick()
notice.find((node) => node.props.className.includes('lp-notice-undo')).props.onClick()
assert(JSON.stringify(noticeActions) === JSON.stringify([['dismiss', 'undo-a'], ['undo', 'a']]),
  'clicking a deletion notice dismisses it while its own undo button restores the task')
const initialEffect = ReactStub.useEffect
let startNoticeTimer
ReactStub.useEffect = (effect) => { startNoticeTimer = effect }
try {
  plugin.__internals.PlannerNotice({ ...noticeProps, note: { id: 'ordinary', body: '普通提醒' } })
  const originalTimeout = globalThis.setTimeout
  let timeout
  globalThis.setTimeout = (callback, delay) => { timeout = { callback, delay } }
  try { startNoticeTimer() } finally { globalThis.setTimeout = originalTimeout }
  timeout.callback()
  assert(timeout.delay === 8000 && noticeActions.at(-1).join('/') === 'dismiss/ordinary',
    'in-panel reminders dismiss automatically after eight seconds')
} finally {
  ReactStub.useEffect = initialEffect
}
const archive = descendants(plugin.__internals.ArchiveView({ t: noticeProps.t, items: [], onUndo: noticeProps.onUndo,
  trash: [{ id: 'b', title: '另一项任务', deletedAt: new Date().toISOString() }] }))
archive.find((node) => node.type === 'button' && node.children.includes('trashUndo')).props.onClick()
assert(archive.some((node) => node.type === 'h2' && node.children.includes('trashTitle')) && noticeActions.at(-1).join('/') === 'undo/b',
  'the archive shows a working trash section even without archived work')

const advice = ['', '## **先安排一段复习** ##', '1. 复习错题', '   - 先回想，再核对答案', '2. 预留休息时间', '',
  '> 参考 [官方说明](https://example.invalid/notes)', '',
  '<b>原样文本</b> [脚本链接](javascript:alert(1))']
const { adviceBlocks, adviceExcerpt } = plugin.__internals
const renderedAdvice = descendants(adviceBlocks(advice))
assert(adviceExcerpt(advice) === '先安排一段复习' &&
  ['h4', 'strong', 'ol', 'ul', 'blockquote'].every((tag) => renderedAdvice.some((node) => node.type === tag)),
  'today’s advice renders headings, emphasis, nested lists and quotes with a plain excerpt')
const adviceLinks = renderedAdvice.filter((node) => node.type === 'a')
assert(adviceLinks.length === 1 && adviceLinks[0].props.href === 'https://example.invalid/notes' &&
  renderedAdvice.some((node) => node.children.includes(advice.at(-1))),
  'advice keeps embedded HTML and non-web links as literal text')
const moves = []
const board = plugin.__internals.BoardView({
  t: (key) => key,
  items: sample.map((item) => item.id === 'a' ? { ...item, boardOrder: 0 } : item),
  onMove: (move) => moves.push(move),
  onEdit: () => {},
})
const cards = descendants(board).filter((entry) => entry.props.className === 'lp-card')
assert(cards[0].props.key === 'a', 'board cards render in persisted order regardless of priority')
const dataTransfer = { setData() {} }
const drag = {
  dataTransfer, preventDefault() {}, stopPropagation() {},
  clientY: 30, currentTarget: { getBoundingClientRect: () => ({ top: 0, height: 40 }) },
}
cards[0].props.onDragStart(drag)
cards.find((card) => card.props.key === 'b').props.onDrop(drag)
assert(moves[0].id === 'a' && moves[0].anchorId === 'b' && moves[0].after, 'dropping below the midpoint requests insertion after the target')
cards[0].props.onDragStart(drag)
const columns = descendants(board).filter((entry) => entry.props.className === 'lp-col')
columns.find((column) => column.props.key === 'doing').props.onDrop(drag)
assert(moves[1].id === 'a' && moves[1].column === 'doing', 'drop into an empty column requests a status change')
assert(descendants(board).filter((node) => node.props.className === 'lp-board-count').map((node) => node.children[0]).join(',') === '4,0,0,0',
  'the board displays the item count in each status lane')

let created = 0
const emptyBoard = plugin.__internals.BoardView({ t: (key) => key, items: [], onCreate: () => { created++ } })
descendants(emptyBoard).find((node) => node.props.className === 'lp-board-create').props.onClick()
const emptyTree = plugin.__internals.TreeView({ t: (key) => key, items: [], onNew: () => { created++ } })
descendants(emptyTree).find((node) => node.type === 'button' && node.children.includes('newTask')).props.onClick()
assert(created === 2, 'the empty board and work tree both open the parent view’s task editor')

const taskRows = sample.slice(0, 2).map((item, index) => ({ ...item, taskType: index ? '工作' : '生活' }))
const { TreeView, CalendarView } = plugin.__internals
const initialState = ReactStub.useState
const initialRef = ReactStub.useRef
for (const [view, rowClass] of [[TreeView, 'lp-row lp-tree-entry'], [CalendarView, 'lp-tree-row']]) {
  const state = []
  const refs = []
  let stateIndex = 0
  let refIndex = 0
  let edited
  let stopped = false
  ReactStub.useState = (initial) => {
    const index = stateIndex++
    if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial
    return [state[index], (value) => { state[index] = value }]
  }
  ReactStub.useRef = (value) => (refs[refIndex++] ??= { current: value })
  try {
    const moves = []
    const render = () => {
      stateIndex = 0
      refIndex = 0
      return descendants(view({ t: (key) => key, items: taskRows, taskTypes: ['其他'], draft: '',
        selectedKey: '2026-11-10', anchor: new Date(2026, 10, 1), onEdit: (item) => { edited = item },
        onMove: (...args) => moves.push(args) }))
    }
    const firstRow = (nodes) => nodes.find((node) => node.props.className === rowClass)
    const row = firstRow(render())
    const task = taskRows.find((item) => item.id === (row.props['data-item-id'] || row.props.key))
    row.props.onDoubleClick({ target: { closest: () => null } })
    assert(edited === task, `${view.name}: double-clicking the row opens the task editor`)
    edited = undefined
    row.props.onDoubleClick({ target: { closest: () => ({}) } })
    assert(!edited, `${view.name}: row controls keep their own actions`)
    descendants(row).find((node) => node.props.className === 'lp-title').props.onDoubleClick({
      stopPropagation: () => { stopped = true },
    })
    assert(stopped && descendants(firstRow(render())).some((node) => node.props.className === 'lp-inline' && node.props.value === task.title),
      `${view.name}: double-clicking the task name opens inline rename`)
    if (view === TreeView) {
      row.props.onDragStart(drag)
      render().find((node) => node.props.key === 'cat:其他').props.onDrop(drag)
      assert(JSON.stringify(moves) === JSON.stringify([[task.id, null, null, '其他']]) &&
        !render().some((node) => node.props.key === 'cat:其他'), 'an empty category accepts a drop and disappears until the data refreshes')
    }
  } finally {
    ReactStub.useState = initialState
    ReactStub.useRef = initialRef
  }
}

const treeMoves = []
const treeProps = { t: (key) => key, items: taskRows, taskTypes: ['生活', '工作', '其他'],
  onMove: (...args) => treeMoves.push(args) }
const tree = descendants(TreeView(treeProps))
const fromRow = tree.find((node) => node.props['data-item-id'] === 'a')
const toRow = tree.find((node) => node.props['data-item-id'] === 'b')
const toGroup = tree.find((node) => node.props.key === 'cat:工作')
const treeDrop = { ...drag, clientX: 0, clientY: 5,
  currentTarget: { getBoundingClientRect: () => ({ top: 0, left: 0, width: 200, height: 40 }) } }
fromRow.props.onDragStart(treeDrop)
toRow.props.onDrop(treeDrop)
fromRow.props.onDragStart(treeDrop)
toRow.props.onDrop({ ...treeDrop, clientX: 100 })
fromRow.props.onDragStart(treeDrop)
toGroup.props.onDrop(treeDrop)
assert(JSON.stringify(treeMoves) === JSON.stringify([
  ['a', null, 'b', '工作'], ['a', 'b', null, '工作'], ['a', null, null, '工作'],
]), 'cross-category drops can sort, nest, or move directly to the category root')
assert(!tree.some((node) => node.props.key === 'cat:其他'), 'empty categories stay hidden at rest')

const profileEntry = { topic: 'Recall', summary: 'Current summary', observedOn: '2026-11-10', basis: 'self',
  updatedAt: at(2026, 11, 10, 9), source: { kind: 'user' } }
const proposedEntry = { id: 'fixture', kind: 'longTerm', entry: { ...profileEntry, summary: 'Proposed summary' }, source: { kind: 'external' } }
const { StudyHabitTab, StudyProfilePanel, StudyAdviceRefresh } = plugin.__internals
const habitsTree = descendants(StudyHabitTab({ t: (key) => key, data: null }))
assert(habitsTree.findIndex((node) => node.props.className?.includes('lp-habit-timetable')) <
  habitsTree.findIndex((node) => node.type === StudyProfilePanel), 'the profile is placed below the timetable even while habit data loads')
const refreshing = descendants(StudyAdviceRefresh({ t: (key) => key, advice: { status: 'pending' } }))
const refreshFailed = descendants(StudyAdviceRefresh({ t: (key) => key, advice: { status: 'failed' } }))
assert(refreshing.find((node) => node.type === 'button').props.disabled &&
  refreshFailed.some((node) => node.children.includes('profileAdviceFailed')), 'the advice action distinguishes a pending refresh and model failure')
const profileState = [{ profiles: { longTerm: { revision: 1, entries: [profileEntry] }, recent: { revision: 0, entries: [] } },
  pending: [proposedEntry], permissions: {}, workspaces: [] }, null, false, '', '']
let profileHook = 0
ReactStub.useState = () => {
  const index = profileHook++
  return [profileState[index], (value) => { profileState[index] = value }]
}
try {
  const renderProfile = () => {
    profileHook = 0
    return descendants(plugin.__internals.StudyProfilePanel({ t: (key) => key }))
  }
  const overview = renderProfile()
  assert(overview.some((node) => node.children.includes('profileLong')) && overview.some((node) => node.children.includes('profileRecent')),
    'the habits profile displays both categories')
  overview.find((node) => node.type === 'button' && node.children.includes('profileReview')).props.onClick()
  const review = renderProfile().find((node) => node.type === plugin.__internals.Modal)
  assert(descendants(review).some((node) => node.children.includes('Current summary')) &&
    descendants(review).some((node) => node.children.includes('profileAccept')),
    'the profile review shows the current entry alongside an editable suggestion')
} finally {
  ReactStub.useState = initialState
}

const { Modal, DialogActions, DialogDisclosure } = plugin.__internals
const footer = ReactStub.createElement(DialogActions, null, 'Save and cancel')
const details = DialogDisclosure({ title: 'Advanced', children: 'Optional fields' })
const modal = descendants(Modal({ title: 'Editor', children: [details, footer] }))
const modalBody = modal.find((node) => node.props.className === 'lp-modal-body')
assert(modalBody.children.includes(details) && !modalBody.children.includes(footer) && modal.includes(footer),
  'advanced fields scroll inside the modal while actions stay outside the body')

const normalState = ReactStub.useState
const savedFetch = globalThis.fetch
const notificationState = []
let hookIndex = 0
let notificationReply
try {
  ReactStub.useState = (initial) => {
    const index = hookIndex++
    if (!(index in notificationState)) notificationState[index] = typeof initial === 'function' ? initial() : initial
    return [notificationState[index], (value) => {
      notificationState[index] = typeof value === 'function' ? value(notificationState[index]) : value
    }]
  }
  globalThis.document = { baseURI: 'http://preview.invalid/' }
  globalThis.fetch = (url, init) => {
    assert(url.pathname === '/life-planner/api/notifications.test' && init.method === 'POST',
      'the settings button calls the host notification test')
    return new Promise((resolve) => { notificationReply = resolve })
  }
  const settings = () => {
    hookIndex = 0
    return descendants(plugin.__internals.SettingsModal({ t: (key) => key, settings: {}, initialPage: 'notify' }))
  }
  const testButton = (nodes) => nodes.find((node) => node.type === 'button' && node.children.includes('notifyTest'))
  const notifyStatus = (nodes) => nodes.find((node) => node.props.role === 'status')?.children[0]
  const click = testButton(settings()).props.onClick()
  const sending = settings()
  assert(testButton(sending).props.disabled && notifyStatus(sending) === 'notifySending', 'the notification button reports sending immediately')
  notificationReply(Response.json({ ok: true, data: { sent: true, channel: 'windows-toast' } }))
  await click
  const completed = settings()
  assert(!testButton(completed).props.disabled && notifyStatus(completed) === 'notifyWindowsSent', 'the notification button shows the Windows submission result')
} finally {
  ReactStub.useState = normalState
  globalThis.fetch = savedFetch
  delete globalThis.document
}

const shareState = [[{ id: 'parent', groupId: 'parent', path: '/study/parent', title: 'Parent', toolsShared: true },
  { id: 'course-workspace', parentGroupId: 'parent', taskId: 'course', path: '/study/parent/course', title: 'Course' },
  { id: 'standalone', path: '/study/standalone', title: 'Standalone' }],
  [{ id: 'course', title: 'Course', parentGroupId: 'parent', externalWorkspaceId: 'already-linked', workspacePath: '/study/parent/course' }],
  [{ id: 'parent', title: 'Parent', root: '/study/parent', shared: true }],
]
let shareHook = 0
try {
  ReactStub.useState = (initial) => {
    const index = shareHook++
    if (!(index in shareState)) shareState[index] = initial
    return [shareState[index], (value) => {
      shareState[index] = typeof value === 'function' ? value(shareState[index]) : value
    }]
  }
  const render = () => {
    shareHook = 0
    return descendants(plugin.__internals.ExternalStudyTab({ t: (key) => key, onReload() {} }))
  }
  const button = render().find((node) => node.type === 'button' && node.children.includes('studyExternalShare'))
  assert(button, 'the external workspaces tab offers a separate sharing action')
  const linked = shareState[0]
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  const originalUrl = URL.createObjectURL
  try {
    shareState[0] = []
    const example = { course: 'Course block', group: 'Group block' }
    let copied, selected, downloaded, blob
    const requests = []
    globalThis.document = { baseURI: 'https://panel.invalid/', createElement: () => ({ click() { downloaded = this.download } }) }
    URL.createObjectURL = (value) => { blob = value; return 'blob:fixture' }
    const clipboard = { writeText: async (text) => { copied = text } }
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard } })
    globalThis.fetch = async (url, init) => {
      requests.push(init.method + ' ' + url.pathname)
      return Response.json({ ok: true, data: example })
    }
    const action = (nodes, name) => nodes.find((node) => node.type === 'button' && node.children.includes(name))
    await action(render(), 'studyExternalSamples').props.onClick()
    const dialog = render().find((node) => node.props.samples)
    const start = shareHook
    const sample = () => {
      shareHook = start
      return descendants(dialog.type(dialog.props))
    }
    const course = sample()
    const field = course.find((node) => node.type === 'textarea')
    assert(field.props.readOnly && field.props.value === example.course && action(course, 'studySampleCourse').props['aria-pressed'],
      'the built-in course example is readable even without a linked workspace')
    await action(course, 'studySampleCopyCommand').props.onClick()
    assert(copied === 'node .dsh-study/study.mjs call study_agents_md' &&
      sample().some((node) => node.children.includes('studySampleCommandCopied')),
      'the agent shortcut copies only the course command without running it')
    await action(course, 'studySampleCopy').props.onClick()
    assert(copied === example.course && sample().some((node) => node.children.includes('studySampleCopied')),
      'copy uses the displayed preset text')
    action(course, 'studySampleGroup').props.onClick()
    const group = sample()
    const groupField = group.find((node) => node.type === 'textarea')
    assert(groupField.props.value === example.group && !group.some((node) => node.children.includes('studySampleCopied')),
      'switching to the group sample resets copy feedback')
    const groupCommand = group.find((node) => node.type === 'input')
    await action(group, 'studySampleCopyCommand').props.onClick()
    assert(groupCommand.props.readOnly && copied === 'node .dsh-study/group.mjs call study_agents_md' &&
      copied === groupCommand.props.value, 'the group shortcut uses the parent folder bridge')
    let commandSelected = false
    groupCommand.props.ref.current = { focus() {}, select() { commandSelected = true } }
    groupField.props.ref.current = { focus() {}, select() { selected = true } }
    clipboard.writeText = async () => { throw new Error('clipboard denied') }
    await action(group, 'studySampleCopyCommand').props.onClick()
    assert(commandSelected && !selected && sample().some((node) => node.children.includes('studySampleManualCommand')),
      'clipboard fallback for a command selects only the command')
    await action(group, 'studySampleCopy').props.onClick()
    assert(selected && sample().some((node) => node.children.includes('studySampleManualCopy')),
      'denied clipboard access selects the entire sample for manual copying')
    action(group, 'studySampleDownload').props.onClick()
    assert(downloaded === 'AGENTS.group.example.md' && await blob.text() === example.group + '\n' &&
      requests.join() === 'GET /life-planner/api/external-study.samples',
      'the download has a safe example filename and all sample operations use only one read request')
    dialog.props.onClose()
    globalThis.fetch = async () => Response.json({ ok: false, error: 'unknown method: external-study.samples' }, { status: 404 })
    await action(render(), 'studyExternalSamples').props.onClick()
    assert(render().some((node) => node.children.includes('studySampleUnavailable')),
      'an older host offers restart guidance instead of an unknown-method error')
  } finally {
    shareState[0] = linked
    shareState[6] = ''
    URL.createObjectURL = originalUrl
    if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator)
    else delete globalThis.navigator
    globalThis.fetch = savedFetch
    delete globalThis.document
  }
  const controls = render().filter((node) => node.type === 'button').flatMap((node) => node.children)
  assert(controls.includes('studyExternalToolsRevoke') && controls.includes('studyExternalHabitsShare') &&
    controls.includes('studyExternalPlanningShare'), 'the UI offers separate study, planning and habit permissions')
  const child = render().find((node) => node.props.key === 'course-workspace')
  const childLabels = descendants(child).flatMap((node) => node.children).filter((value) => typeof value === 'string')
  assert(childLabels.some((label) => label.includes('studyGroupSharedCourse · Parent') &&
    label.includes('studyGroupIndependentCourse') && label.includes('studyGroupCourseNoSync')) &&
    childLabels.includes('studyGroupReturnToParent') && !childLabels.some((label) => label.includes('studyExternalAgentPending')),
    'a child can be shared through its group with a separate entry and no synced records')
  assert(render().some((node) => node.children.includes('studyExternalAgentPending · studyExternalWaiting')),
    'standalone imports still show when they are waiting for an agent')
  // Open the sharing dialog with the same initial values as the button.
  shareState[3] = { path: '', taskId: '', groupId: '', share: true }
  const picker = render().find((node) => node.props.label === 'studyExternalTask')
  assert(picker.props.options.some((option) => option.value === 'parent') &&
    picker.props.options.some((option) => option.value === 'course' && option.label === 'Parent / Course'),
  'the sharing picker includes parents and already linked courses')
  picker.props.onChange('parent')
  assert(shareState[3].groupId === 'parent' && !shareState[3].taskId &&
    render().some((node) => node.type === 'input' && node.props.value === '/study/parent' && node.props.readOnly),
  'sharing a parent binds its original folder')
  picker.props.onChange('course')
  assert(shareState[3].taskId === 'course' && !shareState[3].groupId && shareState[3].path === '/study/parent/course',
  'switching to a course selects the original course folder and clears the parent target')
  const directShareButton = () => render().find((node) => node.type === 'button' && node.props.className === 'lp-btn' &&
    node.children.includes('studyExternalShare'))
  assert(directShareButton().props.disabled, 'sharing a child requires choosing its direct entry explicitly')
  const consent = render().find((node) => node.type === 'input' && node.props.type === 'checkbox')
  consent.props.onChange({ target: { checked: true } })
  assert(!directShareButton().props.disabled, 'a child can still be shared directly after confirmation')
  picker.props.onChange('parent')
  picker.props.onChange('course')
  assert(directShareButton().props.disabled, 'changing the target clears the direct sharing choice')
} finally {
  ReactStub.useState = normalState
}

const createStudyState = []
let createStudyHook = 0
let createdStudyPayload
let createdStudyRoute
let legacyStudyHost = true
try {
  ReactStub.useState = (initial) => {
    const index = createStudyHook++
    if (!(index in createStudyState)) createStudyState[index] = typeof initial === 'function' ? initial() : initial
    return [createStudyState[index], (value) => {
      createStudyState[index] = typeof value === 'function' ? value(createStudyState[index]) : value
    }]
  }
  globalThis.document = { baseURI: 'http://preview.invalid/' }
  globalThis.fetch = async (url, init) => {
    if (url.pathname.endsWith('/studytask.create') || url.pathname.endsWith('/study-group.course.create')) {
      createdStudyRoute = url.pathname.split('/').at(-1)
      createdStudyPayload = JSON.parse(init.body)
      if (legacyStudyHost) return Response.json({ ok: false, error: `unknown method: ${createdStudyRoute}` }, { status: 404 })
      return Response.json({ ok: true, data: { id: 'created-in-panel' } })
    }
    return Response.json({ ok: true, data: [] })
  }
  const renderStudy = () => {
    createStudyHook = 0
    return descendants(plugin.__internals.StudyPlanTab({ t: (key) => key, data: { gradingDefault: 'strict', subjects: [], topics: [], plan: [] },
      onReload() {}, onError(message) { throw new Error(message) } }))
  }
  const groupLayout = renderStudy().find((node) => typeof node.props.renderPlan === 'function')
  const controls = descendants(groupLayout.props.renderPlan([], { create() {} }))
    .find((node) => node.props.className === 'lp-study-create-actions')
  assert(controls.children.some((node) => node.children.includes('studyGroupCreate')) &&
    controls.children.some((node) => node.children.includes('studyTaskNew')), 'study planning shows explicit creation controls outside the empty lane')
  controls.children.find((node) => node.children.includes('studyTaskNew')).props.onClick()
  const creation = renderStudy()
  const title = creation.find((node) => node.type === 'input' && node.props.autoFocus)
  const pathField = creation.find((node) => node.type === 'input' && node.props.placeholder === 'studyNewTaskFolderHint')
  assert(pathField.props.value === '' && !pathField.props.required, 'a new study task starts with an optional empty workspace path')
  title.props.onChange({ target: { value: 'Independent study' } })
  const grading = creation.find(node => node.props.label === 'studyGrading')
  assert(grading.props.value === 'inherit', 'new courses inherit the global policy')
  assert(creation.some(node => node.props.hint === 'studyGrading_inherit · studyGrading_strict'),
    'the effective policy and its rules are visible while inheriting')
  grading.props.onChange('custom')
  const customFields = renderStudy()
  const hintTwo = customFields.find(node => node.props.label === 'hintTwo')
  assert(hintTwo.props.value === '-', 'customizing an inherited policy starts with the actual global rules')
  hintTwo.props.onChange('+')
  assert(renderStudy().find(node => node.props.label === 'hintTwo').props.value === '+', 'custom hint grading is editable')
  renderStudy().find(node => node.props.label === 'studyGrading').props.onChange('strict')
  const submit = () => renderStudy().find((node) => node.props.id === 'lp-create-study-task').props.onSubmit({ preventDefault() {} })
  await submit()
  const staleHostForm = renderStudy()
  assert(staleHostForm.some((node) => node.props.role === 'alert' && node.children.includes('studyCreateNeedsRestart')) &&
    staleHostForm.some((node) => node.type === 'input' && node.props.value === 'Independent study'),
    'an older host gives an actionable restart message and retains the form')
  legacyStudyHost = false
  await submit()
  assert(createdStudyPayload.title === 'Independent study' && createdStudyPayload.workspacePath === '' &&
    createdStudyPayload.grading === 'strict' && createdStudyPayload.dailyNew === 5 && createdStudyPayload.dailyReview === 10,
  'the creation form submits the workspace choice and settings in one request')
  let groupReloaded = false
  const group = { id: 'parent', title: 'Course group', tasks: [] }
  const groupPlan = renderStudy().find((node) => typeof node.props.renderPlan === 'function')
  const groupTree = descendants(groupPlan.props.renderPlan([group], { reload() { groupReloaded = true } }))
  groupTree.find((node) => node.type === 'button' && node.children.includes('studyGroupNewCourse')).props.onClick()
  const groupForm = renderStudy()
  assert(groupForm.some((node) => node.props.placeholder === 'studyGroupNewFolderHint'), 'group course creation opens from the group tree')
  groupForm.find((node) => node.type === 'input' && node.props.autoFocus).props.onChange({ target: { value: 'Group course' } })
  legacyStudyHost = true
  await submit()
  assert(createdStudyRoute === 'study-group.course.create' && renderStudy().some((node) => node.children.includes('studyCreateNeedsRestart')),
    'an outdated host cannot turn a group creation request into an independent task')
  legacyStudyHost = false
  await submit()
  assert(createdStudyPayload.groupId === group.id && createdStudyPayload.workspacePath === '' && groupReloaded,
    'group creation sends its parent id and reloads the group after success')
} finally {
  ReactStub.useState = normalState
  globalThis.fetch = savedFetch
  delete globalThis.document
}

const anchored = plugin.__internals.anchoredMenuPosition(
  { left: 233, right: 262, top: 258, bottom: 286, width: 29 },
  { width: 270, height: 300 },
  { minWidth: 180, height: 200, maxHeight: 240, align: 'end' },
)
assert(anchored.top + 200 < 258 && anchored.left + anchored.width <= 262, 'menus flip above a bottom-right trigger and fit in the viewport')

const { StudyOverview, TodayStudyProgress, studyLocalDayKey, listSkinOptions, applySkin } = plugin.__internals
const { studyLaneNodes } = plugin.__internals
const standalone = { id: 'solo' }
const firstCourse = { id: 'first', state: 'doing' }
const secondCourse = { id: 'second', state: 'todo' }
const mixedGroup = { id: 'mixed', tasks: [firstCourse, secondCourse] }
const emptyGroup = { id: 'empty', tasks: [] }
const nowLane = studyLaneNodes([standalone, firstCourse], [mixedGroup, emptyGroup], true)
const laterLane = studyLaneNodes([secondCourse], [mixedGroup, emptyGroup])
assert(nowLane.length === 3 && nowLane[0].task === standalone && nowLane[1].group === mixedGroup &&
  nowLane[1].children[0] === firstCourse && nowLane[2].group === emptyGroup &&
  laterLane.length === 1 && laterLane[0].group === mixedGroup && laterLane[0].children[0] === secondCourse,
  'current and future courses share one parent identity and render only the courses in their lane')
const rescheduled = studyLaneNodes([firstCourse, secondCourse], [mixedGroup, emptyGroup])
assert(rescheduled.length === 1 && rescheduled[0].children.length === 2 &&
  !studyLaneNodes([], [mixedGroup]).length, 'after rescheduling the group moves lanes without orphaned or duplicate rows')
const finishedGroup = { id: 'finished', tasks: [{ id: 'completed', state: 'done' }] }
assert(studyLaneNodes([], [finishedGroup], true)[0].group === finishedGroup && !studyLaneNodes([], [finishedGroup]).length,
  'the active lane keeps group controls available after all its courses are completed')
assert(studyLocalDayKey(new Date(2026, 10, 27, 3, 59)) === '2026-11-26' &&
  studyLocalDayKey(new Date(2026, 10, 27, 4)) === '2026-11-27', 'today study switches dates at local 04:00')
const offeredSkins = listSkinOptions((key) => key)
assert(offeredSkins.some((skin) => skin.value === 'builtin:default') &&
  offeredSkins.some((skin) => skin.value === 'builtin:clawd'), 'Clawd and Default are both selectable presets')
assert(applySkin('clawd') === 'clawd' && applySkin('default') === 'default', 'built-in presets switch in both directions')
const { applySkinChoice, setHostUi, setLegacyBackgroundAssets } = plugin.__internals
const legacyImg = '/life-planner/api/background?asset=' + 'a'.repeat(64) + '.png'
const clawdImg = '/life-planner/api/background?asset=' + 'b'.repeat(64) + '.png'
setLegacyBackgroundAssets({ planning: legacyImg })
setHostUi({
  appearance: { font: { base: 22 }, surface: 0.45, background: { planning: { mode: 'image', imageUrl: '/life-planner/api/background?area=planning&v=5' } } },
  skinBackgrounds: { 'builtin:clawd': { study: { mode: 'image', imageUrl: clawdImg } } },
})
const clawdBackground = applySkinChoice('builtin:clawd').background
const defaultBackground = applySkinChoice('builtin:default').background
assert(clawdBackground.planning.mode === 'none' && clawdBackground.study.imageUrl === clawdImg &&
  defaultBackground.planning.imageUrl === legacyImg && defaultBackground.study.imageUrl !== clawdImg,
  'each skin restores only its own images, and the legacy default is carried forward')
const { profileForSkin, colorOfName } = plugin.__internals
setHostUi({
  activeSkin: 'clawd',
  appearance: { font: { base: 22 }, surface: 0.45 },
  skins: { Notes: { skin: 'default', appearance: { font: { base: 18 } } }, Removed: {} },
  skinProfiles: {
    'builtin:clawd': { skin: 'clawd', appearance: { font: { base: 14, tab: 20 }, size: { mistakeHeight: 280 },
      surface: 0.6, layout: { studyToday: 'stacked' }, background: { study: { mode: 'image', imageUrl: clawdImg, mask: { on: true, width: 60 } } } } },
    'user:Removed': null,
  },
})
const clawdProfile = profileForSkin('builtin:clawd').appearance
const defaultProfile = profileForSkin('builtin:default').appearance
assert(defaultProfile.font.base === 22 && defaultProfile.surface === 0.45 && clawdProfile.font.base === 14 &&
  clawdProfile.font.tab === 20 && clawdProfile.size.mistakeHeight === 280 && clawdProfile.surface === 0.6 &&
  clawdProfile.layout.studyToday === 'stacked' && clawdProfile.background.study.mask.width === 60,
  'a skin round-trips its type scale, card dimensions, layers, transparency and layout as one profile')
assert(profileForSkin('user:Notes').appearance.font.base === 18 &&
  !listSkinOptions((key) => key).some((option) => option.value === 'user:Removed'), 'legacy named skins restore and deleted entries stay hidden')
assert(colorOfName('same', { same: '#aabbcc', 'tag:same': '#112233' }) === '#aabbcc' &&
  colorOfName('same', { same: '#aabbcc', 'tag:same': '#112233' }, 'tag') === '#112233', 'tag and type colors are independent')

const originalUseState = ReactStub.useState
try {
  const tasks = [
    { id: 'now', state: 'doing', title: '背单词', answeredNew: 2, targetNew: 5, answeredReview: 3, targetReview: 10 },
    { id: 'done', state: 'done', title: '复习', answeredNew: 4, targetNew: 4 },
    { id: 'future', state: 'todo', title: '未来任务', scheduled: true },
  ]
  let stateIndex = 0
  ReactStub.useState = (initial) => originalUseState(stateIndex++ === 1 ? tasks : initial)
  const t = (key) => ({ studyTodayCompleted: '{n}/{total} complete', studyNewLabel: 'New', studyReviewLabel: 'Review' }[key] || key)
  const overview = descendants(StudyOverview({ t, data: { plan: [] }, onOpenPlan() {} }))
  const progressView = overview.find((node) => node.type === TodayStudyProgress)
  const progress = descendants(progressView.type(progressView.props))
  assert(progressView.props.tasks.length === 2 && !overview.some((node) => node.children.includes('studyNoTodayPlan')),
    'today shows modern study tasks even with no legacy plan and excludes future tasks')
  assert(progress.some((node) => node.props.role === 'status' && node.children.includes('1/2 complete')) &&
    progress.some((node) => node.children.includes('New 2/5')) &&
    progress.some((node) => node.children.includes('Review 3/10')), 'today counts completion and shows new and review progress')
  const sharedProgress = descendants(TodayStudyProgress({
    t, tasks: [{ ...tasks[0], externalWorkspaceId: 'linked', shared: true }],
  }))
  assert(sharedProgress.some((node) => node.children.includes('studyExternalShared')),
    'today labels a shared course consistently with study planning and external workspaces')
  const groupOverview = overview.find((node) => node.props.overview === true && typeof node.type === 'function')
  const selectedCourse = { ...tasks[0], id: 'selected-course', title: 'Selected course', externalWorkspaceId: 'group-linked', dshOnly: true }
  const unselectedCourse = { ...selectedCourse, id: 'other-course', title: 'Unselected course' }
  const todaysGroup = { id: 'study-group', title: 'Today’s group', shared: true, tasks: [selectedCourse, unselectedCourse],
    selectedTaskIds: [selectedCourse.id], completed: 0 }
  stateIndex = 0
  ReactStub.useState = (initial) => originalUseState(stateIndex++ === 0 ? [todaysGroup] : initial)
  const groupProgress = descendants(groupOverview.type(groupOverview.props))
  assert(groupProgress.some((node) => node.children.includes(selectedCourse.title)) &&
    !groupProgress.some((node) => node.children.includes(unselectedCourse.title)), 'today’s group overview lists only selected courses')
} finally {
  ReactStub.useState = originalUseState
}
const mistakeState = []
let callIndex = 0
ReactStub.useState = (initial) => {
  const index = callIndex++
  if (!(index in mistakeState)) mistakeState[index] = typeof initial === 'function' ? initial() : initial
  return [mistakeState[index], (value) => { mistakeState[index] = value }]
}
const mistake = {
  id: 'offline-mistake', question: '题干\nA. 选项一\nB. 选项二', memoryTip: '主动回忆线索',
  sources: [{ title: '参考资料', url: 'https://example.invalid/book', pdfPage: 4, bookPage: 'iii' }],
}
const renderMistakes = () => {
  callIndex = 0
  const props = { t: (key) => key, items: [mistake] }
  return descendants(plugin.__internals.MistakeTab(props))
}
try {
  renderMistakes().find((node) => node.props.key === mistake.id && node.props.onDoubleClick).props.onDoubleClick()
  const preview = renderMistakes().find((node) => node.props.title === 'mistakePreview')
  const previewParts = descendants(preview)
  assert(previewParts.some((node) => node.children.includes(mistake.question)) &&
    previewParts.some((node) => node.children.includes(mistake.memoryTip)) &&
    previewParts.some((node) => node.children.some((one) => typeof one === 'string' && one.includes(mistake.sources[0].url))),
    'the mistake details show the full multiline question, retrieval cue, and source')
  previewParts.find((node) => typeof node.props.onClick === 'function' && node.children.includes('edit')).props.onClick()
  assert(renderMistakes().some((node) => node.type === 'textarea' && node.props.value === mistake.question),
    'the mistake editor keeps the original lines and all options')
} finally {
  ReactStub.useState = originalUseState
}

const previousFetch = globalThis.fetch
const previousDocument = globalThis.document
globalThis.document = { baseURI: 'http://example.invalid/' }
try {
  let writes = 0
  let reads = 0
  globalThis.fetch = async (url, request) => {
    if (!String(url).endsWith('/audit-transport')) return previousFetch(url, request);
    if (request.method === 'POST') {
      writes++
      throw new TypeError('connection lost after the write committed')
    }
    if (++reads === 1) return { status: 503 }
    return { status: 200, json: async () => ({ ok: true, data: 'restored' }) }
  }
  const failed = await plugin.__internals.api('audit-transport', { title: 'synthetic' }).then(() => false, () => true)
  assert(failed && writes === 1, 'a lost write response is not retried')
  assert(await plugin.__internals.api('audit-transport') === 'restored' && reads === 2, 'reads can still retry after a temporary failure')
} finally {
  globalThis.fetch = previousFetch
  if (previousDocument === undefined) delete globalThis.document
  else globalThis.document = previousDocument
}

const { createStudyClock, queueStudyActivity } = plugin.__internals
let observedAt = 10000
let shown = true
const spans = []
const clock = createStudyClock({ now: () => observedAt, visible: () => shown, report: (from, to) => spans.push({ from, to }) })
clock.sample()
observedAt += 100
clock.activity()
assert(spans.length === 0, 'typing refreshes the idle deadline without generating per-keystroke requests')
observedAt = 25000
clock.sample()
observedAt = 31625
shown = false
clock.stop()
observedAt = 50000
clock.sample()
shown = true
clock.activity()
observedAt = 52500
clock.stop()
assert(JSON.stringify(spans) === JSON.stringify([{ from: 10000, to: 25000 }, { from: 25000, to: 31625 }, { from: 50000, to: 52500 }]),
  'switching away flushes the exact last interval and time out of view is skipped')
observedAt = 100000
clock.activity()
for (; observedAt < 396000; observedAt += 15000) clock.sample()
observedAt = 410000
clock.sample()
assert(spans.at(-1).to === 400000, 'the last visible interval stops at the exact five-minute idle boundary')
clock.activity()
const afterIdle = spans.length
observedAt += 120000
clock.sample()
assert(spans.length === afterIdle, 'a stalled renderer or computer sleep does not count the missing interval')

const deliver = []
const realTimeout = globalThis.setTimeout
let retryActivity
globalThis.document = { baseURI: 'http://example.invalid/' }
globalThis.setTimeout = (callback, delay, ...args) => {
  if (delay !== 5000) return realTimeout(callback, delay, ...args)
  retryActivity = callback
  return 1
}
globalThis.fetch = async (url, init) => {
  if (!String(url).endsWith('/habit.beat')) return previousFetch(url, init)
  deliver.push(JSON.parse(init.body).spans)
  if (deliver.length === 1) throw new TypeError('simulated temporary transport loss')
  return { ok: true }
}
try {
  const instant = Date.now() - 1000
  queueStudyActivity('synthetic-study-session', instant, instant + 600)
  await new Promise(setImmediate)
  queueStudyActivity('synthetic-study-session', instant + 600, instant + 900)
  retryActivity()
  await new Promise(setImmediate)
  assert(deliver.length === 2 && deliver[1].length === 2 && deliver[1][0].from === deliver[0][0].from && deliver[1][0].to === deliver[0][0].to,
    'a missed request retries the original span together with time observed since then')
} finally {
  globalThis.fetch = previousFetch
  globalThis.setTimeout = realTimeout
  if (previousDocument === undefined) delete globalThis.document
  else globalThis.document = previousDocument
}

console.log('\nclient smoke test passed')
