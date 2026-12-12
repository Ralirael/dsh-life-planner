import { createHash } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export const CONVERSATION_SCOPES = ['planning-read', 'planning-write', 'study', 'study-program', 'profile', 'advice', 'study-time']

export function openConversationPermissions(root = process.env.LIFE_PLANNER_LOCAL_ROOT || join(homedir(), '.life-planner-local')) {
  mkdirSync(root, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(join(root, 'chatgpt-permissions.db'))
  db.exec(`PRAGMA busy_timeout=5000;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY, label TEXT NOT NULL DEFAULT '', last_used INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS grants (
      id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      scope TEXT NOT NULL, PRIMARY KEY(id,scope)
    );`)
  const touch = db.prepare(`INSERT INTO conversations(id,last_used) VALUES (?,?)
    ON CONFLICT(id) DO UPDATE SET last_used=excluded.last_used`)
  const granted = db.prepare('SELECT 1 FROM grants WHERE id=? AND scope=?')
  const get = db.prepare('SELECT * FROM conversations WHERE id=?')
  const grants = db.prepare('SELECT scope FROM grants WHERE id=?')
  const list = () => db.prepare('SELECT * FROM conversations ORDER BY last_used DESC,id').all().map((entry) => ({
    id: entry.id, label: entry.label, lastUsed: entry.last_used,
    granted: grants.all(entry.id).map(({ scope }) => scope),
  }))

  function observe(extra) {
    const session = extra?._meta?.['openai/session']
    if (typeof session !== 'string' || !session.trim() || session.length > 512) {
      throw new Error('这个入口没有提供可识别的对话。请从 ChatGPT 会话内调用插件。')
    }
    const subject = extra?._meta?.['openai/subject']
    const id = createHash('sha256').update(JSON.stringify([typeof subject === 'string' ? subject : '', session])).digest('hex')
    touch.run(id, Date.now())
    return id
  }

  return {
    observe, list,
    require(extra, scope) {
      const id = observe(extra)
      if (!granted.get(id, scope)) throw new Error('此对话尚未获准使用该功能。请在「规划 → 对话权限」管理。')
    },
    update(input) {
      const { id, label, scope, enabled } = input || {}
      if (typeof id !== 'string' || !get.get(id)) throw new Error('这条对话尚未登记。')
      if (typeof label === 'string') {
        db.prepare('UPDATE conversations SET label=? WHERE id=?').run(label.trim().slice(0, 80), id)
      } else if (CONVERSATION_SCOPES.includes(scope) && typeof enabled === 'boolean') {
        if (enabled) db.prepare('INSERT OR IGNORE INTO grants VALUES (?,?)').run(id, scope)
        else db.prepare('DELETE FROM grants WHERE id=? AND scope=?').run(id, scope)
      } else throw new Error('无效的对话权限。')
      return list()
    },
    scopes: CONVERSATION_SCOPES,
    close: () => db.close(),
  }
}
