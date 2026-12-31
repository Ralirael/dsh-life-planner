import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, resolve, relative, sep } from 'node:path'
import { ExternalStudyInputError, externalPresetSamples, installGroupKit, readExternalRules } from './external-study.mjs'
import { KIT, WORKSPACE_ID, WORKSPACE_VERSION, entry, readGroupSettings, trimText, writeLocalFile } from './study-workspace-protocol.mjs'

const start = '<!-- BEGIN DSH STUDY GROUP -->'
const end = '<!-- END DSH STUDY GROUP -->'
const rules = start + '\n' + readFileSync(new URL('../../templates/study-group.md', import.meta.url), 'utf8').trim() + '\n' + end

function installRules(root) {
  const names = ['AGENTS.md']
  const file = entry(root, names, 'file', 1024 * 1024)
  if (!file) {
    writeFileSync(join(root, ...names), rules + '\n', { flag: 'wx' })
    return
  }
  const old = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(file))
  const offset = old.indexOf(start)
  const finish = old.indexOf(end)
  if (offset === -1 && finish === -1) writeLocalFile(file, old + '\n\n' + rules + '\n')
  else if (offset < 0 || finish < offset) throw new Error('父工作区的 AGENTS.md 分组标记不完整')
}

export function createStudyGroups(db, { write, dataDir, studyDay, tasks, external, permissions }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS study_groups (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, root TEXT NOT NULL UNIQUE, session_id TEXT UNIQUE
    );
    CREATE TABLE IF NOT EXISTS study_group_tasks (
      task_id TEXT PRIMARY KEY REFERENCES study_tasks(id) ON DELETE CASCADE,
      group_id TEXT NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      dsh_only INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS study_group_days (
      group_id TEXT NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
      day TEXT NOT NULL, task_id TEXT NOT NULL REFERENCES study_tasks(id) ON DELETE CASCADE,
      PRIMARY KEY(group_id, day, task_id)
    );
  `)
  if (!db.prepare('PRAGMA table_info(study_group_tasks)').all().some((row) => row.name === 'dsh_only')) {
    db.exec('ALTER TABLE study_group_tasks ADD COLUMN dsh_only INTEGER NOT NULL DEFAULT 0')
  }
  const groupColumns = db.prepare('PRAGMA table_info(study_groups)').all().map((row) => row.name)
  if (!groupColumns.includes('external_share')) db.exec('ALTER TABLE study_groups ADD COLUMN external_share TEXT')
  if (!groupColumns.includes('selection_revision')) db.exec('ALTER TABLE study_groups ADD COLUMN selection_revision INTEGER NOT NULL DEFAULT 0')
  if (!groupColumns.includes('share_receipts')) db.exec("ALTER TABLE study_groups ADD COLUMN share_receipts TEXT NOT NULL DEFAULT '[]'")
  const read = db.prepare('SELECT * FROM study_groups WHERE id=?')
  const bySession = db.prepare('SELECT * FROM study_groups WHERE session_id=?')
  const byRoot = db.prepare('SELECT * FROM study_groups WHERE root=?')
  const members = db.prepare('SELECT task_id,dsh_only FROM study_group_tasks WHERE group_id=? ORDER BY position,task_id')
  const selected = db.prepare('SELECT task_id FROM study_group_days WHERE group_id=? AND day=?')
  const member = db.prepare('SELECT group_id,dsh_only FROM study_group_tasks WHERE task_id=?')
  const requireGroup = (id) => {
    const group = read.get(id)
    if (!group) throw new Error('学习分组不存在')
    return group
  }

  function contained(root, path) {
    const rel = relative(root, path)
    return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep))
  }

  function view(group, all, now) {
    const day = studyDay(now)
    const children = members.all(group.id).filter(({ task_id }) => all.has(task_id))
      .map(({ task_id, dsh_only }) => ({ ...all.get(task_id), dshOnly: Boolean(dsh_only) }))
    const active = new Set(selected.all(group.id, day).map((row) => row.task_id))
    const today = children.filter((task) => active.has(task.id))
    const completed = today.filter((task) => task.doneToday).length
    return {
      id: group.id, title: group.title, root: group.root, sessionId: group.session_id, shared: Boolean(group.external_share),
      day, tasks: children, selectedTaskIds: today.map((row) => row.id),
      completed, doneToday: today.length > 0 && completed === today.length,
    }
  }

  function status(id, now = new Date()) {
    return view(requireGroup(id), new Map(tasks(now).map((task) => [task.id, task])), now)
  }

  function list(now = new Date()) {
    const all = new Map(tasks(now).map((task) => [task.id, task]))
    return db.prepare('SELECT * FROM study_groups ORDER BY title,id').all().map((group) => view(group, all, now))
  }

  function create(input) {
    const title = trimText(input.title, 160)
    const path = trimText(input.root, 8192)
    if (!title || !isAbsolute(path)) throw new Error('请填写分组名称和父工作区完整路径')
    const intended = resolve(path)
    const parent = realpathSync(dirname(intended))
    const root = existsSync(intended) ? realpathSync(intended) : join(parent, relative(dirname(intended), intended))
    if (root === dirname(root) || contained(root, dataDir) || contained(dataDir, root)) throw new Error('请选择独立的父工作区目录')
    const previous = db.prepare('SELECT id FROM study_groups WHERE root=?').get(root)
    if (previous) return status(previous.id)
    if (tasks(new Date()).some((task) => existsSync(task.workspacePath) && realpathSync(task.workspacePath) === root)) {
      throw new Error('这个目录已用于独立学习任务，请选择父目录')
    }
    if (!existsSync(root)) mkdirSync(root)
    if (!statSync(root).isDirectory()) throw new Error('父工作区不可用')
    installRules(root)
    const id = randomUUID()
    write(() => db.prepare('INSERT INTO study_groups(id,title,root) VALUES (?,?,?)').run(id, title, root))
    return status(id)
  }

  function addMember(id, taskId, externalManagement) {
    const { position } = db.prepare('SELECT COALESCE(MAX(position) + 1, 0) AS position FROM study_group_tasks WHERE group_id=?').get(id)
    db.prepare('INSERT INTO study_group_tasks(task_id,group_id,position,dsh_only) VALUES (?,?,?,?)')
      .run(taskId, id, position, Number(!externalManagement))
  }

  function courseRoot(id) {
    const group = requireGroup(id)
    const root = realpathSync(group.root)
    if (relative(root, group.root)) throw new ExternalStudyInputError('请恢复任务分组的原工作区。')
    return root
  }

  function enrollNewCourse(id, taskId) {
    external.enrollNewCourse(taskId, courseRoot(id), () => addMember(id, taskId, false))
  }

  async function attach(id, taskId, { externalManagement = false } = {}) {
    const group = requireGroup(id)
    const other = member.get(taskId)
    if (other?.group_id === id) return status(id)
    if (other) throw new Error('课程已属于另一个学习分组')
    await external.migrateIntoGroup(taskId, group, externalManagement, () => addMember(id, taskId, externalManagement))
    if (group.external_share) sync()
    return status(id)
  }

  // Removing membership preserves the original course ID, files, progress and
  // historical selections. Only a separate, explicit delete removes the task.
  function removeCourse(id, taskId, now = new Date()) {
    const membership = member.get(taskId)
    if (membership?.group_id !== id) throw new ExternalStudyInputError('这门课程不属于当前任务分组。')
    const workspace = external.forTask(taskId)
    if (!workspace) throw new ExternalStudyInputError('找不到课程的学习工作区。')
    external.assertCourseIdle(taskId, Boolean(membership.dsh_only))
    const unlink = () => {
      const removed = db.prepare('DELETE FROM study_group_tasks WHERE group_id=? AND task_id=?').run(id, taskId)
      if (!removed.changes) throw new ExternalStudyInputError('课程归属已变化，请刷新后再试。')
      db.prepare('DELETE FROM study_group_days WHERE group_id=? AND task_id=? AND day>=?').run(id, taskId, studyDay(now))
      db.prepare('DELETE FROM study_course_host_access WHERE task_id=?').run(taskId)
      db.prepare('UPDATE study_groups SET selection_revision=selection_revision+1 WHERE id=?').run(id)
    }
    if (membership.dsh_only) external.detach(workspace.id, unlink, { requireIdle: true })
    else {
      write(unlink)
      external.syncTask(taskId)
    }
    sync(now)
    return { id: taskId, groupId: id, removed: true, deleted: false, independentExternal: !membership.dsh_only }
  }

  function select(id, ids, now = new Date()) {
    requireGroup(id)
    const day = studyDay(now)
    const viewNow = status(id, now)
    const alreadySelected = new Set(viewNow.selectedTaskIds)
    const available = new Set(viewNow.tasks.filter((task) =>
      (!task.scheduled && !task.missing) || alreadySelected.has(task.id)).map((task) => task.id))
    if (!Array.isArray(ids) || ids.some((taskId) => !available.has(taskId))) {
      throw new ExternalStudyInputError('请选择分组内已开始且目录可用的课程')
    }
    const next = new Set(ids)
    if (next.size === alreadySelected.size && [...next].every((taskId) => alreadySelected.has(taskId))) return viewNow
    write(() => {
      db.prepare('DELETE FROM study_group_days WHERE group_id=? AND day=?').run(id, day)
      const insert = db.prepare('INSERT INTO study_group_days VALUES (?,?,?)')
      for (const taskId of next) insert.run(id, day, taskId)
      db.prepare('UPDATE study_groups SET selection_revision=selection_revision+1 WHERE id=?').run(id)
    })
    return status(id, now)
  }

  function deferCourse(taskId, now) {
    const groupId = member.get(taskId)?.group_id
    if (!groupId) return
    const removed = db.prepare('DELETE FROM study_group_days WHERE group_id=? AND day=? AND task_id=?')
      .run(groupId, studyDay(now), taskId)
    if (removed.changes) db.prepare('UPDATE study_groups SET selection_revision=selection_revision+1 WHERE id=?').run(groupId)
  }

  function plannedCourses(first, last = first) {
    return db.prepare('SELECT task_id,day FROM study_group_days WHERE day BETWEEN ? AND ?').all(first, last)
  }

  function sessionGroup(sessionId, workspacePath) {
    if (!sessionId) return null
    const existing = bySession.get(sessionId)
    if (existing) {
      if (workspacePath && (!isAbsolute(workspacePath) || !existsSync(workspacePath) ||
          relative(existing.root, realpathSync(workspacePath)))) throw new Error('请从本对话绑定的任务分组目录操作。')
      return status(existing.id)
    }
    if (!isAbsolute(workspacePath || '') || !existsSync(workspacePath)) return null
    const root = realpathSync(workspacePath)
    const group = db.prepare('SELECT * FROM study_groups WHERE root=?').get(root)
    if (!group) return null
    if (group.session_id) throw new Error('该父工作区已绑定另一条学习对话，请从原对话继续')
    if (db.prepare('SELECT 1 FROM study_tasks WHERE session_id=?').get(sessionId)) {
      throw new Error('请用父工作区打开新的学习模式对话')
    }
    write(() => db.prepare('UPDATE study_groups SET session_id=? WHERE id=?').run(sessionId, group.id))
    return status(group.id)
  }

  function setManagement(id, taskId, externalManagement) {
    if (member.get(taskId)?.group_id !== id) throw new Error('该课程不属于此任务分组')
    if (typeof externalManagement !== 'boolean') throw new Error('请选择有效的课程管理方式')
    external.setCourseManagement(taskId, externalManagement, () =>
      db.prepare('UPDATE study_group_tasks SET dsh_only=? WHERE task_id=?').run(Number(!externalManagement), taskId))
    return status(id)
  }

  const sharedGroups = () => db.prepare('SELECT * FROM study_groups WHERE external_share IS NOT NULL').all()
  const shareErrors = new Map()
  const groupFile = [KIT, 'group.json']
  function sharePlan(input) {
    const group = requireGroup(input.groupId)
    const refreshing = input.refreshId !== undefined
    if (refreshing && (input.refreshId !== group.id || !group.external_share)) {
      throw new ExternalStudyInputError('任务分组共享已变化，请从列表重新选择。')
    }
    const root = realpathSync(group.root)
    if (relative(root, group.root) || (input.path && relative(root, realpathSync(input.path)))) {
      throw new ExternalStudyInputError('请使用任务分组的原工作区。')
    }
    const configured = readGroupSettings(root)
    if (configured && configured.id !== group.id && (configured.active !== false || read.get(configured.id) ||
        typeof configured.root !== 'string' || relative(root, configured.root))) {
      throw new ExternalStudyInputError('父目录已用于另一个学习分组。')
    }
    if (!configured && entry(root, [KIT], 'directory')) throw new ExternalStudyInputError('父目录中的 .dsh-study 已被其他用途占用。')
    const instructions = readExternalRules(root, externalPresetSamples.group)
    return { root, groupId: group.id, taskTitle: group.title, shared: Boolean(group.external_share),
      ...instructions, needsApproval: refreshing || instructions.needsApproval }
  }

  function snapshot(group, all, now) {
    const state = view(group, all, now)
    const runtime = { path: process.execPath, runAsNode: Boolean(process.versions.electron) || process.env.ELECTRON_RUN_AS_NODE === '1' }
    return {
      version: WORKSPACE_VERSION, id: group.id, title: group.title, root: group.root, active: Boolean(group.external_share),
      share: group.external_share, revision: group.selection_revision, day: state.day, runtime,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, selectedTaskIds: state.selectedTaskIds,
      completed: state.completed, doneToday: state.doneToday, receipts: JSON.parse(group.share_receipts),
      habits: group.external_share ? permissions.data(group.id, group.root, now) : undefined,
      toolGrant: group.external_share ? permissions.toolGrant(group.id, group.root) : undefined,
      planningGrant: group.external_share ? permissions.planningGrant(group.id, group.root) : undefined,
      profileGrant: group.external_share ? permissions.profileGrant(group.id, group.root) : undefined,
      tasks: state.tasks.map((task) => ({
        id: task.id, workspaceId: task.externalWorkspaceId, title: task.title, folder: basename(task.workspacePath),
        missing: task.missing || !task.externalWorkspaceId || Boolean(relative(group.root, dirname(task.workspacePath))), scheduled: task.scheduled,
        doneToday: task.doneToday, answeredNew: task.answeredNew, answeredReview: task.answeredReview,
        targetNew: task.targetNew, targetReview: task.targetReview,
      })),
    }
  }

  function share(input) {
    const plan = sharePlan(input)
    if (plan.revision !== input.revision || (plan.needsApproval && input.append !== true)) {
      throw new ExternalStudyInputError('请先检查并确认当前的 AGENTS 指令变更。')
    }
    write(() => {
      db.prepare('UPDATE study_groups SET external_share=COALESCE(external_share, ?) WHERE id=?').run(randomUUID(), plan.groupId)
      for (const { task_id } of members.all(plan.groupId)) external.refreshTaskKit(task_id)
      const now = new Date()
      const group = read.get(plan.groupId)
      const data = snapshot(group, new Map(tasks(now).map((task) => [task.id, task])), now)
      installGroupKit(plan.root, plan.changes, JSON.stringify(data, null, 2) + '\n')
    })
    return { id: plan.groupId, groupId: plan.groupId }
  }

  function unshare(id) {
    const group = requireGroup(id)
    if (!group.external_share) return { id }
    syncGroup(group, new Date())
    write(() => {
      db.prepare("UPDATE study_groups SET external_share=NULL, share_receipts='[]' WHERE id=?").run(id)
      const old = activeConfig(group)
      permissions.forget(id, old ? group.root : undefined)
      if (old) writeLocalFile(join(group.root, ...groupFile),
        JSON.stringify({ ...old, active: false, share: null, habits: undefined, toolGrant: undefined, planningGrant: undefined, profileGrant: undefined }, null, 2) + '\n')
    })
    shareErrors.delete(id)
    return { id }
  }

  function applyRequests(group, now) {
    const name = 'group-requests.db'
    for (const suffix of ['-journal', '-wal', '-shm']) entry(group.root, [KIT, name + suffix])
    const file = entry(group.root, [KIT, name])
    if (!file) return
    const inbox = new DatabaseSync(file)
    try {
      inbox.exec('PRAGMA busy_timeout=200; PRAGMA trusted_schema=OFF')
      if (!inbox.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='requests'").get()) return
      const rows = inbox.prepare('SELECT id,share,day,revision,CASE WHEN length(tasks)<=65536 THEN tasks END AS tasks FROM requests ORDER BY rowid LIMIT 25').all()
      for (const request of rows) {
        if (WORKSPACE_ID.test(request.id) && request.share === group.external_share) {
          write(() => {
            const latest = read.get(group.id)
            const receipts = JSON.parse(latest.share_receipts)
            if (receipts.some((receipt) => receipt.id === request.id)) return
            let accepted = false
            if (request.day === studyDay(now) && request.revision === latest.selection_revision && request.tasks) {
              try {
                select(group.id, JSON.parse(request.tasks), now)
                accepted = true
              } catch (error) {
                if (!(error instanceof SyntaxError) && !(error instanceof ExternalStudyInputError)) throw error
              }
            }
            receipts.push({ id: request.id, accepted })
            db.prepare('UPDATE study_groups SET share_receipts=? WHERE id=?').run(JSON.stringify(receipts.slice(-25)), group.id)
          })
        }
        inbox.prepare('DELETE FROM requests WHERE id=?').run(request.id)
      }
    } finally { inbox.close() }
  }

  function activeConfig(group) {
    if (!existsSync(group.root) || relative(realpathSync(group.root), group.root)) return null
    const current = readGroupSettings(group.root)
    return current?.active && current.id === group.id && current.share === group.external_share ? current : null
  }

  function syncGroup(group, now, all = new Map(tasks(now).map((task) => [task.id, task]))) {
    const current = activeConfig(group)
    if (!current) return
    applyRequests(group, now)
    const next = snapshot(read.get(group.id), all, now)
    if (JSON.stringify(current) !== JSON.stringify(next)) writeLocalFile(join(group.root, ...groupFile), JSON.stringify(next, null, 2) + '\n')
  }

  function sync(now = new Date()) {
    const shared = sharedGroups()
    if (!shared.length) return
    const all = new Map(tasks(now).map((task) => [task.id, task]))
    for (const group of shared) {
      try { syncGroup(group, now, all); shareErrors.delete(group.id) }
      catch (error) { shareErrors.set(group.id, trimText(error.message, 240)) }
    }
  }

  function externalList() {
    return sharedGroups().map((group) => {
      let missing = true
      try { missing = !activeConfig(group) }
      catch { /* Moved or unreadable. */ }
      return { id: group.id, groupId: group.id, path: group.root, title: group.title, shared: true, missing, error: shareErrors.get(group.id) }
    })
  }

  function refreshSharedKit(id) {
    const group = requireGroup(id)
    const old = activeConfig(group)
    if (!old) throw new ExternalStudyInputError('找不到已共享的父学习工作区。')
    for (const { task_id } of members.all(id)) external.refreshTaskKit(task_id)
    installGroupKit(group.root, [], JSON.stringify(old, null, 2) + '\n')
  }

  return { list, status, create, attach, removeCourse, courseRoot, enrollNewCourse, select, deferCourse, plannedCourses,
    boundGroup: (id) => bySession.get(id)?.id,
    sessionGroup, member, setManagement, sharePlan, share, unshare, sync, externalList, refreshSharedKit,
    ownsRoot: (root) => Boolean(byRoot.get(root)), allowIndependentCourse: (id) =>
      db.prepare('UPDATE study_group_tasks SET dsh_only=0 WHERE task_id=?').run(id) }
}
