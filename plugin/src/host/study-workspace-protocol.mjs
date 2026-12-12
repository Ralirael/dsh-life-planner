import { lstatSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

export const WORKSPACE_VERSION = 1
export const KIT = '.dsh-study'
export const WORKSPACE_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/
export const TOOL_REQUESTS = 'tool-requests'
export const TOOL_FILE = /^([a-f0-9-]{36})\.(request|processing|response|receipt)\.json$/
export const STUDY_TOOL_RESULT_AGE_MS = 5 * 60_000

export function clearStudyRequests(root, grant) {
  const queue = entry(root, [KIT, TOOL_REQUESTS], 'directory')
  if (!queue) return
  for (const item of readdirSync(queue, { withFileTypes: true })) {
    if (!item.isFile() || !TOOL_FILE.test(item.name)) continue
    const file = join(queue, item.name)
    try {
      if (grant) {
        const stat = lstatSync(file)
        if (!stat.isFile() || stat.size > 2 * 1024 * 1024 || JSON.parse(readFileSync(file, 'utf8'))?.grant !== grant) continue
      }
      unlinkSync(file)
    }
    catch (error) { if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error }
  }
}

// The selected folder is the boundary. Managed filenames cannot redirect
// plugin or agent reads/writes through symlinks or junctions.
export function entry(root, names, kind = 'file', maxBytes = Infinity) {
  let target = root
  for (const [index, name] of names.entries()) {
    target = join(target, name)
    let stat
    try { stat = lstatSync(target) } catch (error) {
      if (error.code === 'ENOENT') return null
      throw error
    }
    const directory = index < names.length - 1 || kind === 'directory'
    if (stat.isSymbolicLink() || (directory ? !stat.isDirectory() : !stat.isFile()) ||
        (!directory && stat.size > maxBytes)) throw new Error('Unexpected workspace entry: ' + names.join('/'))
  }
  return target
}

export function writeLocalFile(path, content) {
  const temp = path + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(temp, content, { flag: 'wx' })
    renameSync(temp, path)
  } finally {
    try { unlinkSync(temp) } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
}

export function readWorkspaceSettings(root) {
  const file = entry(root, [KIT, 'workspace.json'], 'file', 512 * 1024)
  if (!file) return null
  const value = JSON.parse(readFileSync(file, 'utf8'))
  if (value?.version !== WORKSPACE_VERSION || !WORKSPACE_ID.test(value.id)) {
    throw new Error('Unsupported external study workspace version')
  }
  return value
}

export function readGroupSettings(root) {
  const file = entry(root, [KIT, 'group.json'], 'file', 512 * 1024)
  if (!file) return null
  const value = JSON.parse(readFileSync(file, 'utf8'))
  if (value?.version !== WORKSPACE_VERSION || !WORKSPACE_ID.test(value.id) || !Array.isArray(value.tasks)) {
    throw new Error('Unsupported external study group version')
  }
  return value
}

export function trimText(value, limit) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : ''
}

export function validStudyDate(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const at = new Date(day + 'T00:00:00Z')
  return Number.isFinite(at.getTime()) && at.toISOString().slice(0, 10) === day
}

export function validWeekEntry(row) {
  return validStudyDate(row?.day) && Number.isInteger(row.minutes) && row.minutes >= 0 && row.minutes <= 720
}

export function studyDayInZone(date, zone) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(date)
  const value = Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]))
  return new Date(Date.UTC(value.year, value.month - 1, value.day - Number(value.hour < 4))).toISOString().slice(0, 10)
}

export function requireHabitSummary(settings, today) {
  if (!settings.habits) throw new Error('Habit summary is not shared with this workspace. Enable it for this workspace in Life Planner.')
  if (settings.habits.day !== today) throw new Error('Open Life Planner and sync this workspace to refresh the habit summary.')
  return settings.habits
}

export function sourceDetails(entries) {
  if (!Array.isArray(entries)) return []
  return entries.slice(0, 12).filter((value) => value && typeof value === 'object').map((value) => {
    const url = trimText(value.url, 1600)
    const pdfPage = Number(value.pdfPage)
    return {
      shelfId: trimText(value.shelfId, 160),
      title: trimText(value.title, 240),
      path: trimText(value.path, 1000),
      url: /^https?:\/\//i.test(url) ? url : '',
      file: trimText(value.file, 1000),
      pdfPage: Number.isSafeInteger(pdfPage) && pdfPage > 0 ? pdfPage : null,
      bookPage: Number.isSafeInteger(value.bookPage) && value.bookPage > 0 ? String(value.bookPage) : trimText(value.bookPage, 48),
      section: trimText(value.section, 240),
    }
  }).filter((value) => value.shelfId || value.title || value.path || value.url || value.file || value.pdfPage || value.bookPage || value.section)
}

export function knowledgeFile(root) {
  for (const suffix of ['-journal', '-wal', '-shm']) entry(root, ['learning', 'knowledge.db' + suffix])
  return entry(root, ['learning', 'knowledge.db'])
}
