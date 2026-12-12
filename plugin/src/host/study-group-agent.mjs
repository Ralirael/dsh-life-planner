import { DatabaseSync } from 'node:sqlite'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync, realpathSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { KIT, entry, readGroupSettings, requireHabitSummary, studyDayInZone } from './study-workspace-protocol.mjs'
import { studyToolClient } from './study-tool-client.mjs'

const root = realpathSync(join(dirname(fileURLToPath(import.meta.url)), '..'))
const group = readGroupSettings(root)
if (!group?.active || relative(root, group.root)) throw new Error('This group is not shared from this folder.')
const [action = 'status', ...args] = process.argv.slice(2)
const day = studyDayInZone(new Date(), group.timeZone)

if (action === 'status') {
  const { habits, toolGrant, planningGrant, profileGrant, ...status } = group
  console.log(JSON.stringify({ ...status, habitsShared: habits?.day === day, toolsShared: Boolean(toolGrant),
    planningShared: Boolean(planningGrant), profileShared: Boolean(profileGrant), currentDay: day, stale: day !== group.day }))
} else if (action === 'habits') {
  console.log(JSON.stringify(requireHabitSummary(group, day)))
} else if (['tools', 'call', 'result'].includes(action)) {
  console.log(JSON.stringify(await studyToolClient(root, group, action, args)))
} else if (action === 'today') {
  if (day !== group.day) throw new Error('Open Life Planner to refresh the group for the new study day.')
  const filename = relative(root, resolve(root, args[0] || ''))
  const inRoot = filename && !isAbsolute(filename) && filename !== '..' && !filename.startsWith('..' + sep)
  const input = args[0] === '-' ? 0 : inRoot ? entry(root, filename.split(sep), 'file', 64 * 1024) : null
  if (input === null) throw new Error('Pass a JSON file inside the parent folder or - for standard input.')
  const raw = readFileSync(input, 'utf8')
  if (Buffer.byteLength(raw) > 64 * 1024) throw new Error('Course selection is too large.')
  const ids = JSON.parse(raw)
  const available = new Set(group.tasks.filter((task) => (!task.scheduled && !task.missing) || group.selectedTaskIds.includes(task.id)).map((task) => task.id))
  if (!Array.isArray(ids) || ids.some((id) => !available.has(id))) throw new Error('Select IDs of available courses from the group status.')
  const name = 'group-requests.db'
  for (const suffix of ['', '-journal', '-wal', '-shm']) entry(root, [KIT, name + suffix])
  const db = new DatabaseSync(join(root, KIT, name))
  const id = randomUUID()
  try {
    db.exec('PRAGMA busy_timeout=2500; PRAGMA trusted_schema=OFF; CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, share TEXT NOT NULL, day TEXT NOT NULL, revision INTEGER NOT NULL, tasks TEXT NOT NULL);')
    db.prepare('INSERT INTO requests VALUES (?,?,?,?,?)').run(id, group.share, day, group.revision, JSON.stringify([...new Set(ids)]))
  } finally { db.close() }
  console.log(JSON.stringify({ queued: true, id, day }))
} else if (action === 'course') {
  const [id, operation, ...params] = args
  const task = group.tasks.find((item) => item.id === id)
  if (!task || task.missing) throw new Error('Choose an available course ID from the group status.')
  const folder = typeof task.folder !== 'string' || !task.folder || task.folder === '.' || task.folder === '..' ||
    isAbsolute(task.folder) || task.folder.includes('/') || task.folder.includes('\\')
    ? null : entry(root, [task.folder], 'directory')
  const script = folder && entry(folder, [KIT, 'study.mjs'])
  if (!script) throw new Error('The course helper is unavailable.')
  const env = { ...process.env, LP_STUDY_GROUP_ROOT: root }
  delete env.LP_STUDY_HOST_KEY
  if (process.versions.electron) env.ELECTRON_RUN_AS_NODE = '1'
  const result = spawnSync(process.execPath, [script, operation || 'status', ...params], {
    cwd: folder, env, stdio: 'inherit', windowsHide: true, timeout: 20000,
  })
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
} else {
  throw new Error('Commands: status, habits, tools, call <name> [JSON file or -], result <id>, today <JSON file or ->, course <taskId> <command>')
}
