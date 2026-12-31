import { DatabaseSync, backup } from 'node:sqlite'
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, renameSync, realpathSync, rmdirSync, rmSync, statSync } from 'node:fs'
import { cp } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { KIT, TOOL_REQUESTS, WORKSPACE_VERSION, clearStudyRequests, entry, knowledgeFile, readWorkspaceSettings, sourceDetails, trimText, validWeekEntry, writeLocalFile } from './study-workspace-protocol.mjs'

export class ExternalStudyInputError extends Error {}

const RULES = 'AGENTS.md'
const OVERRIDE = 'AGENTS.override.md'
const START = '<!-- BEGIN DSH LEARNING PRESET -->'
const END = '<!-- END DSH LEARNING PRESET -->'
// Serve the exact managed blocks used during installation, never a copy of a
// user's AGENTS.md. The packaged Markdown files can also be copied directly.
export const externalPresetSamples = Object.freeze({
  course: externalRulesBlock(readFileSync(new URL('../../templates/external-agent.md', import.meta.url), 'utf8')),
  group: externalRulesBlock(readFileSync(new URL('../../templates/external-group-agent.md', import.meta.url), 'utf8')),
})

// Agents and the panel use the same bundled text. Do not use readExternalRules
// here: it reads private workspace instructions and builds an update plan.
export function readAgentSample(input = {}, fallback = 'course') {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some((key) => key !== 'kind' && key !== 'ifRevision')) {
    throw new ExternalStudyInputError('只接受 kind 和 ifRevision，不能读取指定路径或工作区文件。')
  }
  const kind = input.kind === undefined || input.kind === 'auto' ? fallback : input.kind
  if (kind !== 'course' && kind !== 'group') throw new ExternalStudyInputError('请选择 auto、course 或 group。')
  if (input.ifRevision !== undefined &&
      (typeof input.ifRevision !== 'string' || !/^[a-f0-9]{64}$/i.test(input.ifRevision))) {
    throw new ExternalStudyInputError('请传入上次读取样例返回的 revision，或省略 ifRevision 获取全文。')
  }
  const content = externalPresetSamples[kind]
  const revision = createHash('sha256').update(content.replace(/\r\n/g, '\n')).digest('hex')
  if (revision === input.ifRevision?.toLowerCase()) return { kind, revision, unchanged: true }
  return { kind, revision, unchanged: false, content }
}

const overrideRules = START + '\n在处理学习任务前，请先读取同目录的 AGENTS.md，按其中的 Life Planner 学习模式预设执行。\n' + END
const kitFiles = {
  'study.mjs': './study-workspace-agent.mjs',
  'study-attempts.mjs': './study-attempts.mjs',
  'study-knowledge.mjs': './study-knowledge.mjs',
  'study-workspace-protocol.mjs': './study-workspace-protocol.mjs',
  'study-tool-client.mjs': './study-tool-client.mjs',
  'planning-tool-names.mjs': './planning-tool-names.mjs',
}
const templateKinds = new Set(['list', 'tree', 'bank'])
const canRead = 1024 * 1024

const includes = (root, target) => {
  const rest = relative(root, target)
  return rest === '' || (!isAbsolute(rest) && rest !== '..' && !rest.startsWith('..' + sep))
}

function pathKey(value) {
  const path = resolve(value).normalize('NFC')
  return process.platform === 'win32' ? path.toLowerCase() : path
}

function fileText(root, names, limit = canRead) {
  const file = entry(root, names, 'file', limit)
  return file === null ? null : new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(file))
}

function writeIfChanged(root, names, content, limit = canRead) {
  if (fileText(root, names, limit) !== content) writeLocalFile(join(root, ...names), content)
}

