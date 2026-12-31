import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { clearStudyRequests, KIT, readGroupSettings, readWorkspaceSettings, writeLocalFile } from './study-workspace-protocol.mjs'
import { ExternalStudyInputError } from './external-study.mjs'

export function createExternalStudyPermissions(db, { write, summary, studyDay, discardProfile }) {
  db.exec('CREATE TABLE IF NOT EXISTS external_study_permissions (id TEXT PRIMARY KEY, path TEXT NOT NULL, habits INTEGER NOT NULL, tools TEXT, planning TEXT)')
  if (!db.prepare('PRAGMA table_info(external_study_permissions)').all().some((column) => column.name === 'planning')) {
    db.exec('ALTER TABLE external_study_permissions ADD COLUMN planning TEXT')
  }
  if (!db.prepare('PRAGMA table_info(external_study_permissions)').all().some((column) => column.name === 'profile')) {
    db.exec('ALTER TABLE external_study_permissions ADD COLUMN profile TEXT')
  }
  const get = db.prepare('SELECT habits,tools,planning,profile FROM external_study_permissions WHERE id=? AND path=?')
  const save = db.prepare(`INSERT INTO external_study_permissions(id,path,habits,tools,planning,profile) VALUES (?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET path=excluded.path,habits=excluded.habits,tools=excluded.tools,planning=excluded.planning,profile=excluded.profile`)
  const forget = db.prepare('DELETE FROM external_study_permissions WHERE id=?')
  const grants = db.prepare('SELECT 1 FROM external_study_permissions WHERE tools IS NOT NULL OR planning IS NOT NULL OR profile IS NOT NULL LIMIT 1')
  const enabled = (id, path) => Boolean(get.get(id, path)?.habits)
  const toolGrant = (id, path) => get.get(id, path)?.tools || undefined
  const planningGrant = (id, path) => get.get(id, path)?.planning || undefined
  const profileAccess = (id, path) => JSON.parse(get.get(id, path)?.profile || 'null')
  const profileGrant = (id, path) => profileAccess(id, path)?.grant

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
      practice: habits.practice,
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
      if (habits || tools || planning || old?.profile) save.run(folder.id, root, habits, tools, planning, old?.profile ?? null)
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
      snapshot(folder, { habits: data(folder.id, root, now), toolGrant: tools || undefined, planningGrant: planning || undefined })
    }
  }

  function snapshot(folder, patch) {
    const root = folder.path
    const config = folder.groupId ? readGroupSettings(root) : readWorkspaceSettings(root)
    if (config?.id !== folder.id || !config.active) throw new ExternalStudyInputError('工作区登记已变化，请重新打开外部工作区。')
    const name = folder.groupId ? 'group.json' : 'workspace.json'
    writeLocalFile(join(root, KIT, name), JSON.stringify({ ...config, ...patch }, null, 2) + '\n')
  }

  function setProfile(folder, { kind, access, enabled: on }) {
    if (!folder || !['longTerm', 'recent'].includes(kind) || !['read', 'submit'].includes(access) || typeof on !== 'boolean') {
      throw new ExternalStudyInputError('画像授权无效。')
    }
    const { id, path } = folder
    const old = get.get(id, path)
    const current = profileAccess(id, path)
    const next = { read: current?.read || [], submit: current?.submit || [], grant: randomUUID() }
    if (next[access].includes(kind) === on) return
    next[access] = on ? [...next[access], kind] : next[access].filter((value) => value !== kind)
    const grant = next.read.length || next.submit.length ? next.grant : undefined
    const profile = grant ? JSON.stringify(next) : null
    const persist = () => {
      if (old?.habits || old?.tools || old?.planning || profile) save.run(id, path, old?.habits || 0, old?.tools ?? null, old?.planning ?? null, profile)
      else forget.run(id)
      if (!on && access === 'submit') discardProfile(id, kind)
    }
    if (on) {
      if (folder.missing) throw new ExternalStudyInputError('请先恢复外部工作区目录。')
      write(() => { persist(); snapshot(folder, { profileGrant: grant }) })
    } else {
      write(persist)
      if (!folder.missing) cleanup(() => snapshot(folder, { profileGrant: grant }))
    }
    if (current?.grant && !folder.missing) cleanup(() => clearStudyRequests(path, current.grant))
  }

  function cleanup(operation) {
    try { operation() }
    catch (error) {
      console.warn('[life-planner] external study authorization snapshot cleanup pending', error.code || error.name)
    }
  }

  return {
    enabled, toolGrant, planningGrant, profileAccess, profileGrant, setProfile, data, set, hasToolGrants: () => Boolean(grants.get()),
    forget(id, root) {
      const clear = root && (toolGrant(id, root) || planningGrant(id, root) || profileGrant(id, root))
      forget.run(id)
      discardProfile(id)
      if (clear) cleanup(() => clearStudyRequests(root))
    },
  }
}
