import { DatabaseSync, backup } from 'node:sqlite'
import { spawn } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, renameSync, realpathSync, rmSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { KIT, WORKSPACE_VERSION, entry, knowledgeFile, readWorkspaceSettings, sourceDetails, trimText, writeLocalFile } from './study-workspace-protocol.mjs'

export class ExternalStudyInputError extends Error {}

const RULES = 'AGENTS.md'
const OVERRIDE = 'AGENTS.override.md'
const START = '<!-- BEGIN DSH LEARNING PRESET -->'
const END = '<!-- END DSH LEARNING PRESET -->'
const rules = START + '\n' + readFileSync(new URL('../../templates/external-agent.md', import.meta.url), 'utf8').trim() + '\n' + END
const overrideRules = START + '\n在处理学习任务前，请先读取同目录的 AGENTS.md，按其中的 DSH 学习模式预设执行。\n' + END
const kitFiles = {
  'study.mjs': './study-workspace-agent.mjs',
  'study-knowledge.mjs': './study-knowledge.mjs',
  'study-workspace-protocol.mjs': './study-workspace-protocol.mjs',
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
  if (start >= 0) next = before.slice(0, start) + managed + before.slice(end + END.length)
  else next += (before ? (before.endsWith('\n') ? '\n' : '\n\n') : '') + managed + '\n'
  if (Buffer.byteLength(next, 'utf8') > canRead) throw new ExternalStudyInputError("追加预设后的 AGENTS 指令文件太大。")
  return { next, needsApproval: current !== null && start < 0 }
}

function readRules(root) {
  const main = fileText(root, [RULES])
  const override = fileText(root, [OVERRIDE])
  const changes = [{ name: RULES, before: main, managed: rules, ...patchRules(main, rules) }]
  if (override !== null) changes.push({ name: OVERRIDE, before: override, managed: overrideRules, ...patchRules(override, overrideRules) })
  return {
    changes,
    preview: changes.map((change) => change.name + '\n\n' + change.managed).join('\n\n'),
    needsApproval: changes.some((change) => change.needsApproval),
    revision: createHash('sha256').update(JSON.stringify([main, override])).digest('hex'),
  }
}

