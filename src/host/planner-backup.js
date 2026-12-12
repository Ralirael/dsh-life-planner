import { createHash } from 'node:crypto'

export const BACKUP_REQUEST_LIMIT = 128 * 1024 * 1024
export const APPEARANCE_KEYS = ['appearance', 'skins', 'activeSkin', 'skinChoice', 'skinBackgrounds', 'skinProfiles']
export class PlannerBackupError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

// Dependency order matters for external-workspace foreign keys. Notification
// jobs, undo buffers, session permissions and generated advice are local state.
const TABLES = [
  'subjects', 'topics', 'shelf_items', 'study_tasks', 'study_plan', 'study_task_materials', 'study_materials',
  'study_day_progress', 'study_day_targets', 'study_time_targets', 'study_habits', 'study_activity', 'study_activity_overlap',
  'completion_events', 'mistakes', 'external_study_workspaces', 'external_study_links',
  'native_study_answer_receipts',
  'study_groups', 'study_group_tasks', 'study_group_days',
]
const MAP_KEYS = new Set(['skins', 'skinBackgrounds', 'skinProfiles'])
const ASSET_PREFIX = '/life-planner/api/background?asset='
const ASSET_NAME = /^[a-f0-9]{64}\.(png|jpg|jpeg|gif|webp)$/
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const hash = (buffer) => createHash('sha256').update(buffer).digest('hex')
const scalar = (value) => value === null || typeof value === 'string' || Number.isFinite(value)

export function validateImportedTaskGraph(items) {
  // A parent waits for its children, just as it waits for explicit prerequisites.
  // Two individually valid trees can still introduce a cycle when merged.
  const nodes = new Map(items.filter((item) => !item.deletedAt).map((item) => [item.id, { prerequisites: new Set(), dependents: [] }]))
  for (const item of items) {
    const node = nodes.get(item.id)
    if (!node) continue
    for (const id of item.dependsOn || []) if (nodes.has(id)) node.prerequisites.add(id)
    nodes.get(item.parentId)?.prerequisites.add(item.id)
  }
  const ready = []
  for (const [id, node] of nodes) {
    if (node.prerequisites.size === 0) ready.push(id)
    for (const dep of node.prerequisites) nodes.get(dep).dependents.push(id)
  }
  for (let index = 0; index < ready.length; index++) {
    const id = ready[index]
    for (const dependentId of nodes.get(id).dependents) {
      const dependent = nodes.get(dependentId)
      dependent.prerequisites.delete(id)
      if (dependent.prerequisites.size === 0) ready.push(dependentId)
    }
  }
  if (ready.length !== nodes.size) throw new PlannerBackupError('导入后的任务关系有循环，无法合并 / The merged task graph contains a cycle')
}

function visit(value, transform) {
  if (typeof value === 'string') return transform(value)
  if (Array.isArray(value)) return value.map((entry) => visit(entry, transform))
  if (isRecord(value)) return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, visit(entry, transform)]))
  return value
}

export function exportBackup(db, base, appearance, images) {
  const assets = Object.create(null)
  const legacyBackgrounds = {}
  for (const area of ['planning', 'study']) {
    const legacy = images.legacy(area)
    if (!legacy) continue
    const name = `${hash(legacy.buffer)}.${legacy.ext}`
    assets[name] = legacy.buffer.toString('base64')
    legacyBackgrounds[area] = name
  }
  const ui = visit(appearance, (value) => {
    const legacy = /^\/life-planner\/api\/background\?area=(planning|study)(?:&v=\d+)?$/.exec(value)
    if (legacy && legacyBackgrounds[legacy[1]]) return ASSET_PREFIX + legacyBackgrounds[legacy[1]]
    if (value.startsWith(ASSET_PREFIX)) {
      const name = value.slice(ASSET_PREFIX.length)
      if (ASSET_NAME.test(name) && !Object.hasOwn(assets, name)) {
        const bytes = images.asset(name)
        if (bytes) assets[name] = bytes.toString('base64')
      }
    }
    return value
  })
  const tables = Object.fromEntries(TABLES.map((name) => [name, db.prepare(`SELECT * FROM ${name}`).all()]))
  const payload = { ...base, version: 2, tables, ui, assets, legacyBackgrounds }
  if (Buffer.byteLength(JSON.stringify(payload)) + 1024 > BACKUP_REQUEST_LIMIT) {
    throw new PlannerBackupError('备份超过 128 MB，请改用文件夹备份 / Backup exceeds 128 MB; copy the data folder instead', 413)
  }
  return payload
}

