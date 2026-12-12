import { App } from '@modelcontextprotocol/ext-apps'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { createPlannerPanels } from 'life-planner-panels'
import { desktopLabels } from './locale.mjs'

const root = document.getElementById('root')
const app = new App({ name: 'Life Planner', version: LIFE_PLANNER_PLUGIN_VERSION })
const pending = new Map()

async function request(route, body) {
  const result = await app.callServerTool({ name: 'life_planner_panel_request', arguments: { route, ...(body === undefined ? {} : { body }) } })
  const response = result._meta?.response
  if (!response?.ok) throw new Error(response?.error || '本机插件没有返回数据')
  return response.data
}

function api(route, body, { fresh = false } = {}) {
  if (body !== undefined || fresh) return request(route, body)
  if (!pending.has(route)) {
    const operation = request(route).finally(() => pending.delete(route))
    pending.set(route, operation)
  }
  return pending.get(route)
}

async function loadPlannerImage(url) {
  const parsed = new URL(url, 'http://planner.internal')
  if (parsed.origin !== 'http://planner.internal' || parsed.pathname !== '/life-planner/api/background') {
    throw new Error('图片必须由本机插件提供')
  }
  const readChunk = (offset) => api(`background${parsed.search}&offset=${offset}`)
  const first = await readChunk(0)
  // Full chunks contain a multiple of three bytes, so their base64 strings
  // concatenate without intermediate padding or a second FileReader pass.
  const validLength = (data) => typeof data === 'string' && /^[a-zA-Z0-9+/]+={0,2}$/.test(data) &&
    data.length % 4 === 0 ? data.length / 4 * 3 - (data.endsWith('==') ? 2 : Number(data.endsWith('='))) : 0
  const chunkSize = validLength(first.base64)
  if (!chunkSize || first.offset !== 0 || !Number.isSafeInteger(first.size) || first.size < chunkSize ||
    (first.size > chunkSize && chunkSize % 3) || !/^image\/(png|jpeg|gif|webp)$/.test(first.type)) {
    throw new Error('本机背景图片数据不完整')
  }
  const chunks = [first.base64]
  for (let start = chunkSize; start < first.size; start += 6 * chunkSize) {
    const count = Math.min(6, Math.ceil((first.size - start) / chunkSize))
    const batch = Array.from({ length: count }, (_, index) => {
      const offset = start + index * chunkSize
      return readChunk(offset).then((part) => {
        if (part.offset !== offset || part.size !== first.size || part.type !== first.type ||
            validLength(part.base64) !== Math.min(chunkSize, first.size - offset)) {
          throw new Error('本机背景图片数据不完整')
        }
        return part.base64
      })
    })
    chunks.push(...await Promise.all(batch))
  }
  return { size: first.size, dataUrl: `data:${first.type};base64,${chunks.join('')}` }
}

function applyTheme(context) {
  if (context?.theme) document.documentElement.dataset.colorScheme = context.theme === 'dark' ? 'dark' : 'light'
}

function trackPanelTime(ui) {
  let spans = []
  let sending = false
  let stopped = false
  let retry
  async function send() {
    if (sending || retry) return
    spans = spans.filter(({ from }) => from >= Date.now() - 300000)
    if (!spans.length) return
    sending = true
    const batch = spans.slice(0, 32)
    try {
      await api('habit.chatgpt', { action: 'measure', spans: batch })
      spans.splice(0, batch.length)
    } catch {
      if (!stopped) retry = setTimeout(() => { retry = null; send() }, 5000)
    } finally { sending = false }
    if (!stopped && !retry && spans.length) send()
  }
  const stop = ui.watchStudyActivity('desktop-study-panel', () => root.querySelector('.lp-study'), (from, to) => {
    spans.push({ from, to }); send()
  })
  function dispose() {
    stop()
    stopped = true
    clearTimeout(retry)
    window.removeEventListener('pagehide', dispose)
  }
  window.addEventListener('pagehide', dispose, { once: true })
  return dispose
}

function confirmPlanner(message, t) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog')
    const text = document.createElement('p')
    const actions = document.createElement('form')
    dialog.className = 'planner-confirm'
    dialog.setAttribute('aria-labelledby', 'planner-confirm-text')
    text.id = 'planner-confirm-text'
    text.textContent = message
    actions.method = 'dialog'
    for (const [caption, value] of [[t('cancel'), 'cancel'], [t('confirm'), 'confirm']]) {
      const button = document.createElement('button')
      button.value = value
      button.textContent = caption
      button.autofocus = value === 'cancel'
      actions.append(button)
    }
    dialog.append(text, actions)
    document.body.append(dialog)
    dialog.addEventListener('close', () => { resolve(dialog.returnValue === 'confirm'); dialog.remove() }, { once: true })
    dialog.showModal()
  })
}

function DesktopPanels({ ui, t, initialPanel }) {
  const [panel, setPanel] = React.useState(initialPanel === 'study' ? 'study' : 'planning')
  React.useEffect(() => {
    if (panel === 'study') return trackPanelTime(ui)
    const reminderTicker = ui.startBackgroundReminders(t)
    return () => clearInterval(reminderTicker)
  }, [panel, t, ui])

  const isStudy = panel === 'study'
  const content = React.createElement(isStudy ? ui.StudyPanel : ui.Panel, {
    t, conversationPermissions: !isStudy, initialTab: initialPanel === 'permissions' ? 'permissions' : 'calendar',
  })
  if (initialPanel === 'permissions') return content

  return React.createElement('div', { className: 'planner-desktop' },
    React.createElement('nav', { className: 'planner-desktop-nav', 'aria-label': 'Life Planner' },
      [['planning', t('navLabel')], ['study', t('studyNav')]].map(([id, label]) =>
        React.createElement('button', {
          key: id, type: 'button', 'aria-pressed': id === panel, onClick: () => setPanel(id),
        }, label)),
    ),
    React.createElement('div', { className: 'planner-desktop-content' }, content),
  )
}

app.onhostcontextchanged = applyTheme
try {
  await app.connect()
  const context = app.getHostContext()
  applyTheme(context)
  const ui = createPlannerPanels(React, { api, loadPlannerImage, confirmPlanner })
  const language = context?.locale || navigator.language
  const t = desktopLabels(ui.localize, language)
  ui.applySkin(ui.currentSkin())
  ui.initializePlannerAppearance()
  window.addEventListener('pagehide', ui.watchSharedAppearance(), { once: true })
  createRoot(root).render(React.createElement(DesktopPanels, { ui, t, initialPanel: root.dataset.panel }))
} catch {
  root.textContent = '无法连接本机 Life Planner。请确认本地插件已启用，再重新打开面板。'
}
