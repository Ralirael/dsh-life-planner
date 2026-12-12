import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const STARTUP_NAME = 'LifePlannerDesktop'

function run(executable, arguments_) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, arguments_, { stdio: 'ignore', windowsHide: true })
    child.once('error', reject)
    child.once('exit', (code) => code === 0 ? resolve() : reject(new Error('无法更新本机开机启动设置。')))
  })
}

async function setStartOnLogin(root, entry, enabled) {
  if (process.platform === 'win32') {
    const script = join(root, 'start-background.vbs')
    const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
    if (enabled) {
      const command = `"${process.execPath}" "${entry}" --background`
      writeFileSync(script, `Set plannerShell = CreateObject("WScript.Shell")\r\nplannerShell.Run "${command.replaceAll('"', '""')}", 0, False\r\n`)
      await run('reg.exe', ['add', key, '/v', STARTUP_NAME, '/t', 'REG_SZ', '/d', `wscript.exe //B "${script}"`, '/f'])
    } else {
      if (!existsSync(script)) return
      await run('reg.exe', ['delete', key, '/v', STARTUP_NAME, '/f'])
      unlinkSync(script)
    }
    return
  }
  if (process.platform === 'darwin') {
    const name = 'local.life-planner.desktop'
    const path = join(homedir(), 'Library', 'LaunchAgents', `${name}.plist`)
    if (!enabled) {
      if (existsSync(path)) unlinkSync(path)
      return
    }
    const escape = (value) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, `<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict><key>Label</key><string>${name}</string><key>ProgramArguments</key><array><string>${escape(process.execPath)}</string><string>${escape(entry)}</string><string>--background</string></array><key>RunAtLoad</key><true/></dict></plist>\n`)
    return
  }
  if (enabled) throw new Error('此系统暂不支持开机启动。')
}

export function desktopBackground(entry, root = process.env.LIFE_PLANNER_LOCAL_ROOT || join(homedir(), '.life-planner-local')) {
  mkdirSync(root, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(join(root, 'desktop-background.db'))
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS desktop_service (
      id INTEGER PRIMARY KEY CHECK(id=1), enabled INTEGER NOT NULL, startup INTEGER NOT NULL,
      owner TEXT NOT NULL DEFAULT '', heartbeat INTEGER NOT NULL DEFAULT 0
    );
    INSERT OR IGNORE INTO desktop_service(id,enabled,startup) VALUES (1,0,0);`)
  const read = () => db.prepare('SELECT * FROM desktop_service WHERE id=1').get()
  const worker = randomUUID()
  const status = () => {
    const value = read()
    return { enabled: Boolean(value.enabled), startOnLogin: Boolean(value.startup),
      running: Boolean(value.enabled && value.heartbeat >= Date.now() - 15000),
      canStartOnLogin: ['darwin', 'win32'].includes(process.platform) }
  }
  async function configure({ enabled, startOnLogin }) {
    const current = status()
    const nextEnabled = typeof enabled === 'boolean' ? enabled : current.enabled
    const startup = nextEnabled && (typeof startOnLogin === 'boolean' ? startOnLogin : current.startOnLogin)
    if (startup !== current.startOnLogin) await setStartOnLogin(root, entry, startup)
    db.prepare('UPDATE desktop_service SET enabled=?, startup=? WHERE id=1').run(Number(nextEnabled), Number(startup))
    if (nextEnabled && !current.running) {
      await new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [entry, '--background'], { detached: true, stdio: 'ignore', windowsHide: true })
        child.once('spawn', () => { child.unref(); resolve() })
        child.once('error', reject)
      })
    }
    return status()
  }
  return {
    configure, status,
    heartbeat() {
      const now = Date.now()
      return db.prepare(`UPDATE desktop_service SET owner=?,heartbeat=? WHERE id=1 AND enabled=1
        AND (owner=? OR heartbeat<?)`).run(worker, now, worker, now - 15000).changes > 0
    },
    close() {
      db.prepare("UPDATE desktop_service SET owner='',heartbeat=0 WHERE id=1 AND owner=?").run(worker)
      db.close()
    },
  }
}
