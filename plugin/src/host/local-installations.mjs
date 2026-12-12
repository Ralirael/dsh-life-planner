import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const INSTALLATION_SCHEMA = `
  CREATE TABLE IF NOT EXISTS shared_storage (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    data_dir TEXT NOT NULL,
    workspaces_dir TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS local_installations (
    host TEXT NOT NULL,
    profile TEXT NOT NULL,
    data_dir TEXT NOT NULL,
    first_seen INTEGER NOT NULL,
    last_seen INTEGER NOT NULL,
    PRIMARY KEY(host, profile)
  );
  CREATE TABLE IF NOT EXISTS background_owners (
    data_dir TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    until_ms INTEGER NOT NULL
  );
`

const usablePaths = (path) => {
  try { return realpathSync(path) } catch (error) {
    if (error?.code !== 'ENOENT' && error?.code !== 'ENOTDIR') throw error
    return resolve(path)
  }
}
const containsOldData = (dir) => ['data.db', 'data.json', 'plan.md'].some((file) => existsSync(join(dir, file)))
const forDsh = (home) => ({
  dataDir: usablePaths(join(home, 'life-planner')),
  workspacesDir: usablePaths(join(home, 'life-planner-workspaces')),
})

const wait = (ms) => new Promise((done) => setTimeout(done, ms))

// Use SQLite's process-owned lock so abrupt host exits cannot leave a stale
// writer. This lock spans domain validation and the final store transaction.
export function localPlannerWriter(dataDir) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 })
  const path = join(dataDir, 'operation-lock.db')
  function enter(timeout) {
    const db = new DatabaseSync(path)
    try {
      db.exec(`PRAGMA busy_timeout=${timeout}; BEGIN IMMEDIATE`)
      return db
    } catch (error) {
      db.close()
      throw error
    }
  }
  return {
    initialize(action) {
      const lock = enter(8000)
      try { return action() } finally { lock.close() }
    },
    async run(action) {
      const deadline = Date.now() + 8000
      let lock
      while (!lock) {
        try { lock = enter(0) } catch (error) {
          if (![5, 6].includes(Number(error?.errcode) & 255)) throw error
          if (Date.now() >= deadline) throw new Error('另一端正在更新本机数据，请稍后重试。')
          await wait(35)
        }
      }
      try { return await action() } finally { lock.close() }
    },
  }
}

export function registerLocalInstallation({
  host,
  root = process.env.LIFE_PLANNER_LOCAL_ROOT || join(homedir(), '.life-planner-local'),
  dshHome = process.env.DSH_HOME || join(homedir(), '.dsh'),
} = {}) {
  if (host !== 'dsh' && host !== 'chatgpt') throw new Error('Unknown Life Planner host')
  mkdirSync(root, { recursive: true, mode: 0o700 })
  const dsh = forDsh(dshHome)
  const chatgpt = {
    dataDir: usablePaths(join(root, 'data')),
    workspacesDir: usablePaths(join(root, 'workspaces')),
  }
  const profile = host === 'dsh' ? usablePaths(dshHome) : usablePaths(root)
  const candidate = host === 'dsh' ? dsh : chatgpt
  const registry = new DatabaseSync(join(root, 'installations.db'))
  try {
    registry.exec('PRAGMA busy_timeout=5000')
    registry.exec(INSTALLATION_SCHEMA)
    registry.exec('BEGIN IMMEDIATE')
    let shared = registry.prepare('SELECT data_dir AS dataDir, workspaces_dir AS workspacesDir FROM shared_storage WHERE id=1').get()
    if (!shared) {
      shared = containsOldData(dsh.dataDir) ? dsh : candidate
      registry.prepare('INSERT INTO shared_storage VALUES (1,?,?)').run(shared.dataDir, shared.workspacesDir)
    }
    // An existing second profile needs reconciliation. Retain both datasets
    // and all original paths until the owner decides how to combine them.
    const conflict = candidate.dataDir !== shared.dataDir && containsOldData(candidate.dataDir)
    const data = conflict ? candidate : shared
    const stamp = Date.now()
    const seen = registry.prepare(`INSERT INTO local_installations (host,profile,data_dir,first_seen,last_seen)
      VALUES (?,?,?,?,?) ON CONFLICT(host,profile) DO UPDATE SET data_dir=excluded.data_dir,last_seen=excluded.last_seen`)
    seen.run(host, profile, data.dataDir, stamp, stamp)
    registry.exec('COMMIT')
    const updateSeen = registry.prepare('UPDATE local_installations SET last_seen=? WHERE host=? AND profile=?')
    const findPeer = registry.prepare('SELECT host,data_dir,last_seen FROM local_installations WHERE host<>? ORDER BY last_seen DESC LIMIT 1')
    const takeBackground = registry.prepare(`INSERT INTO background_owners VALUES (?,?,?) ON CONFLICT(data_dir) DO UPDATE
      SET owner=excluded.owner,until_ms=excluded.until_ms
      WHERE background_owners.owner=excluded.owner OR background_owners.until_ms<=?`)
    const releaseBackground = registry.prepare('DELETE FROM background_owners WHERE data_dir=? AND owner=?')
    const owner = randomUUID()
    return {
      ...data,
      status() {
        const peer = findPeer.get(host)
        const peerDetected = Boolean(peer || (host === 'chatgpt' && containsOldData(dsh.dataDir)))
        const peersDisagree = Boolean(peer && peer.data_dir !== data.dataDir)
        return { host, conflict: conflict || peersDisagree, peerDetected, shared: peerDetected && !conflict && !peersDisagree }
      },
      claimBackground(now = Date.now(), preferred = 'auto') {
        updateSeen.run(now, host, profile)
        // Yield only to a live peer using the same store. An installed but
        // offline app (or a different profile) must never block reminders.
        if (preferred !== 'auto' && preferred !== host) {
          const peer = findPeer.get(host)
          if (peer?.host === preferred && peer.data_dir === data.dataDir && peer.last_seen > now - 15000 && peer.last_seen <= now) {
            releaseBackground.run(data.dataDir, owner)
            return false
          }
        }
        return takeBackground.run(data.dataDir, owner, now + 15000, now).changes > 0
      },
      close() {
        try { releaseBackground.run(data.dataDir, owner) } finally { registry.close() }
      },
    }
  } catch (error) {
    registry.close()
    throw error
  }
}
