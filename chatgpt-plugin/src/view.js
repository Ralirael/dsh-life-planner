import { App } from '@modelcontextprotocol/ext-apps'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { createPlannerPanels } from 'life-planner-panels'

const root = document.getElementById('root')
const app = new App({ name: 'Life Planner', version: '0.1.0' })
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
  const { base64, type } = await api('background' + parsed.search)
  return new Blob([Uint8Array.from(atob(base64), (byte) => byte.charCodeAt(0))], { type })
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
  const stop = ui.watchStudyActivity('desktop-study-panel', () => root.querySelector('.lp-page'), (from, to) => {
    spans.push({ from, to }); send()
  })
  window.addEventListener('pagehide', () => {
    stop()
    stopped = true
    clearTimeout(retry)
  }, { once: true })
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

app.onhostcontextchanged = applyTheme
try {
  await app.connect()
  const context = app.getHostContext()
  applyTheme(context)
  const ui = createPlannerPanels(React, { api, loadPlannerImage, confirmPlanner })
  const language = context?.locale || navigator.language
  const t = ui.localize(language.startsWith('en') ? 'en' : 'zh')
  ui.applySkin(ui.currentSkin())
  ui.initializePlannerAppearance()
  window.addEventListener('pagehide', ui.watchSharedAppearance(), { once: true })
  const isStudy = root.dataset.panel === 'study'
  if (!isStudy) {
    const reminderTicker = ui.startBackgroundReminders(t)
    window.addEventListener('pagehide', () => clearInterval(reminderTicker), { once: true })
  } else trackPanelTime(ui)
  createRoot(root).render(React.createElement(isStudy ? ui.StudyPanel : ui.Panel, {
    t, conversationPermissions: !isStudy, initialTab: root.dataset.panel === 'permissions' ? 'permissions' : 'calendar',
  }))
} catch {
  root.textContent = '无法连接本机 Life Planner。请确认本地插件已启用，再重新打开面板。'
}
