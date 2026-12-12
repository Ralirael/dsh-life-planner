// Only group local reads. Never allow the batch endpoint to dispatch a write,
// a file operation, a session action or another batch.
const grouped = new Set([
  'snapshot', 'settings', 'ui', 'background.info', 'local.status', 'learning',
  'study-tasks', 'study-groups', 'tip', 'habits', 'study-profile', 'trash',
  'calendar.context', 'notifications',
])

export async function readPanelBatch(request, routes) {
  if (!Array.isArray(routes) || !routes.length || routes.length > grouped.size ||
      new Set(routes).size !== routes.length || routes.some(route => !grouped.has(route))) {
    return { ok: false, error: 'Invalid panel reads' }
  }
  const data = {}
  let remaining = 44 * 1024
  for (const route of routes) {
    try {
      const reply = await request(route)
      const size = new TextEncoder().encode(JSON.stringify(reply)).length
      if (size > remaining) continue // oversized answers travel separately
      data[route] = reply
      remaining -= size
    } catch { /* Let the client retry just this read. */ }
  }
  return { ok: true, data }
}

export function panelApi(app) {
  const pending = new Map()
  let queue = []
  let timer
  let epoch = 0
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
  async function send(route, body, timeout) {
    const result = await app.callServerTool({
      name: 'life_planner_panel_request',
      arguments: { route, ...(body === undefined ? {} : { body }) },
    }, { timeout, resetTimeoutOnProgress: false })
    if (!result?._meta?.response) throw new Error('本机插件没有返回数据')
    return result._meta.response
  }
  async function flush() {
    const items = queue
    queue = []
    clearTimeout(timer)
    let replies
    if (items.length > 1) {
      try {
        const result = await send('panel.read', [...new Set(items.map(item => item.route))], 3500)
        if (result.ok) replies = result.data
      } catch { /* A busy or older host may only accept individual reads. */ }
    }
    for (const { route, resolve } of items) resolve(replies?.[route])
  }
  async function read(route, timeout, retries) {
    let reply
    if (grouped.has(route)) {
      reply = await new Promise(resolve => {
        queue.push({ route, resolve })
        if (queue.length === 1) timer = setTimeout(flush, 12)
      })
    }
    for (let attempt = 0; !reply; attempt++) {
      try {
        reply = await send(route, undefined, timeout ?? (attempt ? 10000 : 4500))
      } catch (error) {
        if (attempt >= retries) throw error
        await delay(200)
      }
    }
    if (!reply.ok) throw new Error(reply.error || '读取失败')
    return reply.data
  }
  return function api(route, body, { fresh = false, timeout, retries = 1 } = {}) {
    if (body !== undefined) {
      // A write may already be committed if its reply is lost. Never replay it.
      epoch++
      if (queue.length) void flush()
      return send(route, body, timeout ?? 60000).then(reply => {
        if (!reply.ok) throw new Error(reply.error || '保存失败')
        return reply.data
      }).finally(() => { epoch++ })
    }
    const key = epoch + ':' + route + ':' + (timeout ?? '') + ':' + retries
    if (!fresh && pending.has(key)) return pending.get(key)
    const operation = read(route, timeout, retries).finally(() => {
      if (pending.get(key) === operation) pending.delete(key)
    })
    pending.set(key, operation)
    return operation
  }
}
