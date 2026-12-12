import { readFile } from 'node:fs/promises'
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { openPlannerHost } from './planner-host.mjs'
import { desktopBackground } from './desktop-background.mjs'
import { readPanelBatch } from './panel-reads.mjs'
import { openConversationPermissions } from './conversation-permissions.mjs'
import { isPlanningTool } from '../../plugin/src/host/planning-tool-names.mjs'

const panels = [
  { id: 'planning', title: '规划', entrypoints: [{ type: 'global' }] },
  { id: 'study', title: '学习', entrypoints: [{ type: 'global' }, { type: 'thread' }] },
  { id: 'permissions', title: '对话权限', entrypoints: [{ type: 'thread' }] },
]
const resource = (id) => `ui://life-planner/${id}.html`
const readOnly = { readOnlyHint: true, openWorldHint: false }
const PLANNING_READ = new Set(['planner_overview', 'planner_calendar', 'planner_get_plan'])
const STUDY_TOOLS = {
  study_overview: true, study_task_list: true, study_progress: true, study_plan_today: true, study_shelf_list: true,
  study_time_plan: true, study_habits: true, study_profile_read: true, study_template: true, study_read_file: true,
  study_pdf_text: false, study_import_material: false, study_shelf_add: false, study_shelf_delete: false,
  study_add_subject: false, study_update_subject: false, study_add_topic: false, study_set_mastery: false, study_plan_done: false,
  study_register_task: false, study_run_program: false,
  study_next_questions: false, study_answer: false, study_mistake_add: false, study_finish_today: false,
  study_set_summary: false, study_set_target: false, study_set_day_target: false, study_set_time_plan: false,
  study_record_sources: false, study_link_materials: false, study_attach_shelves: false, study_profile_update: false,
}
const modelText = (data) => ({ content: [{ type: 'text', text: JSON.stringify(data) }] })

