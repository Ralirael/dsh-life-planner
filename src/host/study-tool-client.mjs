import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, statSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { entry, KIT, STUDY_TOOL_RESULT_AGE_MS, TOOL_REQUESTS, WORKSPACE_ID, writeLocalFile } from './study-workspace-protocol.mjs'
import { isPlanningTool } from './planning-tool-names.mjs'

export async function studyToolClient(root, settings, command, params) {
  const grants = [settings.toolGrant, settings.planningGrant, settings.profileGrant].filter(Boolean)
  if (!grants.length) throw new Error('Enable study, planning or profile access for this workspace in Life Planner first.')
  const names = [KIT, TOOL_REQUESTS]
  const queue = join(root, ...names)
  mkdirSync(queue, { recursive: true })
  entry(root, names, 'directory')
  if (command === 'result') {
    const [id] = params
    if (!WORKSPACE_ID.test(id || '')) throw new Error('Pass the request ID.')
    return result(id, true)
  }
  const name = command === 'tools' ? 'tools' : params[0]
  const planning = isPlanningTool(name)
  if (!name || (name !== 'tools' && !planning && !/^study_[a-z_]{1,52}$/.test(name))) throw new Error('Pass a study tool name or planning tool name from the tools list.')
  const profile = name === 'study_profile_read' || name === 'study_profile_update'
  const grant = name === 'tools' ? grants[0] : planning ? settings.planningGrant : profile ? settings.profileGrant : settings.toolGrant
  if (!grant) throw new Error(`Enable ${planning ? 'planning' : profile ? 'profile' : 'study'} access for this workspace in Life Planner first.`)
  const input = params[1]
  let args = {}
  if (input === '-') {
    const raw = readFileSync(0, 'utf8')
    if (Buffer.byteLength(raw) > 256 * 1024) throw new Error('Tool arguments are too large.')
    args = JSON.parse(raw)
  } else if (input) {
    const filename = relative(root, resolve(root, input))
    if (!filename || filename === '..' || filename.startsWith('..' + sep) || isAbsolute(filename)) throw new Error('Use a JSON file inside the workspace.')
    const file = entry(root, filename.split(sep), 'file', 256 * 1024)
    if (!file) throw new Error('Tool arguments file not found.')
    args = JSON.parse(readFileSync(file, 'utf8'))
  }
  if (!args || Array.isArray(args) || typeof args !== 'object') throw new Error('Tool arguments must be a JSON object.')
  const id = randomUUID()
  writeLocalFile(join(queue, id + '.request.json'), JSON.stringify({
    id, name, args, grant, createdAt: new Date().toISOString(),
  }))
  const end = Date.now() + 8000
  do {
    const next = result(id)
    if (!next.pending) return next
    await sleep(200)
  } while (Date.now() < end)
  return { id, pending: true, message: 'Open Life Planner to sync, then use result with this ID. Do not resubmit while pending.' }

  function result(id, checkPending = false) {
    const file = entry(root, [...names, id + '.response.json'], 'file', 2 * 1024 * 1024)
    if (file) {
      if (Date.now() - statSync(file).mtimeMs > STUDY_TOOL_RESULT_AGE_MS) {
        return { id, ok: false, error: 'This result has expired. Check the study data before retrying a write.' }
      }
      const next = JSON.parse(readFileSync(file, 'utf8'))
      if (!grants.includes(next.grant)) throw new Error('This result belongs to a previous authorization.')
      const { grant: savedGrant, ...response } = next
      return response
    }
    const processing = entry(root, [...names, id + '.processing.json'])
    if (processing && Date.now() - statSync(processing).mtimeMs > 180000) {
      return { id, ok: false, error: 'Life Planner was interrupted while processing. Check the study data before retrying.' }
    }
    if (!processing && entry(root, [...names, id + '.receipt.json'])) {
      return { id, ok: false, error: 'Life Planner processed this request, but its response is no longer available.' }
    }
    if (checkPending && !processing && !entry(root, [...names, id + '.request.json'])) {
      if (entry(root, [...names, id + '.response.json']) || entry(root, [...names, id + '.processing.json'])) return result(id)
      return { id, ok: false, error: 'This request is no longer available. Check the study data before retrying a write.' }
    }
    return { id, pending: true }
  }
}