function patchRules(current, managed) {
  const before = current ?? ''
  const start = before.indexOf(START)
  const end = before.indexOf(END)
  if ((start < 0) !== (end < 0) || (start >= 0 && (
    start >= end || before.indexOf(START, start + START.length) !== -1 || before.indexOf(END, end + END.length) !== -1
  ))) throw new ExternalStudyInputError("学习预设标记不完整或重复，请检查已有的 AGENTS 指令文件。")
  let next = before
  if (start >= 0) {
    // A previous local installer placed supplemental notes at the end of
    // the managed block. Keep that section outside it on explicit refresh.
    const previous = before.slice(start + START.length, end)
    const notes = previous.match(/^### 本机补充说明[ \t]*\r?\n[\s\S]*$/m)
    const keep = notes ? '\n\n' + notes[0].replace(/\r?\n$/, '') : ''
    next = before.slice(0, start) + managed + keep + before.slice(end + END.length)
  }
  else next += (before ? (before.endsWith('\n') ? '\n' : '\n\n') : '') + managed + '\n'
  if (Buffer.byteLength(next, 'utf8') > canRead) throw new ExternalStudyInputError("追加预设后的 AGENTS 指令文件太大。")
  return { next, needsApproval: current !== null && start < 0 }
}

export function readExternalRules(root, managed = externalPresetSamples.course) {
  const main = fileText(root, [RULES])
  const override = fileText(root, [OVERRIDE])
  const changes = [{ name: RULES, before: main, managed, ...patchRules(main, managed) }]
  if (override !== null) changes.push({ name: OVERRIDE, before: override, managed: overrideRules, ...patchRules(override, overrideRules) })
  return {
    changes,
    preview: changes.map((change) => change.name + '\n\n' + change.managed).join('\n\n'),
    needsApproval: changes.some((change) => change.needsApproval),
    revision: createHash('sha256').update(JSON.stringify(changes.map(({ before, managed }) => [before, managed]))).digest('hex'),
  }
}

export function externalRulesBlock(template) {
  const text = template.trim()
  if (text.startsWith(START) && text.endsWith(END)) return text
  return START + '\n' + text + '\n' + END
}

export function installGroupKit(root, changes, content) {
  const snapshot = [KIT, 'group.json']
  const script = [KIT, 'group.mjs']
  const protocol = [KIT, 'study-workspace-protocol.mjs']
  const ignored = [KIT, '.gitignore']
  if (entry(root, [KIT], 'directory') && !fileText(root, snapshot)) {
    throw new ExternalStudyInputError('父目录中的 .dsh-study 已被其他用途占用。')
  }
  const files = [
    [script, readFileSync(new URL('./study-group-agent.mjs', import.meta.url), 'utf8')],
    [protocol, readFileSync(new URL(kitFiles[protocol[1]], import.meta.url), 'utf8')],
    [[KIT, 'study-tool-client.mjs'], readFileSync(new URL(kitFiles['study-tool-client.mjs'], import.meta.url), 'utf8')],
    [[KIT, 'planning-tool-names.mjs'], readFileSync(new URL(kitFiles['planning-tool-names.mjs'], import.meta.url), 'utf8')],
    ...(!fileText(root, ignored) ? [[ignored, '*\n']] : []),
    ...changes.map((change) => [[change.name], change.next]),
    [snapshot, content],
  ].map(([names, next]) => ({ names, next, before: fileText(root, names, 512 * 1024) }))
  mkdirSync(join(root, KIT), { recursive: true })
  const completed = []
  try {
    for (const file of files) {
      if (file.before === file.next) continue
      writeLocalFile(join(root, ...file.names), file.next)
      completed.push(file)
    }
  } catch (error) {
    for (const file of completed.reverse()) {
      const path = join(root, ...file.names)
      if (file.before === null) rmSync(path)
      else writeLocalFile(path, file.before)
    }
    if (!files.at(-1).before) {
      try { rmdirSync(join(root, KIT)) } catch { /* Preserve unrelated files. */ }
    }
    throw error
  }
}

function installKit(root, id, changes, snapshot) {
  const previous = readWorkspaceSettings(root)
  if (previous && previous.id !== id) throw new ExternalStudyInputError("所选文件夹属于另一个学习工作区。")
  if (!previous && entry(root, [KIT], 'directory')) throw new ExternalStudyInputError("这个文件夹中的 .dsh-study 目录已被使用。")
  for (const name of [...Object.keys(kitFiles), '.gitignore']) entry(root, [KIT, name])
  const bank = knowledgeFile(root)
  const mode = bank ? statSync(bank).mode & 0o777 : 0
  mkdirSync(join(root, KIT), { recursive: true })
  const completed = []
  let madeWritable = false
  function replace(names, before, next) {
    if (before === next) return
    const path = join(root, ...names)
    writeLocalFile(path, next)
    completed.push({ path, before })
  }
  try {
    for (const [name, source] of Object.entries(kitFiles)) {
      replace([KIT, name], fileText(root, [KIT, name]), readFileSync(new URL(source, import.meta.url), 'utf8'))
    }
    if (!entry(root, [KIT, '.gitignore'])) replace([KIT, '.gitignore'], null, '*\n')
    for (const change of changes) replace([change.name], change.before, change.next)
    if (bank && !(mode & 0o200)) {
      chmodSync(bank, 0o600)
      madeWritable = true
    }
    if (snapshot) writeIfChanged(root, [KIT, 'workspace.json'], JSON.stringify(snapshot, null, 2) + '\n', 512 * 1024)
  } catch (error) {
    // Leave a new failed install retryable while retaining any existing rules.
    for (const change of completed.reverse()) {
      if (change.before === null) rmSync(change.path)
      else writeLocalFile(change.path, change.before)
    }
    if (madeWritable) chmodSync(bank, mode)
    if (!previous) rmSync(join(root, KIT), { recursive: true, force: true })
    throw error
  }
}

async function stageLearningCopy(sourceRoot, root) {
  // Install a complete copy in a temporary sibling and never merge over the
  // destination's own learning files. SQLite backup includes any committed WAL.
  if (entry(root, ['learning'], 'directory')) throw new ExternalStudyInputError("目标目录已有学习文件，请使用原文件夹或选择一个空目录。")
  const source = entry(sourceRoot, ['learning'], 'directory')
  if (!source) return
  const staging = mkdtempSync(join(root, '.dsh-study-transfer-'))
  try {
    const bank = knowledgeFile(sourceRoot)
    cpSync(source, staging, {
      recursive: true, errorOnExist: true,
      filter: (path) => {
        const paths = relative(source, path).split(sep).filter(Boolean)
        if (paths[0] === '.run' || (paths.length === 1 && /^knowledge\.db(?:-journal|-wal|-shm)?$/.test(paths[0]))) return false
        if (paths.length) {
          // cpSync can preserve symlinks, which would make the new folder depend
          // on the location of the old one.
          const destination = resolve(path)
          const statPath = realpathSync(destination)
          if (pathKey(statPath) !== pathKey(destination)) throw new ExternalStudyInputError("原学习目录里有链接文件，请先把相应资料复制为普通文件。")
        }
        return true
      },
    })
    if (bank) {
      const db = new DatabaseSync(bank, { readOnly: true })
      try { await backup(db, join(staging, 'knowledge.db')) }
      finally { db.close() }
    }
    return staging
  } catch (error) {
    rmSync(staging, { recursive: true, force: true })
    throw error
  }
}

export function chooseStudyFolder() {
  const platform = process.platform
  if (platform !== 'win32' && platform !== 'darwin' && platform !== 'linux') return Promise.resolve('')
  let command
  let args
  if (platform === 'win32') {
    command = 'powershell.exe'
    const script = '[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); ' +
      'Add-Type -AssemblyName System.Windows.Forms; $dialog=New-Object System.Windows.Forms.FolderBrowserDialog; ' +
      '$dialog.Description="Select a study workspace"; $dialog.ShowNewFolderButton=$false; ' +
      'try { if ($dialog.ShowDialog() -eq "OK") { [Console]::Write($dialog.SelectedPath) } } finally { $dialog.Dispose() }'
    args = ['-NoProfile', '-STA', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')]
  } else if (platform === 'darwin') {
    command = 'osascript'
    args = ['-e', 'POSIX path of (choose folder with prompt "Select a study workspace")']
  } else {
    command = 'zenity'
    args = ['--file-selection', '--directory', '--title=Select a study workspace']
  }
  return new Promise((done) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, timeout: 120000 })
    child.stdout.setEncoding('utf8')
    let output = ''
    child.stdout.on('data', (text) => { output += text })
    child.once('error', () => done(''))
    child.once('close', (code) => done(code === 0 ? output.trimEnd() : ''))
  })
}

