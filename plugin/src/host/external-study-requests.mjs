import { readFileSync, readdirSync, renameSync, statSync, unlinkSync } from 'node:fs'
import { join, relative } from 'node:path'
import { KIT, STUDY_TOOL_RESULT_AGE_MS, TOOL_FILE, TOOL_REQUESTS, WORKSPACE_ID, entry,
  readGroupSettings, readWorkspaceSettings, trimText, writeLocalFile } from './study-workspace-protocol.mjs'

const maxInput = 256 * 1024 + 2048
const maxOutput = 2 * 1024 * 1024
const maxAge = STUDY_TOOL_RESULT_AGE_MS

export function createExternalStudyRequests({ folders, grantFor, hasGrants, execute }) {
  let running
  function sync() {
    if (running) return running
    if (!hasGrants()) return Promise.resolve()
    running = processRequests().finally(() => { running = undefined })
    return running
  }

  async function processRequests() {
    for (const folder of folders()) {
      if (folder.missing) continue
      try {
        if (!scopesFor(folder).size) continue
        const queue = entry(folder.path, [KIT, TOOL_REQUESTS], 'directory')
        if (!queue) continue
        const pending = []
        for (const item of readdirSync(queue, { withFileTypes: true })) {
          const match = TOOL_FILE.exec(item.name)
          if (!item.isFile() || !match) continue
          const [, id, kind] = match
          if (!WORKSPACE_ID.test(id)) continue
          const file = entry(folder.path, [KIT, TOOL_REQUESTS, item.name])
          if (!file) continue
          const writtenAt = statSync(file).mtimeMs
          if (kind === 'request') pending.push({ id, file, writtenAt })
          if (['response', 'receipt'].includes(kind) && Date.now() - writtenAt > maxAge) unlinkSync(file)
        }
        pending.sort((a, b) => a.writtenAt - b.writtenAt || a.id.localeCompare(b.id))
        for (const { file, id } of pending.slice(0, 12)) {
          await processOne(folder, queue, file, id)
        }
      } catch (error) {
        console.warn('[life-planner] external study requests unavailable', error.code || error.name)
      }
    }
  }

  function scopesFor(folder) {
    const config = folder.groupId ? readGroupSettings(folder.path) : readWorkspaceSettings(folder.path)
    const root = folder.groupId ? config?.root : config?.activeRoot
    const scopes = new Map()
    if (!config?.active || config.id !== folder.id || typeof root !== 'string' || relative(folder.path, root)) return scopes
    for (const [scope, key] of [['tools', 'toolGrant'], ['planning', 'planningGrant'], ['profile', 'profileGrant']]) {
      const grant = grantFor(folder.id, folder.path, scope)
      if (grant && grant === config[key]) scopes.set(scope, grant)
    }
    return scopes
  }

  async function processOne(folder, queue, file, id) {
    const working = join(queue, id + '.processing.json')
    const finished = join(queue, id + '.response.json')
    const key = [KIT, TOOL_REQUESTS]
    if (['processing', 'response', 'receipt'].some((kind) => entry(folder.path, [...key, id + '.' + kind + '.json']))) {
      unlinkSync(file)
      return
    }
    renameSync(file, working)
    let finalized = false
    let scope, grant
    try {
      if (statSync(working).size > maxInput) throw new Error('The study request is too large.')
      const request = JSON.parse(readFileSync(working, 'utf8'))
      const scopes = scopesFor(folder)
      for (const [kind, key] of scopes) if (request.grant === key) { scope = kind; grant = key; break }
      if (!scope || request.id !== id) {
        finalized = true
        return
      }
      const at = Date.parse(request.createdAt)
      if (!Number.isFinite(at) || at > Date.now() + 30000 || Date.now() - at > maxAge) throw new Error('This request has expired.')
      const data = await execute(folder, request.name, request.args, scope, scopes, id)
      publish({ data, ok: true })
      finalized = true
    } catch (error) {
      publish({ ok: false, error: trimText(error.message, 500) || 'Tool failed.' })
      finalized = true
    } finally {
      if (finalized && entry(folder.path, [...key, id + '.processing.json'])) unlinkSync(working)
    }
    function publish(body) {
      if (!scope || scopesFor(folder).get(scope) !== grant) return
      const result = JSON.stringify({ id, grant, ...body })
      if (Buffer.byteLength(result) > maxOutput) throw new Error('The result is too large. Request less data or use a destination file when available.')
      writeLocalFile(join(queue, id + '.receipt.json'), JSON.stringify({ grant }) + '\n')
      writeLocalFile(finished, result)
    }
  }

  return { sync }
}
