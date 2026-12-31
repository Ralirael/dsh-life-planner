import { realpathSync } from 'node:fs'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { KIT, entry } from './study-workspace-protocol.mjs'
import { isPlanningTool } from './planning-tool-names.mjs'
import { PROFILE_TOOLS } from './study-profile.mjs'
import { groupCourseSchema, groupCourseToolNames, manageGroupCourse } from './study-course-tools.mjs'
import { readAgentSample } from './external-study.mjs'

const sharedTools = new Set([
  'study_overview', 'study_add_subject', 'study_update_subject', 'study_add_topic', 'study_set_mastery',
  'study_plan_done', 'study_plan_today', 'study_link_materials', 'study_shelf_list', 'study_shelf_add',
  'study_shelf_delete', 'study_time_plan', 'study_set_time_plan', 'study_template', 'study_agents_md',
])
const courseTools = new Set([
  'study_progress', 'study_set_summary', 'study_set_target', 'study_set_day_target', 'study_attach_shelves',
  'study_pdf_text', 'study_read_file', 'study_import_material', 'study_mistake_add',
  'study_record_sources', 'study_next_questions', 'study_answer', 'study_finish_today',
])
const bridgedOperations = [
  'study_task_list', 'study_register_task', 'study_group_status', 'study_group_create', 'study_group_today',
  'study_group_course', 'study_habits', 'study_run_program', 'study_mistake_list', 'study_report_activity',
]
const courseOperations = new Set(['status', 'acquire', 'release', 'add', 'next', 'pick', 'answer', 'end-round', 'finish', 'sources'])
const text = { type: 'string' }
const number = { type: 'number' }
const courseId = { ...text, description: 'Course ID from study_task_list. Required for a parent workspace unless looking up a course by path.' }
const holder = { ...text, description: 'Course holder returned by acquire. Required for writes in a shared course.' }
const answerFields = {
  action: { type: 'string', enum: ['confirm','hint','previousHint','restart','submit','resumeSubmission','grade'] },
  answerId: text, hintLevel: number, hint: text, response: text, temporaryGrading: text,
  itemId: text, verdict: { type: 'string', enum: ['correct', 'incorrect', 'partial'] }, correct: { type: 'boolean' },
  reason: text, memoryTip: text, presentedQuestion: text, sources: { type: 'array', items: { type: 'object' } },
}
const schemas = {
  study_answer: {
    properties: { taskId: courseId, holder, roundId: text, ...answerFields, answers: {
      type: 'array', minItems: 1, maxItems: 20, items: { type: 'object', properties: answerFields, required: ['itemId'] },
    } },
    required: ['roundId'],
  },
  study_group_course: {
    properties: {
      taskId: courseId, holder, roundId: text, count: number, newCount: number, reviewCount: number, operation: {
        type: 'string', enum: [...courseOperations],
      }, payload: { type: ['array', 'object'] },
    },
    required: ['operation'],
  },
  study_mistake_list: { properties: { taskId: courseId } },
  study_report_activity: {
    properties: { taskId: courseId, spans: { type: 'array', minItems: 1, maxItems: 32, items: {
      type: 'object', properties: { from: { type: 'integer' }, to: { type: 'integer' } }, required: ['from', 'to'],
    } } },
    required: ['spans'],
  },
  study_run_program: { properties: { taskId: courseId } },
}

export function safeStudyPath(root, input, { kind = 'file', create = false, textOutput = false } = {}) {
  if (typeof input !== 'string' || !input) throw new Error('Pass a path inside the learning workspace.')
  const path = resolve(root, input)
  const rest = relative(root, path)
  const parts = rest.split(sep)
  if (rest === '..' || rest.startsWith('..' + sep) || isAbsolute(rest) ||
      parts.some((part) => part.toLowerCase() === KIT || part.toLowerCase() === '.git')) {
    throw new Error('The path is outside the shared study materials.')
  }
  if (!rest) {
    if (kind === 'directory') return root
    throw new Error('Pass a file inside the learning workspace.')
  }
  const target = entry(root, parts, kind)
  if (!target && !create) throw new Error('The material was not found in the workspace.')
  if (textOutput && !/\.(txt|md)$/i.test(parts.at(-1))) throw new Error('Use a .txt or .md destination for PDF output.')
  return target || path
}