// Workspace ownership is separate from the task. In this version one active
// task belongs to a workspace; task dependencies can use task IDs independently.
export function createExternalStudy(db, deps) {
  db.exec('CREATE TABLE IF NOT EXISTS external_study_workspaces (' +
    'id TEXT PRIMARY KEY, path TEXT NOT NULL, path_key TEXT NOT NULL UNIQUE, ' +
    'agent TEXT NOT NULL DEFAULT \'\', cursor INTEGER NOT NULL DEFAULT 0, last_sync TEXT, error TEXT NOT NULL DEFAULT \'\');' +
    'CREATE TABLE IF NOT EXISTS external_study_links (' +
    'workspace_id TEXT PRIMARY KEY REFERENCES external_study_workspaces(id) ON DELETE CASCADE, ' +
    'task_id TEXT NOT NULL UNIQUE REFERENCES study_tasks(id) ON DELETE CASCADE, active INTEGER NOT NULL);')
  db.exec('CREATE TABLE IF NOT EXISTS study_course_host_access (' +
    'task_id TEXT PRIMARY KEY REFERENCES study_tasks(id) ON DELETE CASCADE, key TEXT NOT NULL);')
  if (!db.prepare('PRAGMA table_info(external_study_links)').all().some((row) => row.name === 'shared')) {
    db.exec('ALTER TABLE external_study_links ADD COLUMN shared INTEGER NOT NULL DEFAULT 0')
  }

  const joinLinks = ' FROM external_study_workspaces AS w JOIN external_study_links AS l ON w.id=l.workspace_id'
  const getByPath = (path) => db.prepare('SELECT * FROM external_study_workspaces WHERE path_key=?').get(pathKey(path))
  const getWorkspace = (id) => db.prepare('SELECT * FROM external_study_workspaces WHERE id=?').get(id)
  const getLink = (id) => db.prepare('SELECT * FROM external_study_links WHERE workspace_id=?').get(id)
  const forTask = (id) => db.prepare('SELECT w.*,l.shared' + joinLinks + ' WHERE l.task_id=? AND l.active=1').get(id)
  const active = () => db.prepare('SELECT w.*,l.task_id,l.shared' + joinLinks + ' WHERE l.active=1 ORDER BY w.path').all()
  const isMissing = (folder, id) => {
    try {
      return pathKey(realpathSync(folder)) !== pathKey(folder) || readWorkspaceSettings(folder)?.id !== id
    } catch { return true }
  }

  function validateRoot(input) {
    const path = trimText(input, 8192)
    if (!isAbsolute(path)) throw new ExternalStudyInputError("请选择已有文件夹，或输入它的完整路径。")
    const root = realpathSync(path)
    if (root === dirname(root) || includes(deps.dataDir, root) || includes(root, deps.dataDir)) {
      throw new ExternalStudyInputError("请选择插件数据目录之外的学习文件夹。")
    }
    entry(dirname(root), [basename(root)], 'directory')
    return root
  }

  function matchingTask(root) {
    return db.prepare('SELECT id,workspace_path FROM study_tasks').all().find((task) => {
      let path = task.workspace_path
      try { path = realpathSync(path) } catch { /* An unavailable folder may have been moved. */ }
      return pathKey(path) === pathKey(root)
    })
  }

  function prepare(input) {
    const root = validateRoot(input.path)
    if (deps.groupAt(root)) throw new ExternalStudyInputError('请从学习任务列表选择该任务分组。')
    const onDisk = readWorkspaceSettings(root)
    const knownPath = getByPath(root)
    const known = onDisk ? getWorkspace(onDisk.id) : knownPath
    if (onDisk && (!known || (knownPath && knownPath.id !== known.id))) {
      throw new ExternalStudyInputError("此文件夹已登记到另一个学习工作区或配置。")
    }
    if (!onDisk && (known?.cursor || entry(root, [KIT], 'directory'))) {
      throw new ExternalStudyInputError("工作区设置文件缺失，或安装目录已被占用。")
    }
    const link = onDisk ? getLink(onDisk.id) : undefined
    if (input.refreshId !== undefined && (!link?.active || input.refreshId !== known?.id)) {
      throw new ExternalStudyInputError("工作区关联已变化，请从列表重新选择。")
    }
    if (known && known.path_key !== pathKey(root) && (link?.active || !isMissing(known.path, known.id))) {
      throw new ExternalStudyInputError("移动目录后，请在原外部工作区点「重新定位」。")
    }
    let taskId = trimText(input.taskId, 160) || null
    const share = input.share === true
    if (share && !taskId) throw new ExternalStudyInputError('请选择已有学习任务。')
    if (share && pathKey(validateRoot(deps.task(taskId).workspace_path)) !== pathKey(root)) {
      throw new ExternalStudyInputError('共享已有任务时，请使用它的原工作区。')
    }
    if (share && deps.groupOf(taskId) && input.independent !== true) {
      throw new ExternalStudyInputError('此课程已加入任务分组。请共享分组，或明确选择另开独立 Agent 入口。')
    }
    if (link) {
      if (taskId && taskId !== link.task_id) throw new ExternalStudyInputError("请将此文件夹重新关联到原学习任务。")
      taskId = link.task_id
      if (link.active) {
        if (share && (deps.dshOnly?.(taskId) || (!deps.groupOf?.(taskId) && !link.shared))) {
          return { root, share, taskId, taskTitle: deps.task(taskId).title, workspaceId: known.id, ...readExternalRules(root) }
        }
        if (deps.dshOnly?.(taskId)) throw new ExternalStudyInputError('此课程由任务分组管理，可开启独立共享。')
        const registered = { root, registered: true, workspaceId: known.id, taskId }
        if (!input.refreshId) return registered
        return { ...registered, ...readExternalRules(root), needsApproval: true }
      }
    }
    const matched = matchingTask(root)
    if (matched && taskId !== matched.id) throw new ExternalStudyInputError("这个文件夹已有学习任务，请在下拉框选择原任务接手。")
    const task = taskId ? deps.task(taskId) : null
    if (task && forTask(task.id)) throw new ExternalStudyInputError("这项任务已有外部工作区。")
    const original = task && existsSync(task.workspace_path) ? realpathSync(task.workspace_path) : null
    // Taking over preserves knowledge as well as the existing SQLite task ID.
    if (task && !original && !link && pathKey(task.workspace_path) !== pathKey(root)) throw new ExternalStudyInputError("原学习目录无法访问，请先恢复或定位原目录。")
    const transfer = original && pathKey(original) !== pathKey(root) && entry(original, ['learning'], 'directory')
    if (transfer && entry(root, ['learning'], 'directory')) throw new ExternalStudyInputError("目标目录已有学习文件，请选择原目录或一个空文件夹。")
    const instruction = readExternalRules(root)
    return { root, taskId, share, taskTitle: task?.title, workspaceId: known?.id, transfer: Boolean(transfer), ...instruction }
  }

  function settings(workspace, task, at, enabled = true) {
    const day = deps.studyDay(at)
    const progress = deps.progress(task.id, day)
    const goal = deps.target(task, day)
    const grouped = Boolean(deps.groupOf(task.id))
    return {
      version: WORKSPACE_VERSION, id: workspace.id, active: enabled, cursor: workspace.cursor,
      activeRoot: workspace.path, grouped, shared: !grouped && Boolean(workspace.shared),
      title: task.title, template: task.template, grading: deps.policy(task), askGrading: deps.askGrading(),
      runtime: { path: process.execPath, runAsNode: Boolean(process.versions.electron) || process.env.ELECTRON_RUN_AS_NODE === '1' },
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, day, progress, goal,
      defaults: { newTarget: task.daily_new, reviewTarget: task.daily_review },
      scheduled: Boolean(task.scheduled), scheduledAt: task.scheduled_at,
      history: deps.history(task.id),
      week: deps.week(),
      habits: enabled && !deps.dshOnly?.(task.id) ? deps.habits(workspace.id, workspace.path, at) : undefined,
      toolGrant: enabled && !deps.dshOnly?.(task.id) ? deps.toolGrant(workspace.id, workspace.path) : undefined,
      planningGrant: enabled && !deps.dshOnly?.(task.id) ? deps.planningGrant(workspace.id, workspace.path) : undefined,
      profileGrant: enabled && !deps.dshOnly?.(task.id) ? deps.profileGrant(workspace.id, workspace.path) : undefined,
      shelf: db.prepare('SELECT s.id,s.title,s.kind,s.path FROM study_task_materials m JOIN shelf_items s ON s.id=m.shelf_id WHERE m.task_id=? LIMIT 100').all(task.id),
    }
  }

  let attaching = false
  let attachingTask = null

  function assertTaskIdle(id) {
    if (attachingTask === id) throw new ExternalStudyInputError('这个学习目录正在迁入，请稍后再试。')
  }

  // An agent must not change the owner of a course in another agent's turn.
  // Read the existing journal without starting a round or creating a database.
  function assertCourseIdle(taskId, leaving = false) {
    assertTaskIdle(taskId)
    const folder = forTask(taskId)
    if (!folder) return
    if (isMissing(folder.path, folder.id)) throw new ExternalStudyInputError('请先恢复课程的原工作区。')
    const bank = knowledgeFile(folder.path)
    if (!bank) return
    const conn = new DatabaseSync(bank, { readOnly: true })
    try {
      conn.exec('PRAGMA busy_timeout=200; PRAGMA trusted_schema=OFF')
      const table = conn.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?")
      if (table.get('lp_study_lease') && conn.prepare(
        'SELECT 1 FROM lp_study_lease WHERE workspace_id=? AND expires>?').get(folder.id, Date.now())) {
        throw new ExternalStudyInputError('这门课程正在使用中。请先释放课程占用再调整分组。')
      }
      if (leaving && table.get('lp_external_rounds') && conn.prepare(
        'SELECT 1 FROM lp_external_rounds WHERE workspace_id=? AND finished=0').get(folder.id)) {
        throw new ExternalStudyInputError('这门课程还有未结束的题组。请先完成或经用户确认结束该轮。')
      }
    } finally { conn.close() }
  }

  function waitForKnowledgeWriter(root) {
    const bank = knowledgeFile(root)
    if (!bank) return
    const conn = new DatabaseSync(bank)
    try { conn.exec('PRAGMA busy_timeout=200; BEGIN IMMEDIATE; COMMIT') }
    catch (error) {
      if (error.errcode === 5) throw new ExternalStudyInputError('有 Agent 正在写入，请稍后再试。')
      throw error
    } finally { conn.close() }
  }

  function installGroupCourse(taskId, source, destination, workspace, externalManagement, associate) {
    writeCourseManagement(destination, taskId, externalManagement, () => {
      const id = workspace?.id || randomUUID()
      if (pathKey(source) !== pathKey(destination) || !externalManagement) deps.clearPermissions(id, source)
      db.prepare('INSERT INTO external_study_workspaces (id,path,path_key) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET path=excluded.path,path_key=excluded.path_key')
        .run(id, destination, pathKey(destination))
      db.prepare('INSERT INTO external_study_links (workspace_id,task_id,active) VALUES (?,?,1) ON CONFLICT(workspace_id) DO UPDATE SET active=1,shared=0')
        .run(id, taskId)
      db.prepare('UPDATE study_tasks SET workspace_path=? WHERE id=?').run(destination, taskId)
      associate()
      // Joining a group is not a request to upgrade a course's existing rules.
      // Only add missing blocks. Explicit preset refresh handles replacement.
      const missingRules = readExternalRules(destination).changes.filter(({ before }) => !before?.includes(START))
      installKit(destination, id, missingRules, settings(forTask(taskId), deps.task(taskId), new Date()))
    })
  }

  function enrollNewCourse(taskId, groupRoot, associate) {
    const root = validateRoot(deps.task(taskId).workspace_path)
    const workspace = getByPath(root)
    const config = readWorkspaceSettings(root)
    const retired = workspace && config?.id === workspace.id && config.active === false && !getLink(workspace.id)
    if (pathKey(dirname(root)) !== pathKey(groupRoot) || ((workspace || config) && !retired)) {
      throw new ExternalStudyInputError('请选择分组下尚未关联的直接子目录。')
    }
    installGroupCourse(taskId, root, root, workspace, false, associate)
  }

  async function migrateIntoGroup(taskId, group, externalManagement, associate) {
    if (attaching) throw new ExternalStudyInputError('另一个学习目录正在迁入，请稍后再试。')
    const task = deps.task(taskId)
    const source = validateRoot(task.workspace_path)
    const root = validateRoot(group.root)
    const destination = join(root, basename(source))
    const moving = pathKey(destination) !== pathKey(source)
    if (moving && (includes(source, destination) || existsSync(destination))) throw new ExternalStudyInputError('目标课程目录已存在或与原目录重叠。')
    const old = readWorkspaceSettings(source)
    const workspace = old ? getWorkspace(old.id) : null
    if (old && (!workspace || getLink(old.id)?.task_id !== taskId || pathKey(workspace.path) !== pathKey(source))) {
      throw new ExternalStudyInputError('原课程目录的登记与当前学习任务不一致。')
    }
    deps.recoverNative(task)
    const configPath = join(source, KIT, 'workspace.json')
    const originalConfig = old ? readFileSync(configPath, 'utf8') : null
    attaching = true
    attachingTask = taskId
    let stage
    let copyRoot
    let installed = false
    let frozen = false
    try {
      if (moving && old) {
        writeLocalFile(configPath, JSON.stringify({ ...old, active: false, habits: undefined, toolGrant: undefined, planningGrant: undefined, profileGrant: undefined }, null, 2) + '\n')
        frozen = true
        waitForKnowledgeWriter(source)
      }
      if (moving) {
        stage = mkdtempSync(join(root, '.dsh-study-move-'))
        copyRoot = join(stage, 'course')
        const book = knowledgeFile(source)
        await cp(source, copyRoot, {
          recursive: true, errorOnExist: true, force: false,
          filter(path) {
            const parts = relative(source, path).split(sep).filter(Boolean)
            if (parts.length === 2 && parts[0] === 'learning' && /^(?:knowledge\.db(?:-wal|-shm|-journal)?|\.run)$/.test(parts[1])) return false
            if (parts[0] === KIT && parts[1] === TOOL_REQUESTS) return false
            if (pathKey(realpathSync(path)) !== pathKey(path)) throw new ExternalStudyInputError('课程目录中含链接文件，请先核对其位置。')
            return true
          },
        })
        if (book) {
          const conn = new DatabaseSync(book, { readOnly: true })
          const copyPath = join(copyRoot, 'learning', 'knowledge.db')
          try { await backup(conn, copyPath) } finally { conn.close() }
          const copy = new DatabaseSync(copyPath)
          try {
            if (copy.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw new Error('课程知识库副本校验失败')
            // The source is frozen. Keep unfinished rounds, but release any lease that belonged to its old path.
            if (old && copy.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='lp_study_lease'").get()) {
              copy.prepare('DELETE FROM lp_study_lease WHERE workspace_id=?').run(old.id)
            }
          } finally { copy.close() }
        }
        if (existsSync(destination)) throw new ExternalStudyInputError('目标课程目录已被占用。')
        renameSync(copyRoot, destination)
        installed = true
      }
      installGroupCourse(taskId, source, destination, workspace, externalManagement, associate)
    } catch (error) {
      if (installed) renameSync(destination, copyRoot)
      if (frozen) writeLocalFile(configPath, originalConfig)
      throw error
    } finally {
      try {
        if (stage) rmSync(stage, { recursive: true, force: true })
      } finally {
        attaching = false
        attachingTask = null
      }
    }
    syncTask(taskId)
  }
  async function attach(input) {
    if (attaching) throw new ExternalStudyInputError("另一个工作区正在导入，请等它完成。")
    attaching = true
    let staging
    let installedLearning
    try {
      const plan = prepare(input)
      if (plan.registered && !input.refreshId) return { id: plan.workspaceId, taskId: plan.taskId }
      if (plan.revision !== input.revision || (plan.needsApproval && input.append !== true)) {
        throw new ExternalStudyInputError("请先检查并确认当前的 AGENTS 指令变更。")
      }
      if (plan.registered) {
        installKit(plan.root, plan.workspaceId, plan.changes)
        return { id: plan.workspaceId, taskId: plan.taskId }
      }
      const old = plan.taskId && deps.task(plan.taskId)
      if (old && !forTask(old.id)) deps.recoverNative(old)
      if (old && plan.share && deps.groupOf?.(old.id)) {
        setCourseManagement(old.id, true, () => deps.allowIndependentCourse(old.id), plan.changes)
        return { id: plan.workspaceId, taskId: old.id }
      }
      attachingTask = old?.id ?? null
      const id = plan.workspaceId || randomUUID()
      if (plan.transfer) {
        staging = await stageLearningCopy(realpathSync(old.workspace_path), plan.root)
        const checked = prepare(input)
        if (plan.revision !== checked.revision || plan.taskId !== checked.taskId || !checked.transfer) {
          throw new ExternalStudyInputError("复制期间工作区有更新，请重新检查后再导入。")
        }
      }
      const name = trimText(input.title, 160) || basename(plan.root)
      const template = templateKinds.has(input.template) ? input.template : 'list'
      return deps.write(() => {
        const task = old ? deps.task(old.id) : deps.task(deps.register({ title: name, workspacePath: plan.root, template }).id)
        db.prepare('INSERT INTO external_study_workspaces (id,path,path_key) VALUES (?,?,?) ' +
          'ON CONFLICT(id) DO UPDATE SET path=excluded.path,path_key=excluded.path_key').run(id, plan.root, pathKey(plan.root))
        db.prepare('INSERT INTO external_study_links (workspace_id,task_id,active,shared) VALUES (?,?,1,?) ' +
          'ON CONFLICT(workspace_id) DO UPDATE SET active=1,shared=MAX(shared,excluded.shared)').run(id, task.id, Number(plan.share))
        db.prepare('UPDATE study_tasks SET workspace_path=?, updated_at=? WHERE id=?')
          .run(plan.root, new Date().toISOString(), task.id)
        const config = settings(forTask(task.id), deps.task(task.id), new Date())
        if (staging) {
          const destination = join(plan.root, 'learning')
          renameSync(staging, destination)
          installedLearning = destination
        }
        installKit(plan.root, id, plan.changes, config)
        return { id, taskId: task.id }
      })
    } catch (error) {
      // The old worktree still holds the original database and materials.
      if (installedLearning) renameSync(installedLearning, staging)
      throw error
    } finally {
      if (staging) rmSync(staging, { recursive: true, force: true })
      attachingTask = null
      attaching = false
    }
  }

  function relocate(id, input) {
    const folder = getWorkspace(id)
    const link = getLink(id)
    if (!folder || !link?.active) throw new ExternalStudyInputError("未找到对应的外部工作区。")
    assertTaskIdle(link.task_id)
    if (deps.groupOf?.(link.task_id)) throw new ExternalStudyInputError('此课程随父工作区管理，不能单独重新定位。')
    const root = validateRoot(input)
    if (readWorkspaceSettings(root)?.id !== id) throw new ExternalStudyInputError("请选择包含原有 .dsh-study 文件的已移动目录。")
    if (pathKey(root) !== folder.path_key && !isMissing(folder.path, id)) {
      throw new ExternalStudyInputError("原文件夹仍可访问。移动文件夹后再重新定位。")
    }
    const match = matchingTask(root)
    if (match && match.id !== link.task_id) throw new ExternalStudyInputError("另有学习任务正在使用此文件夹。")
    const task = deps.task(link.task_id)
    deps.write(() => {
      if (pathKey(root) !== folder.path_key) {
        clearStudyRequests(root)
        deps.clearPermissions(id)
      }
      db.prepare('UPDATE external_study_workspaces SET path=?,path_key=?,error=? WHERE id=?')
        .run(root, pathKey(root), '', id)
      db.prepare('UPDATE study_tasks SET workspace_path=? WHERE id=?').run(root, link.task_id)
      writeIfChanged(root, [KIT, 'workspace.json'], JSON.stringify(settings(forTask(link.task_id), task, new Date()), null, 2) + '\n')
    })
    return { id, path: root }
  }

  function detach(id, removeTask, { requireIdle = false } = {}) {
    const folder = getWorkspace(id)
    const link = getLink(id)
    if (!folder || !link?.active) return { id }
    assertTaskIdle(link.task_id)
    if (!removeTask && deps.groupOf(link.task_id)) throw new ExternalStudyInputError('此课程属于任务分组，请使用「交回分组管理」。')
    function disconnect(root) {
      const retire = () => {
        deps.clearPermissions(id, root)
        db.prepare('UPDATE external_study_links SET active=0 WHERE workspace_id=?').run(id)
        removeTask?.()
      }
      // The workspace is already inactive. Retire the group-only marker and
      // host key atomically so a later independent share can start normally.
      if (root && deps.dshOnly?.(link.task_id)) writeCourseManagement(root, link.task_id, true, retire)
      else deps.write(retire)
    }
    // Import pending changes before disconnecting. Even when unavailable, the
    // original files and already imported progress are retained.
    if (isMissing(folder.path, id)) {
      disconnect()
      return { id }
    }
    const configPath = [KIT, 'workspace.json']
    const before = fileText(folder.path, configPath, 512 * 1024)
    const config = JSON.parse(before)
    writeIfChanged(folder.path, configPath,
      JSON.stringify({ ...config, active: false, grouped: false, habits: undefined, toolGrant: undefined, planningGrant: undefined, profileGrant: undefined }, null, 2) + '\n', 512 * 1024)
    try {
      waitForKnowledgeWriter(folder.path)
      if (requireIdle) assertCourseIdle(link.task_id, true)
      let synced
      for (let i = 0; i < 10; i++) {
        synced = syncOne({ ...forTask(link.task_id), task_id: link.task_id }, new Date(), false)
        if (synced.failed || !synced.more) break
      }
      if (synced.failed || synced.more) throw new ExternalStudyInputError("还有记录未同步，请在解除关联之前先同步。")
      disconnect(folder.path)
    } catch (error) {
      writeIfChanged(folder.path, configPath, before, 512 * 1024)
      throw error
    }
    return { id }
  }

  function resetAuthorizations(groups, clear) {
    if (attaching) throw new ExternalStudyInputError('有学习工作区正在迁入，请稍后再清空。')
    const folders = [
      ...groups.filter((group) => !group.missing),
      ...active().filter((folder) => !isMissing(folder.path, folder.id)),
    ]
    const changed = []
    try {
      for (const folder of folders) {
        const filename = folder.groupId ? 'group.json' : 'workspace.json'
        const before = fileText(folder.path, [KIT, filename], 512 * 1024)
        const config = JSON.parse(before)
        if (config?.id !== folder.id) throw new ExternalStudyInputError('有学习工作区的关联已变化，请重新核对后再清空。')
        const next = { ...config, active: false, habits: undefined, toolGrant: undefined, planningGrant: undefined, profileGrant: undefined }
        if (folder.groupId) next.share = null
        const file = join(folder.path, KIT, filename)
        writeLocalFile(file, JSON.stringify(next, null, 2) + '\n')
        changed.push({ file, before })
      }
      return clear()
    } catch (error) {
      for (const { file, before } of changed.reverse()) writeLocalFile(file, before)
      throw error
    }
  }

  function eventRows(folder) {
    const file = knowledgeFile(folder.path)
    const missing = () => {
      if (folder.cursor > 0) throw new ExternalStudyInputError("当前学习库早于上次同步，请恢复最新的学习库。")
      return []
    }
    if (!file) return missing()
    const source = new DatabaseSync(file, { readOnly: true })
    try {
      source.exec('PRAGMA busy_timeout=200; PRAGMA trusted_schema=OFF')
      const table = source.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='lp_external_journal'").get()
      if (!table) return missing()
      if (folder.cursor > 0 && !source.prepare('SELECT 1 FROM lp_external_journal WHERE workspace_id=? AND seq=?')
        .get(folder.id, folder.cursor)) return missing()
      return source.prepare('SELECT seq,at,kind,CASE WHEN length(payload)<=2000000 THEN payload END AS payload ' +
        'FROM lp_external_journal WHERE workspace_id=? AND seq>? ORDER BY seq LIMIT 100').all(folder.id, folder.cursor)
    } finally {
      source.close()
    }
  }

  function syncOne(folder, now, enabled = true) {
    const result = { imported: 0, skipped: 0, failed: false, more: false }
    try {
      if (isMissing(folder.path, folder.id)) return result
      const task = deps.task(folder.task_id)
      const rows = eventRows(folder)
      result.more = rows.length === 100
      let agent = folder.agent
      let cursor = folder.cursor
      deps.write(() => {
        for (const event of rows) {
          if (!Number.isSafeInteger(event.seq) || event.seq <= cursor) continue
          const at = new Date(event.at)
          let payload = null
          try { payload = JSON.parse(event.payload) } catch { /* Invalid records are reported below. */ }
          if (!payload || typeof payload !== 'object' || !Number.isFinite(at.getTime()) || at.getTime() > now.getTime() + 300000) {
            result.skipped++
          } else if (event.kind === 'agent' && trimText(payload.agent, 80)) {
            agent = trimText(payload.agent, 80)
            result.imported++
          } else if (event.kind === 'answer' && Array.isArray(payload.answers) && payload.answers.length <= 20) {
            const answers = payload.answers.filter((answer) => answer && trimText(answer.itemId, 160) &&
              typeof answer.isNew === 'boolean' && [true, false, null].includes(answer.correct))
              .map((answer) => ({
                ...answer, itemId: trimText(answer.itemId, 160),
                mistake: answer.mistake && typeof answer.mistake === 'object'
                  ? { ...answer.mistake, sources: sourceDetails(answer.mistake.sources) } : null,
              }))
            if (answers.length !== payload.answers.length || answers.length === 0) result.skipped++
            else {
              deps.answer(task.id, answers, at, now)
              result.imported++
            }
          } else if (event.kind === 'finish') {
            deps.finish(task.id, at, now)
            result.imported++
          } else if (event.kind === 'week' && Array.isArray(payload.days) && payload.days.length <= 7) {
            const days = payload.days.filter(validWeekEntry)
            if (days.length) { deps.addWeek(days); result.imported++ }
            if (!days.length || days.length !== payload.days.length) result.skipped++
          } else {
            result.skipped++
          }
          cursor = event.seq
        }
        if (rows.length) {
          db.prepare('UPDATE external_study_workspaces SET cursor=?,agent=?,last_sync=?,error=? WHERE id=?')
            .run(cursor, agent, now.toISOString(), result.skipped ? 'Some study records could not be read' : '', folder.id)
        }
      })
      const config = settings({ ...folder, cursor }, deps.task(task.id), now, enabled)
      writeIfChanged(folder.path, [KIT, 'workspace.json'], JSON.stringify(config, null, 2) + '\n', 512 * 1024)
      if (!rows.length && folder.error && folder.error !== 'Some study records could not be read') {
        db.prepare("UPDATE external_study_workspaces SET error='' WHERE id=?").run(folder.id)
      }
    } catch (error) {
      result.failed = true
      db.prepare('UPDATE external_study_workspaces SET error=? WHERE id=?')
        .run(trimText(error?.message, 240), folder.id)
    }
    return result
  }

  function sync(now = new Date()) {
    for (const folder of active()) {
      if (folder.task_id !== attachingTask) syncOne(folder, now)
    }
  }

  function syncTask(id) {
    if (id === attachingTask) return
    const folder = forTask(id)
    if (folder) syncOne({ ...folder, task_id: id }, new Date())
  }

  function writeCourseManagement(root, taskId, externalManagement, saveChoice) {
    const marker = [KIT, 'dsh-only.json']
    const previousMarker = fileText(root, marker)
    let markerChanged = false
    try {
      deps.write(() => {
        saveChoice()
        if (externalManagement) {
          if (previousMarker !== null) {
            rmSync(join(root, ...marker))
            markerChanged = true
          }
          db.prepare('DELETE FROM study_course_host_access WHERE task_id=?').run(taskId)
          return
        }
        const found = db.prepare('SELECT key FROM study_course_host_access WHERE task_id=?').get(taskId)
        const key = found?.key || randomUUID() + randomUUID()
        const nextMarker = JSON.stringify({ fingerprint: createHash('sha256').update(key).digest('hex') }) + '\n'
        if (nextMarker !== previousMarker) {
          writeLocalFile(join(root, ...marker), nextMarker)
          markerChanged = true
        }
        db.prepare('INSERT OR IGNORE INTO study_course_host_access VALUES (?,?)').run(taskId, key)
      })
    } catch (error) {
      if (markerChanged) {
        if (previousMarker === null) rmSync(join(root, ...marker), { force: true })
        else writeIfChanged(root, marker, previousMarker)
      }
      throw error
    }
  }

  function setCourseManagement(taskId, externalManagement, saveChoice, changes = []) {
    assertTaskIdle(taskId)
    const folder = forTask(taskId)
    if (!folder || isMissing(folder.path, folder.id)) throw new ExternalStudyInputError('找不到此课程的活动学习目录。')
    writeCourseManagement(folder.path, taskId, externalManagement, () => {
      installKit(folder.path, folder.id, changes)
      saveChoice()
      if (!externalManagement) deps.clearPermissions(folder.id, folder.path)
    })
    syncTask(taskId)
  }

  function groupCommand(taskId, operation, values = {}) {
    assertTaskIdle(taskId)
    const folder = forTask(taskId)
    if (!folder || isMissing(folder.path, folder.id)) throw new ExternalStudyInputError('找不到此课程的活动学习目录。')
    const command = {
      status: [], acquire: [], release: [], next: [String(values.count ?? 5), '-'], pick: ['-'], sources: ['-'],
      add: ['-'], answer: [String(values.roundId || ''), '-'], 'end-round': [String(values.roundId || '')], finish: [],
    }
    if (!Object.hasOwn(command, operation)) throw new ExternalStudyInputError('不支持的课程操作。')
    let key = db.prepare('SELECT key FROM study_course_host_access WHERE task_id=?').get(taskId)?.key
    if (!key && deps.dshOnly?.(taskId)) {
      setCourseManagement(taskId, false, () => {})
      key = db.prepare('SELECT key FROM study_course_host_access WHERE task_id=?').get(taskId)?.key
    }
    const env = { ...process.env, LP_STUDY_COURSE_ROOT: folder.path,
      LP_STUDY_HOLDER: trimText(values.holder, 100), LP_STUDY_HOST_KEY: key || '' }
    if (process.versions.electron) env.ELECTRON_RUN_AS_NODE = '1'
    const script = fileURLToPath(new URL(kitFiles['study.mjs'], import.meta.url))
    const payload = operation === 'next' && values.payload == null
      ? { newCount: values.newCount, reviewCount: values.reviewCount } : values.payload
    const result = spawnSync(process.execPath, [script, operation, ...command[operation]], {
      cwd: folder.path, input: JSON.stringify(payload ?? null), encoding: 'utf8', env,
      timeout: 20000, maxBuffer: 8 * 1024 * 1024, windowsHide: true,
    })
    if (result.status !== 0) {
      const detail = result.stderr?.match(/^Error: (.+)$/m)?.[1]
      throw new ExternalStudyInputError(detail || '课程工具执行失败。')
    }
    if (['answer', 'finish'].includes(operation)) syncTask(taskId)
    return JSON.parse(result.stdout)
  }

  function list() {
    return active().filter((folder) => !deps.dshOnly?.(folder.task_id)).map((folder) => {
      const { id, path, agent, last_sync: lastSync, task_id: taskId, error } = folder
      const parentGroupId = deps.groupOf(taskId) || null
      return { id, path, taskId, title: deps.task(taskId).title, agent, lastSync, error,
        shared: !parentGroupId && Boolean(folder.shared), parentGroupId, missing: isMissing(path, id) }
    })
  }

  function refreshTaskKit(taskId) {
    const folder = forTask(taskId)
    if (!folder || isMissing(folder.path, folder.id)) return
    if (deps.dshOnly?.(taskId)) setCourseManagement(taskId, false, () => {})
    else installKit(folder.path, folder.id, [])
  }

  return { list, prepare, attach, relocate, detach, resetAuthorizations, sync, syncTask, forTask, assertTaskIdle, assertCourseIdle, isMissing,
    migrateIntoGroup, enrollNewCourse, setCourseManagement, groupCommand, refreshTaskKit,
    isManaged: (id) => attachingTask === id || Boolean(forTask(id)) }
}