export function prepareBackup(db, payload) {
  if (!isRecord(payload) || !isRecord(payload.tables) || !isRecord(payload.ui) || !isRecord(payload.assets) ||
      !isRecord(payload.legacyBackgrounds) || !Array.isArray(payload.items) || !isRecord(payload.plan) || !isRecord(payload.settings)) {
    throw new PlannerBackupError('无效的插件备份 / Invalid planner backup')
  }
  const tables = TABLES.map((name) => {
    const optional = name === 'native_study_answer_receipts' || name === 'study_activity_overlap'
    const rows = optional && !Object.hasOwn(payload.tables, name) ? [] : payload.tables[name]
    if (!Array.isArray(rows)) throw new PlannerBackupError(`无效的备份分区 / Invalid backup table: ${name}`)
    const columns = db.prepare(`PRAGMA table_info(${name})`).all()
    const names = columns.map((column) => column.name)
    const keyColumns = columns.filter((column) => column.pk > 0).map((column) => column.name)
    for (const row of rows) {
      if (!isRecord(row) || names.some((key) => Object.hasOwn(row, key) && !scalar(row[key])) ||
          keyColumns.some((key) => !Object.hasOwn(row, key) || row[key] === null || row[key] === '')) {
        throw new PlannerBackupError(`无效的备份记录 / Invalid backup record: ${name}`)
      }
    }
    return { name, rows, names }
  })
  const assets = new Map(Object.entries(payload.assets).map(([name, encoded]) => {
    const match = ASSET_NAME.exec(name)
    if (!match || typeof encoded !== 'string') throw new PlannerBackupError('无效的背景图 / Invalid backup image')
    const buffer = Buffer.from(encoded, 'base64')
    if (hash(buffer) !== name.slice(0, 64)) throw new PlannerBackupError('背景图校验失败 / Backup image checksum mismatch')
    return [name, { name, buffer, ext: match[1] }]
  }))
  const legacy = Object.entries(payload.legacyBackgrounds).map(([area, name]) => {
    if (!['planning', 'study'].includes(area) || !assets.has(name)) throw new PlannerBackupError('无效的旧背景图 / Invalid legacy backup image')
    return [area, assets.get(name)]
  })
  return {
    restoreRows() {
      let count = 0
      for (const { name, rows, names } of tables) {
        const statements = new Map()
        for (const row of rows) {
          const fields = names.filter((key) => Object.hasOwn(row, key))
          const key = fields.join(',')
          if (!statements.has(key)) {
            statements.set(key, db.prepare(`INSERT INTO ${name} (${key}) VALUES (${fields.map(() => '?').join(',')}) ON CONFLICT DO NOTHING`))
          }
          count += statements.get(key).run(...fields.map((field) => row[field])).changes
        }
      }
      return count
    },
    restoreAppearance(existing, hasLegacyBackgrounds) {
      const patch = {}
      const protectedChoices = new Set([
        ...Object.keys(existing.skinProfiles || {}),
        ...Object.keys(existing.skinBackgrounds || {}),
        ...Object.keys(existing.skins || {}).map((name) => 'user:' + name),
      ])
      if (hasLegacyBackgrounds) protectedChoices.add('builtin:default')
      if (existing.appearance) protectedChoices.add(existing.skinChoice || `builtin:${existing.activeSkin || 'default'}`)
      for (const key of APPEARANCE_KEYS) {
        const incoming = payload.ui[key]
        if (incoming == null) continue
        if ((key === 'skinChoice' || key === 'activeSkin') && (existing.skinChoice || existing.activeSkin)) continue
        if (MAP_KEYS.has(key) && isRecord(incoming)) {
          const added = Object.entries(incoming).filter(([name]) => !protectedChoices.has(key === 'skins' ? 'user:' + name : name))
          if (added.length) patch[key] = { ...Object.fromEntries(added), ...existing[key] }
        } else if (existing[key] == null && !MAP_KEYS.has(key)) patch[key] = incoming
      }
      return patch
    },
    assets: [...assets.values()],
    legacy,
  }
}