export function createDesktopServer({ request, html, tools, callTool, conversationPermissions }) {
  const server = new McpServer({ name: 'life-planner-desktop', version: LIFE_PLANNER_PLUGIN_VERSION })
  const requestForModel = async (method, body) => {
    const result = await request(method, body)
    if (!result.ok) throw new Error(result.error)
    return modelText(result.data)
  }
  const registerScoped = (name, scope, definition, run) => server.registerTool(name, {
    inputSchema: z.object({}), ...definition,
  }, (args, extra) => {
    conversationPermissions.require(extra, scope)
    return run(args)
  })
  for (const panel of panels) {
    registerAppResource(server, panel.id, resource(panel.id), { mimeType: RESOURCE_MIME_TYPE }, async () => ({
      contents: [{ uri: resource(panel.id), mimeType: RESOURCE_MIME_TYPE, text: await html(panel.id) }],
    }))
    registerAppTool(server, `life_planner_open_${panel.id}`, {
      title: panel.title, description: `Open the Life Planner ${panel.id} panel.`,
      annotations: { ...readOnly, readOnlyHint: panel.id !== 'permissions' },
      inputSchema: z.object({}),
      _meta: { ui: { resourceUri: resource(panel.id), visibility: ['app'] }, 'openai/ui': { entrypoints: panel.entrypoints } },
    }, async (_args, extra) => {
      if (panel.id === 'permissions' && extra?._meta?.['openai/session']) conversationPermissions.observe(extra)
      return { content: [] }
    })
  }

  server.registerTool('life_planner_register_conversation', {
    description: 'Register the current conversation in Life Planner after the user asks. This does not read task data or enable any permissions.',
    inputSchema: z.object({}), annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, (_args, extra) => {
    const id = conversationPermissions.observe(extra)
    return modelText({ registered: true, code: id.slice(0, 8), location: '规划 → 对话权限' })
  })

  // The server only makes data-bearing panel calls available to the UI. The
  // response metadata is delivered to the panel, outside model context.
  registerAppTool(server, 'life_planner_panel_request', {
    title: 'Life Planner panel request',
    inputSchema: { route: z.string().max(500), body: z.unknown().optional() },
    _meta: { ui: { visibility: ['app'] }, 'openai/visibility': 'private' },
  }, async ({ route, body }) => {
    if (!/^[a-z][a-z0-9.\-]*(?:\?[^\r\n#]*)?$/.test(route) || /^(?:dev\.|session(?:\.|$)|habit\.beat(?:\?|$))/.test(route)) {
      return { content: [], _meta: { response: { ok: false, error: 'Unsupported planner route' } } }
    }
    try {
      const response = route === 'panel.read' ? await readPanelBatch(request, body) : await request(route, body)
      return { content: [], _meta: { response } }
    } catch {
      return { content: [], _meta: { response: { ok: false, error: 'Local planner request failed' } } }
    }
  })

  for (const [name, definition] of tools) {
    const planning = isPlanningTool(name)
    if (!planning && !Object.hasOwn(STUDY_TOOLS, name)) continue
    const readOnlyHint = planning ? PLANNING_READ.has(name) : STUDY_TOOLS[name]
    const scope = planning ? readOnlyHint ? 'planning-read' : 'planning-write'
      : name === 'study_run_program' ? 'study-program'
        : name.startsWith('study_profile_') ? 'profile' : 'study'
    const parameters = name === 'study_register_task' ? {
      ...definition.parameters,
      required: ['title'],
      properties: { ...definition.parameters.properties,
        workspacePath: { type: 'string', description: 'Optional existing workspace path. Omit to create a local study folder.' } },
    } : definition.parameters
    registerScoped(name, scope, {
      description: 'Use only when the user is working in Life Planner. ' + definition.description,
      inputSchema: z.fromJSONSchema(parameters),
      annotations: { readOnlyHint, destructiveHint: ['item_delete', 'study_shelf_delete', 'study_run_program'].includes(name),
        openWorldHint: name === 'study_run_program' },
    }, async (args) => {
      if (name === 'study_register_task' && !args.workspacePath) {
        const total = Number.isInteger(args.dailyTarget) && args.dailyTarget > 0 ? args.dailyTarget : 15
        const dailyNew = args.dailyNew ?? Math.floor(total / 3)
        const dailyReview = args.dailyReview ?? total - Math.floor(total / 3)
        return requestForModel('studytask.create', { title: args.title, template: args.template, grading: args.grading, dailyNew, dailyReview })
      }
      return modelText(await callTool(name, args))
    })
  }
  registerScoped('life_planner_study_groups', 'study', {
    description: 'List task groups for a Life Planner study session and identify the courses to use.', annotations: readOnly,
  }, () => requestForModel('study-groups'))
  registerScoped('life_planner_create_study_group', 'study', {
    description: 'Create a task group after the learner asks. Omit root to create its local workspace automatically.',
    inputSchema: { title: z.string().trim().min(1).max(160), root: z.string().optional() },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, (args) => requestForModel('study-group.create', args))
  registerScoped('life_planner_select_courses', 'study', {
    description: 'Save the learner’s confirmed courses for the current study day in the selected group.',
    inputSchema: { id: z.string(), taskIds: z.array(z.string()).max(100) },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, (args) => requestForModel('study-group.today', args))
  registerScoped('life_planner_course_round', 'study', {
    description: 'Use for a grouped or shared course. Acquire a holder, continue that round with the same holder, then release. Use item IDs when picking and answer IDs when grading. Only add new knowledge in response to an explicit study request.',
    inputSchema: {
      groupId: z.string().optional(), taskId: z.string(),
      operation: z.enum(['status', 'acquire', 'release', 'add', 'next', 'pick', 'answer', 'end-round', 'finish']),
      holder: z.string().optional(), roundId: z.string().optional(), count: z.number().int().min(1).max(20).optional(),
      payload: z.array(z.unknown()).max(100).optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, (args) => requestForModel('study-group.chatgpt-course', args))
  registerScoped('life_planner_advice_input', 'advice', {
    description: 'Read the relevant planning and study summary only when the user explicitly asks to generate today’s Life Planner advice in this chat.',
    annotations: readOnly,
  }, async () => {
    const result = await request('tip.chatgpt-input')
    if (!result.ok) throw new Error(result.error)
    return modelText(result.data)
  })
  registerScoped('life_planner_advice_save', 'advice', {
    description: 'Save the requested ChatGPT daily advice to the local study panel. Reuse the day returned by life_planner_advice_input.',
    inputSchema: { day: z.string(), text: z.string().min(1).max(6000) },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    const result = await request('tip.chatgpt-save', args)
    if (!result.ok) throw new Error(result.error)
    return modelText({ saved: true, day: result.data.day })
  })
  registerScoped('life_planner_correct_study_time', 'study-time', {
    description: 'Correct recent ChatGPT study time using actual measured intervals or times given by the learner. Do not infer activity from chat length or message timestamps alone. Intervals use Unix milliseconds and cover at most two hours each within the preceding 24 hours.',
    inputSchema: { action: z.enum(['add', 'remove']), evidence: z.enum(['measured', 'user']),
      spans: z.array(z.object({ from: z.number().int(), to: z.number().int() })).min(1).max(32) },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, ({ action, spans }) => requestForModel('habit.chatgpt', { action, spans }))
  return server
}

export async function runDesktopServer() {
  const { activatePlanner } = await import(new URL('./planner/index.js', import.meta.url).href)
  const background = desktopBackground(process.argv[1])
  const conversationPermissions = openConversationPermissions()
  const planner = openPlannerHost(activatePlanner)
  let closed = false
  const close = () => {
    if (closed) return
    closed = true
    try { planner.close() } finally {
      try { background.close() } finally { conversationPermissions.close() }
    }
  }
  const server = createDesktopServer({
    ...planner,
    conversationPermissions,
    request: async (method, body) => {
      if (method === 'local.background') return { ok: true, data: body ? await background.configure(body) : background.status() }
      if (method === 'conversation.permissions') {
        try {
          const chats = body === undefined ? conversationPermissions.list() : conversationPermissions.update(body)
          return { ok: true, data: { chats, scopes: conversationPermissions.scopes } }
        } catch (error) { return { ok: false, error: error.message } }
      }
      return planner.request(method, body)
    },
    html: (id) => readFile(new URL(`./${id}.html`, import.meta.url), 'utf8'),
  })
  const transport = new StdioServerTransport()
  try {
    await server.connect(transport)
    server.server.onclose = close
    process.stdin.once('end', close)
  } catch (error) {
    close()
    throw error
  }
}

export async function runDesktopBackground() {
  const background = desktopBackground(process.argv[1])
  if (!background.heartbeat()) { background.close(); return }
  const { activatePlanner } = await import(new URL('./planner/index.js', import.meta.url).href)
  const planner = openPlannerHost(activatePlanner)
  const stop = () => {
    clearInterval(timer)
    try { planner.close() } finally { background.close() }
  }
  const timer = setInterval(() => { if (!background.heartbeat()) stop() }, 4000)
}
