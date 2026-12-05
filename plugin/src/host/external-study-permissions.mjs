import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { clearStudyRequests, KIT, readGroupSettings, readWorkspaceSettings, writeLocalFile } from './study-workspace-protocol.mjs'
import { ExternalStudyInputError } from './external-study.mjs'

export function createExternalStudyPermissions(db, { write, summary, studyDay }) {
  db.exec('CREATE TABLE IF NOT EXISTS external_study_permissions (id TEXT PRIMARY KEY, path TEXT NOT NULL, habits INTEGER NOT NULL, tools TEXT, planning TEXT)')
  if (!db.prepare('PRAGMA table_info(external_study_permissions)').all().some((column) => column.name === 'planning')) {
    db.exec('ALTER TABLE external_study_permissions ADD COLUMN planning TEXT')
  }
  const get = db.prepare('SELECT habits,tools,planning FROM external_study_permissions WHERE id=? AND path=?')
  const save = db.prepare(`INSERT INTO external_study_permissions(id,path,habits,tools,planning) VALUES (?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET path=excluded.path,habits=excluded.habits,tools=excluded.tools,planning=excluded.planning`)
  const forget = db.prepare('DELETE FROM external_study_permissions WHERE id=?')
  const grants = db.prepare('SELECT 1 FROM external_study_permissions WHERE tools IS NOT NULL OR planning IS NOT NULL LIMIT 1')
  const enabled = (id, path) => Boolean(get.get(id, path)?.habits)
  const toolGrant = (id, path) => get.get(id, path)?.tools || undefined
  const planningGrant = (id, path) => get.get(id, path)?.planning || undefined

  function data(id, path, now) {
    if (!enabled(id, path)) return undefined
    const habits = summary(now)
    return {
      day: studyDay(now),
      windowDays: 14,
      timingSource: 'measured-foreground',
      days: habits.days.map(({ day, minutes }) => ({ day, minutes })),
      totalMinutes: habits.totalMinutes,
      externalMinutes: habits.externalMinutes,
      activeDays: habits.activeDays,
      averageMinutes: habits.averageMinutes,
      streak: habits.streak,
      studyGoalDays: habits.studyGoalDays,
      studyDoneDays: habits.studyDoneDays,
      completionRate: habits.completionRate,
    }
  }

  function set(folder, capability, share, now = new Date()) {
    if (!folder) throw new ExternalStudyInputError('未找到已登记的外部工作区。')
    if (!['habits', 'tools', 'planning'].includes(capability) || typeof share !== 'boolean') throw new ExternalStudyInputError('请选择有效的工作区权限。')
    const root = folder.path
    const old = get.get(folder.id, root)
    const habits = capability === 'habits' ? Number(share) : old?.habits || 0
    const tools = capability === 'tools' ? (share ? old?.tools || randomUUID() : null) : old?.tools ?? null
    const planning = capability === 'planning' ? (share ? old?.planning || randomUUID() : null) : old?.planning ?? null
    const savePermission = () => {
      if (habits || tools || planning) save.run(folder.id, root, habits, tools, planning)
      else forget.run(folder.id)
    }
    if (!share) {
      savePermission()
      if (!folder.missing) {
        cleanup(() => writeSnapshot())
        if (capability !== 'habits' && old?.[capability]) cleanup(() => clearStudyRequests(root, old[capability]))
      }
      return
    }
    if (folder.missing) throw new ExternalStudyInputError('请先恢复外部工作区目录。')
    write(() => {
      savePermission()
      writeSnapshot()
    })

    function writeSnapshot() {
      const config = folder.groupId ? readGroupSettings(root) : readWorkspaceSettings(root)
      if (config?.id !== folder.id || !config.active) throw new ExternalStudyInputError('工作区登记已变化，请重新打开外部工作区。')
      const name = folder.groupId ? 'group.json' : 'workspace.json'
      const next = { ...config, habits: data(folder.id, root, now), toolGrant: tools || undefined, planningGrant: planning || undefined }
      writeLocalFile(join(root, KIT, name), JSON.stringify(next, null, 2) + '\n')
    }
  }

  function cleanup(operation) {
    try { operation() }
    catch (error) {
      console.warn('[life-planner] external study authorization snapshot cleanup pending', error.code || error.name)
    }
  }

  return {
    enabled, toolGrant, planningGrant, data, set, hasToolGrants: () => Boolean(grants.get()),
    forget(id, root) {
      const clear = root && (toolGrant(id, root) || planningGrant(id, root))
      forget.run(id)
      if (clear) cleanup(() => clearStudyRequests(root))
    },
  }
}