export function createExternalStudyTools(store, definitions, permission) {
  const definitionsByName = new Map(definitions.map(({ definition }) => [definition.name, definition]))
  const substitutes = {
    study_next_questions: 'Fetch or resume a course round. Pass holder, count, optional newCount/reviewCount or itemIds.',
    study_answer: 'Pass holder, roundId, and answers [{itemId,answerId,action,...}]. Actions: confirm, hint (hintLevel 1–4, hint), previousHint, restart after 04:00, submit (response), resumeSubmission, grade (verdict).',
    study_finish_today: 'Pass holder after acquiring the course. Finish early with the learner’s agreement.',
    study_record_sources: 'Pass holder and entries of {table,itemId,shelfId,file,pdfPage,bookPage,section}.',
    study_task_list: 'List this workspace’s task or this parent workspace’s courses.',
    study_register_task: 'Look up or update an already registered course. In a shared group, use study_group_candidates, study_group_add_course and study_group_create_course for new members.',
    study_group_create: 'Return the group already registered for this folder. A learner registers a new parent folder in Life Planner.',
    study_group_course: 'Pass a course taskId, operation and its arguments. The course’s usual lease applies.',
    study_habits: 'Return the 14-day habit summary if separately authorized for this workspace.',
    study_run_program: 'Use the local run <file.mjs> command from the course workspace. From a parent use course <taskId> run <file.mjs>. The Life Planner host does not execute external script source.',
    study_mistake_list: 'Return mistakes for the selected shared course.',
    study_report_activity: 'Record measured foreground activity for the previous 24 hours. Pass taskId and spans of {from,to} in epoch milliseconds, at most 2 hours per span and 32 spans per request. Read each result status. Never estimate spans from chat timestamps.',
  }
  const catalog = [...sharedTools, ...courseTools, ...bridgedOperations].map((name) => {
    const original = definitionsByName.get(name)
    const schema = schemas[name] || original?.parameters
    const properties = { ...schema?.properties }
    const required = (schema?.required || []).filter((key) => key !== 'workspacePath' && key !== 'taskId' &&
      (name !== 'study_register_task' || key !== 'title') && (name !== 'study_set_summary' || key !== 'id'))
    if (name !== 'study_register_task') delete properties.workspacePath
    if (properties.taskId || name === 'study_register_task' || name === 'study_set_summary') properties.taskId = courseId
    if (['study_next_questions', 'study_finish_today', 'study_record_sources'].includes(name)) properties.holder = holder
    const parameters = { type: 'object', properties, ...(required.length ? { required } : {}),
      ...(schema?.additionalProperties === false ? { additionalProperties: false } : {}) }
    return { name, description: substitutes[name] || original.description, parameters }
  })

  const planningCatalog = definitions.filter(({ definition }) => isPlanningTool(definition.name))
    .map(({ definition: { name, description, parameters } }) => ({ name, description, parameters }))
  const groupCatalog = groupCourseToolNames.map((name) => groupCourseSchema(name, 'external'))

  return async function execute(folder, name, args, scope, scopes, requestId) {
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Tool arguments must be a JSON object.')
    const access = scopes.has('profile') ? permission.profileAccess(folder.id, folder.path) : null
    if (name === 'tools') {
      const profileTools = PROFILE_TOOLS.filter((tool) =>
        (tool === 'study_profile_read' ? access?.read : access?.submit)?.length)
        .map((tool) => {
          const { name, description, parameters } = definitionsByName.get(tool)
          if (tool === 'study_profile_read') return { name, description, parameters }
          const { expectedRevision, ...properties } = parameters.properties
          return { name, description: 'Submit one profile change for the user to review.', parameters: {
            ...parameters, properties, required: parameters.required.filter((key) => key !== 'expectedRevision'),
          } }
        })
      return { tools: [...(scopes.has('tools') ? catalog : []),
        ...(folder.groupId && scopes.has('tools') ? groupCatalog : []),
        ...(scopes.has('planning') ? planningCatalog : []), ...profileTools] }
    }
    if (PROFILE_TOOLS.includes(name)) {
      if (scope !== 'profile') throw new Error('Enable the corresponding profile permission in Life Planner first.')
      if (name === 'study_profile_read') return store.studyProfile.readFor('external', access?.read || [])
      if (!access?.submit.includes(args.kind)) throw new Error('Profile submissions are not authorized for this category.')
      return store.studyProfile.propose(args, folder, requestId)
    }
    if (isPlanningTool(name)) {
      if (scope !== 'planning') throw new Error('Authorize planning tools for this workspace in Life Planner first.')
      return definitionsByName.get(name).execute(args)
    }
    if (scope !== 'tools') throw new Error('This operation is outside the planning authorization.')
    if (name === 'study_agents_md') return readAgentSample(args, folder.groupId ? 'group' : 'course')
    if (groupCourseToolNames.includes(name)) {
      if (!folder.groupId || !scopes.has('tools')) throw new Error('Use the authorized parent group workspace for course management.')
      return manageGroupCourse(store, folder.groupId, name, args, 'external')
    }
    if (name === 'study_habits') {
      const summary = permission.data(folder.id, folder.path, new Date())
      if (!summary) throw new Error('Enable habit summary sharing for this workspace first.')
      return summary
    }
    if (sharedTools.has(name)) {
      if (name === 'study_overview') {
        const overview = await definitionsByName.get(name).execute(args)
        const allowed = new Set(folder.groupId ? store.studyGroups.status(folder.groupId).tasks.map((task) => task.id) : [folder.taskId])
        const mistakes = new Set(store.mistakeList().filter((mistake) => allowed.has(mistake.taskId)).map((mistake) => mistake.id))
        return { ...overview, subjects: overview.subjects.map((subject) => ({ ...subject, taskIds: subject.taskIds.filter((id) => allowed.has(id)) })),
          mistakes: overview.mistakes.filter((mistake) => mistakes.has(mistake.id)) }
      }
      if (name === 'study_shelf_add') {
        const argsPath = String(args.path || '')
        if (args.kind === 'url') {
          if (!['https:', 'http:'].includes(new URL(argsPath).protocol)) throw new Error('Only HTTP and HTTPS shelf addresses are supported.')
        } else if (args.kind === 'dir' || args.kind === 'file') {
          args = { ...args, path: safeStudyPath(folder.path, argsPath, { kind: args.kind === 'dir' ? 'directory' : 'file' }) }
        } else {
          throw new Error('Pass file, dir or url as the shelf kind.')
        }
      }
      return definitionsByName.get(name).execute(args)
    }

    const group = folder.groupId ? store.studyGroups.status(folder.groupId) : null
    const allowedTasks = group ? group.tasks : store.listStudyTasks().filter((task) => task.id === folder.taskId)
    const publicTask = ({ sessionId, ...task }) => task
    const publicGroup = (value) => {
      if (!value) return null
      const { sessionId, ...state } = value
      return { ...state, tasks: state.tasks.map(publicTask) }
    }
    if (name === 'study_task_list') return { tasks: allowedTasks.map(publicTask) }
    if (name === 'study_group_status') return { group: publicGroup(group) }
    if (name === 'study_group_create') {
      if (!group) throw new Error('This folder already belongs to a study task. Register the parent folder in Life Planner.')
      return { group: publicGroup(group) }
    }
    if (name === 'study_group_today') {
      if (!group) throw new Error('This workspace has no study group.')
      if (args.taskIds === undefined) return publicGroup(group)
      const next = store.studyGroups.select(group.id, args.taskIds)
      store.studyGroups.sync()
      return publicGroup(next)
    }
    if (!courseTools.has(name) && !['study_register_task', 'study_group_course', 'study_mistake_list', 'study_report_activity', 'study_run_program'].includes(name)) {
      throw new Error('This study tool is not available. Use tools to list supported operations.')
    }
    const requestedId = args.taskId || (name === 'study_set_summary' ? args.id : undefined) || folder.taskId
    const requestedPath = !requestedId && name === 'study_register_task' && args.workspacePath
      ? safeStudyPath(folder.path, args.workspacePath, { kind: 'directory' }) : null
    const task = allowedTasks.find((item) => requestedPath ? !relative(item.workspacePath, requestedPath) : item.id === requestedId)
    if (group && !task && name === 'study_register_task') {
      throw new Error('请先查 study_group_candidates，已有任务用 study_group_add_course 加入，新课程用 study_group_create_course。')
    }
    if (!task || task.missing) throw new Error('Choose an available course in this shared workspace.')
    const root = realpathSync(task.workspacePath)
    if (group ? relative(group.root, resolve(root, '..')) : relative(folder.path, root)) {
      throw new Error('The course folder is outside the shared workspace.')
    }
    const values = { ...args, id: task.id, taskId: task.id }
    const command = (operation, payload) => store.externalStudy.groupCommand(task.id, operation, { ...values, payload })
    let result
    switch (name) {
      case 'study_register_task':
        if (args.workspacePath && relative(root, resolve(folder.path, args.workspacePath))) {
          throw new Error('Change the registered workspace in Life Planner.')
        }
        result = store.updateSharedStudyRegistration(task, args)
        break
      case 'study_run_program':
        return { local: true, workspace: root, message: substitutes[name] }
      case 'study_group_course':
        if (!courseOperations.has(args.operation)) throw new Error('Unknown course operation.')
        result = command(args.operation, args.payload === undefined && args.operation === 'next' ? args : args.payload)
        break
      case 'study_next_questions':
        result = args.itemIds ? command('pick', args.itemIds) : command('next', args)
        break
      case 'study_answer':
        result = command('answer', args.answers || [args])
        break
      case 'study_finish_today':
        result = command('finish')
        break
      case 'study_record_sources': {
        if (!Array.isArray(args.entries) || args.entries.length < 1 || args.entries.length > 200) throw new Error('Provide 1–200 citations.')
        const shelves = new Map(store.shelfList().map((shelf) => [shelf.id, shelf]))
        result = command('sources', args.entries.map((citation) => {
          const shelf = shelves.get(citation?.shelfId)
          if (!shelf) throw new Error('The cited shelf item does not exist.')
          return { ...citation, kind: citation.table, source: { ...citation, title: shelf.title, path: shelf.path,
            url: shelf.kind === 'url' ? shelf.path : undefined } }
        }))
        break
      }
      case 'study_read_file':
      case 'study_pdf_text':
        values.relative = safeStudyPath(root, args.relative)
        if (args.outFile !== undefined) values.outFile = safeStudyPath(root, args.outFile, { create: true, textOutput: true })
        result = await definitionsByName.get(name).execute(values)
        break
      case 'study_import_material':
        result = store.importShelfToTask(args.shelfId, task.id, { external: true })
        break
      case 'study_mistake_list':
        return { mistakes: store.mistakeList().filter((mistake) => mistake.taskId === task.id) }
      case 'study_report_activity':
        result = store.recordExternalStudyActivity(task.id, args.spans, new Date())
        break
      case 'study_mistake_add':
        result = store.addMistake({ ...values, subjectId: task.subjectId }, args.sources)
        break
      default:
        result = await definitionsByName.get(name).execute(values)
    }
    store.externalStudy.syncTask(task.id)
    if (group) store.studyGroups.sync()
    return result
  }
}
