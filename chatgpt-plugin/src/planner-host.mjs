import { Readable } from 'node:stream'

// The native panels and MCP App use the same owner-only planner handlers. The
// call stays in this process, so there is no listening web port or app token.
export function openPlannerHost(activate, options = {}) {
  const disposers = []
  const tools = new Map()
  const agent = { session: { id: 'life-planner-chatgpt-local' } }
  let handler
  const effect = (install) => { disposers.push(install()) }
  const ctx = {
    effect,
    tools: { register(definition) { tools.set(definition.name, definition) } },
    get(name) {
      return name === 'agentPresets' ? { presetForSession: (session) => session === agent.session ? 'study-teach' : null } : undefined
    },
    inject(_services, install) {
      install({ effect, webServer: { register(route) { handler = route.handler } } })
    },
  }
  const close = () => {
    for (const dispose of disposers.splice(0).reverse()) if (typeof dispose === 'function') dispose()
  }
  try { activate(ctx, {}, { host: 'chatgpt', ...options }) } catch (error) { close(); throw error }

  async function request(method, body) {
    const path = new URL(method, 'http://planner.internal/life-planner/api/')
    if (path.origin !== 'http://planner.internal' || !path.pathname.startsWith('/life-planner/api/')) {
      throw new Error('Invalid planner route')
    }
    const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
    req.method = body === undefined ? 'GET' : 'POST'
    req.url = path.pathname + path.search
    let status
    let headers
    let bytes
    const res = {
      writeHead(code, responseHeaders) { status = code; headers = responseHeaders },
      end(payload) { bytes = Buffer.isBuffer(payload) ? payload : Buffer.from(payload || '') },
    }
    await handler(req, res, { principal: { kind: 'owner' } })
    const type = headers?.['content-type'] || ''
    if (type.startsWith('application/json')) return JSON.parse(bytes.toString('utf8'))
    if (status === 200 && /^image\/(png|jpeg|gif|webp)$/.test(type)) {
      return { ok: true, data: { type, base64: bytes.toString('base64') } }
    }
    return { ok: false, error: `Planner response ${status || 500}` }
  }
  return {
    request, close, tools,
    callStudy(name, args) { return tools.get(name).execute(args, { agent }) },
  }
}
