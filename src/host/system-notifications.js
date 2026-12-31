import { spawn } from 'node:child_process'
import { join } from 'node:path'

// DSH's host process has no Electron Notification object. A WinRT toast
// addressed to the installed DSH Start menu entry uses its Windows rules.
const SEND_TOAST = [
  "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'",
  '$appId = "electron.app.DeepSeek Harness"',
  '$startApps = @(Get-StartApps)',
  '$sender = $startApps | Where-Object AppID -eq $appId | Select-Object -First 1',
  'if ($env:LP_NOTIFY_APP -eq "chatgpt") {',
  '  $chatgptEntries = @($startApps | Where-Object { $_.Name -eq "ChatGPT" -and $_.AppID -like "OpenAI.*" })',
  '  if ($chatgptEntries.Count -ne 1) { [Console]::Write("unregistered"); exit 0 }',
  '  $sender = $chatgptEntries[0]',
  '} elseif (-not $sender) {',
  '  $dshEntries = @($startApps | Where-Object Name -eq "DeepSeek Harness")',
  '  if ($dshEntries.Count -ne 1 -or -not $dshEntries[0].AppID) { [Console]::Write("unregistered"); exit 0 }',
  '  $sender = $dshEntries[0]',
  '}',
  '$manager = [Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime]',
  '$toastType = [Windows.UI.Notifications.ToastNotification,Windows.UI.Notifications,ContentType=WindowsRuntime]',
  '$notifier = $manager::CreateToastNotifier($sender.AppID)',
  'if ($notifier.Setting.ToString() -ne "Enabled") { [Console]::Write("disabled"); exit 0 }',
  '$message = ConvertFrom-Json -InputObject $env:LP_NOTIFICATION',
  '$xml = [Windows.Data.Xml.Dom.XmlDocument,Windows.Data.Xml.Dom.XmlDocument,ContentType=WindowsRuntime]::new()',
  "$xml.LoadXml('<toast><visual><binding template=\"ToastGeneric\"><text></text><text></text></binding></visual></toast>')",
  '$texts = $xml.GetElementsByTagName("text")',
  '[void]$texts.Item(0).AppendChild($xml.CreateTextNode([string]$message.title))',
  '[void]$texts.Item(1).AppendChild($xml.CreateTextNode([string]$message.body))',
  '$toast = $toastType::new($xml)',
  '$toast.Tag = if ($message.tag) { [string]$message.tag } else { "lp" + [guid]::NewGuid().ToString("N").Substring(0,12) }',
  '$toast.Group = "life-planner"',
  '$notifier.Show($toast)',
  '[Console]::Write("sent")',
].join('\n')

const args = ['-NoLogo', '-NoProfile', '-NonInteractive', '-STA', '-EncodedCommand',
  Buffer.from(SEND_TOAST, 'utf16le').toString('base64')]

export function sendWindowsToast(title, body, start = spawn, app = 'dsh', tag) {
  const scrub = (text) => String(text ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ')
  const root = process.env.SystemRoot || process.env.WINDIR
  const shell = root ? join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe') : 'powershell.exe'
  const failed = { sent: false, channel: 'windows-toast', reason: 'unavailable' }
  return new Promise((resolve) => {
    let child
    try {
      child = start(shell, args, {
        stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true, timeout: 10000,
        env: { ...process.env, LP_NOTIFY_APP: app, LP_NOTIFICATION: JSON.stringify({ title: scrub(title), body: scrub(body), tag }) },
      })
    } catch {
      resolve(failed)
      return
    }
    let reply = ''
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk) => { reply = (reply + chunk).slice(-64) })
    child.once('error', () => resolve(failed))
    child.once('close', (code) => {
      const value = reply.trim()
      if (code !== 0) resolve(failed)
      else if (value === 'sent') resolve({ sent: true, channel: 'windows-toast' })
      else if (value === 'disabled' || value === 'unregistered') resolve({ ...failed, reason: value })
      else resolve(failed)
    })
  })
}

export function macNotificationScript(title, body) {
  // Limit the original text so a cut cannot split an AppleScript escape.
  const quote = (value) => [...String(value ?? '').replace(/[\u0000-\u001f]+/g, ' ')]
    .slice(0, 400)
    .join('')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
  return 'display notification "' + quote(body) + '" with title "' + quote(title) + '"'
}