function installKit(root, id, changes, snapshot) {
  const previous = readWorkspaceSettings(root)
  if (previous && previous.id !== id) throw new ExternalStudyInputError("所选文件夹属于另一个学习工作区。")
  if (!previous && entry(root, [KIT], 'directory')) throw new ExternalStudyInputError("这个文件夹中的 .dsh-study 目录已被使用。")
  for (const name of [...Object.keys(kitFiles), '.gitignore']) entry(root, [KIT, name])
  mkdirSync(join(root, KIT), { recursive: true })
  const completed = []
  try {
    for (const [name, source] of Object.entries(kitFiles)) {
      writeIfChanged(root, [KIT, name], readFileSync(new URL(source, import.meta.url), 'utf8'))
    }
    if (!entry(root, [KIT, '.gitignore'])) writeLocalFile(join(root, KIT, '.gitignore'), '*\n')
    for (const change of changes) {
      if (change.before === change.next) continue
      writeLocalFile(join(root, change.name), change.next)
      completed.push(change)
    }
    writeIfChanged(root, [KIT, 'workspace.json'], JSON.stringify(snapshot, null, 2) + '\n')
  } catch (error) {
    // Leave a new failed install retryable while retaining any existing rules.
    for (const change of completed.reverse()) {
      if (change.before === null) rmSync(join(root, change.name))
      else writeLocalFile(join(root, change.name), change.before)
    }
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

  const joinLinks = ' FROM external_study_workspaces AS w JOIN external_study_links AS l ON w.id=l.workspace_id'
  const getByPath = (path) => db.prepare('SELECT * FROM external_study_workspaces WHERE path_key=?').get(pathKey(path))
  const getWorkspace = (id) => db.prepare('SELECT * FROM external_study_workspaces WHERE id=?').get(id)
  const getLink = (id) => db.prepare('SELECT * FROM external_study_links WHERE workspace_id=?').get(id)
  const forTask = (id) => db.prepare('SELECT w.*' + joinLinks + ' WHERE l.task_id=? AND l.active=1').get(id)
  const active = () => db.prepare('SELECT w.*, l.task_id' + joinLinks + ' WHERE l.active=1 ORDER BY w.path').all()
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
    if (known && known.path_key !== pathKey(root) && (link?.active || !isMissing(known.path, known.id))) {
      throw new ExternalStudyInputError("移动目录后，请在原外部工作区点「重新定位」。")
    }
    let taskId = trimText(input.taskId, 160) || null
    if (link) {
      if (taskId && taskId !== link.task_id) throw new ExternalStudyInputError("请将此文件夹重新关联到原学习任务。")
      taskId = link.task_id
      if (link.active) return { root, registered: true, workspaceId: known.id, taskId }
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
    const instruction = readRules(root)
    return { root, taskId, taskTitle: task?.title, workspaceId: known?.id, transfer: Boolean(transfer), ...instruction }
  }

  function settings(workspace, task, at, enabled = true) {
    const day = deps.studyDay(at)
    const progress = deps.progress(task.id, day)
    const goal = deps.target(task, day)
    return {
      version: WORKSPACE_VERSION, id: workspace.id, active: enabled, cursor: workspace.cursor,
      title: task.title, template: task.template, grading: task.grading,
      runtime: { path: process.execPath, runAsNode: Boolean(process.versions.electron) || process.env.ELECTRON_RUN_AS_NODE === '1' },
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, day, progress, goal,
      defaults: { newTarget: task.daily_new, reviewTarget: task.daily_review },
      scheduled: Boolean(task.scheduled), scheduledAt: task.scheduled_at,
      history: deps.history(task.id),
      week: deps.week(),
      shelf: db.prepare('SELECT s.id,s.title,s.kind,s.path FROM study_task_materials m JOIN shelf_items s ON s.id=m.shelf_id WHERE m.task_id=? LIMIT 100').all(task.id),
    }
  }

  let attaching = false
  let attachingTask = null
  async function attach(input) {
    if (attaching) throw new ExternalStudyInputError("另一个工作区正在导入，请等它完成。")
    attaching = true
    let staging
    let installedLearning
    try {
      const plan = prepare(input)
      if (plan.registered) return { id: plan.workspaceId, taskId: plan.taskId }
      if (plan.revision !== input.revision || (plan.needsApproval && input.append !== true)) {
        throw new ExternalStudyInputError("请先检查并确认当前的 AGENTS 指令变更。")
      }
      const old = plan.taskId && deps.task(plan.taskId)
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
        db.prepare('INSERT INTO external_study_links (workspace_id,task_id,active) VALUES (?,?,1) ' +
          'ON CONFLICT(workspace_id) DO UPDATE SET active=1').run(id, task.id)
        db.prepare('UPDATE study_tasks SET workspace_path=?, updated_at=? WHERE id=?')
          .run(plan.root, new Date().toISOString(), task.id)
        const config = settings(getWorkspace(id), task, new Date())
        if (staging) {
          const destination = join(plan.root, 'learning')
          renameSync(staging, destination)
          installedLearning = destination
        }
        const disk = knowledgeFile(plan.root)
        if (disk) chmodSync(disk, 0o600)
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
    const root = validateRoot(input)
    if (readWorkspaceSettings(root)?.id !== id) throw new ExternalStudyInputError("请选择包含原有 .dsh-study 文件的已移动目录。")
    if (pathKey(root) !== folder.path_key && !isMissing(folder.path, id)) {
      throw new ExternalStudyInputError("原文件夹仍可访问。移动文件夹后再重新定位。")
    }
    const match = matchingTask(root)
    if (match && match.id !== link.task_id) throw new ExternalStudyInputError("另有学习任务正在使用此文件夹。")
    const task = deps.task(link.task_id)
    deps.write(() => {
      db.prepare('UPDATE external_study_workspaces SET path=?,path_key=?,error=? WHERE id=?')
        .run(root, pathKey(root), '', id)
      db.prepare('UPDATE study_tasks SET workspace_path=? WHERE id=?').run(root, link.task_id)
      writeIfChanged(root, [KIT, 'workspace.json'], JSON.stringify(settings(folder, task, new Date()), null, 2) + '\n')
    })
    return { id, path: root }
  }

  function detach(id) {
    const folder = getWorkspace(id)
    const link = getLink(id)
    if (!folder || !link?.active) return { id }
    // Import pending changes before disconnecting. Even when unavailable, the
    // original files and already imported progress are retained.
    if (!isMissing(folder.path, id)) {
      let synced
      for (let i = 0; i < 10; i++) {
        synced = syncOne({ ...getWorkspace(id), task_id: link.task_id }, new Date())
        if (synced.failed || !synced.more) break
      }
      if (synced.failed || synced.more) throw new ExternalStudyInputError("还有记录未同步，请在解除关联之前先同步。")
    }
    deps.write(() => {
      db.prepare('UPDATE external_study_links SET active=0 WHERE workspace_id=?').run(id)
      if (!isMissing(folder.path, id)) {
        const config = readWorkspaceSettings(folder.path)
        writeIfChanged(folder.path, [KIT, 'workspace.json'], JSON.stringify({ ...config, active: false }, null, 2) + '\n')
      }
    })
    return { id }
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

  function syncOne(folder, now) {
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
            deps.addWeek(payload.days)
            result.imported++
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
      const config = settings({ ...folder, cursor }, deps.task(task.id), now)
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
    for (const folder of active()) syncOne(folder, now)
  }

  function syncTask(id) {
    const folder = forTask(id)
    if (folder) syncOne({ ...folder, task_id: id }, new Date())
  }

  function list() {
    return active().map((folder) => {
      const { id, path, agent, last_sync: lastSync, task_id: taskId, error } = folder
      return { id, path, taskId, title: deps.task(taskId).title, agent, lastSync, error, missing: isMissing(path, id) }
    })
  }

  return { list, prepare, attach, relocate, detach, sync, syncTask, forTask, isManaged: (id) => attachingTask === id || Boolean(forTask(id)) }
}
