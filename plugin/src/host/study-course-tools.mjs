import { existsSync, lstatSync, mkdirSync, realpathSync, rmdirSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'
import { ExternalStudyInputError } from './external-study.mjs'
import { entry } from './study-workspace-protocol.mjs'

const text = { type: 'string', minLength: 1 }
const taskId = { ...text, description: 'An existing study task ID, never a workspace or planning item ID.' }
const confirmTitle = { ...text, description: 'Exact current course title confirmed by the learner.' }
const count = { type: 'integer', minimum: 0, maximum: 200 }
const actions = {
  study_group_candidates: {
    description: 'Find existing independent tasks eligible to join this group. Check here before creating a duplicate.',
    fields: {},
  },
  study_group_create_course: {
    description: 'Create one course directly in this group after the learner asks. Use a single folder name, defaulting to the title. For an existing registered task use study_group_add_course. This does not select the course for today.',
    fields: {
      title: { ...text, maxLength: 160 }, folderName: { ...text, maxLength: 160 },
      template: { type: 'string', enum: ['list', 'tree', 'bank', 'custom'] },
      dailyNew: count, dailyReview: count, grading: { type: 'string', enum: ['inherit', 'strict', 'neutral', 'lenient'] },
      future: { type: 'boolean' }, startAt: { ...text, description: 'Optional future start time with timezone. Requires future=true.' },
      subjectId: text, shelfIds: { type: 'array', items: text, maxItems: 200 },
    },
    required: ['title'],
  },
  study_group_add_course: {
    description: 'Add an independent task from study_group_candidates. Keep its ID, progress and files. The group takes over the course. Confirm the title first if this changes an existing external link.',
    fields: { taskId, confirmTitle },
    required: ['taskId'],
  },
  study_group_remove_course: {
    description: 'On explicit request, remove a member from the group and today’s selection. Preserve the standalone task, directory, knowledge base, history and any separate external entry.',
    fields: { taskId, confirmTitle },
    required: ['taskId', 'confirmTitle'],
  },
  study_group_delete_course: {
    description: 'Only after the learner explicitly confirms deleting this task and its planner progress. Removes its planning mirror, keeps course files. Use study_group_remove_course to keep the task.',
    fields: { taskId, confirmTitle, confirmDelete: { type: 'boolean' } },
    required: ['taskId', 'confirmTitle', 'confirmDelete'],
  },
}

export const groupCourseToolNames = Object.freeze(Object.keys(actions))

// The group identity always comes from the authenticated parent for external
// workspaces. Desktop conversations with study access may name a group.
export function groupCourseSchema(name, host) {
  const action = actions[name]
  const properties = { ...action.fields }
  const required = [...(action.required || [])]
  let description = action.description
  if (host === 'chatgpt') {
    properties.groupId = { ...text, description: 'ID from life_planner_study_groups.' }
    required.push('groupId')
  } else if (host === 'dsh') {
    properties.workspacePath = { ...text, description: 'Current parent conversation directory if the host did not supply it.' }
  }
  if (name === 'study_group_add_course' && host !== 'external') {
    properties.copyFromOutside = { type: 'boolean', description: 'Only after approval to copy an outside course into the group and keep the original directory as a backup. Also pass confirmTitle.' }
  }
  if (host === 'external' && name === 'study_group_candidates') description += ' Only courses directly inside this shared folder are visible.'
  return { name, description, parameters: { type: 'object', properties, ...(required.length && { required }), additionalProperties: false } }
}

const fail = (message) => { throw new ExternalStudyInputError(message) }

function validFolder(name) {
  return typeof name === 'string' && name.length > 0 && name.length <= 160 && name === name.trim() &&
    !/^[.]|[.]$|[<>:"/\\|?*\u0000-\u001f]|^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)
}

function directCourse(root, task) {
  if (!task || task.missing || relative(root, dirname(task.workspacePath)) || !validFolder(basename(task.workspacePath))) return false
  try {
    const path = entry(root, [basename(task.workspacePath)], 'directory')
    return Boolean(path && !relative(path, realpathSync(path)))
  } catch { return false }
}

function createCourse(store, groupId, root, args, tasks) {
  const title = typeof args.title === 'string' ? args.title.trim() : ''
  if (!title || title.length > 160) fail('请填写 1 至 160 个字符的课程名称。')
  const folder = args.folderName ?? title
  if (!validFolder(folder)) fail('请用 folderName 指定合法的一级子目录名称，不能传路径。')
  if (args.startAt != null && args.future !== true) fail('指定开始时间时请设置 future=true。')
  if (args.future !== undefined && typeof args.future !== 'boolean') fail('future 必须使用布尔值。')
  const workspacePath = join(root, folder)
  const existing = tasks.find((task) => !relative(workspacePath, task.workspacePath))
  if (existing) {
    if (existing.parentGroupId === groupId && existing.title === title && directCourse(root, existing)) {
      return { ...courseResult(existing), alreadyMember: true }
    }
    fail('目录已有学习任务，请先查 study_group_candidates 并用 study_group_add_course 加入已有任务。')
  }
  if (tasks.some((task) => !task.parentGroupId && task.title === title && directCourse(root, task))) {
    fail('分组目录下已有同名独立任务。请用 study_group_candidates 核对后加入。')
  }
  let created = false
  try {
    const current = entry(root, [folder], 'directory')
    if (!current) {
      mkdirSync(workspacePath, { mode: 0o700 })
      created = true
    } else if (!args.folderName) {
      fail('同名文件夹已经存在。请确认使用该目录后显式传入 folderName。')
    }
    if (relative(workspacePath, realpathSync(workspacePath))) fail('不能使用链接目录。')
    const { template, dailyNew, dailyReview, grading, subjectId, shelfIds, future, startAt } = args
    const task = store.createStudyTask({ title, workspacePath, template, dailyNew, dailyReview, grading,
      subjectId, shelfIds, future, startAt }, groupId)
    return courseResult(task)
  } catch (error) {
    if (created) {
      try { rmdirSync(workspacePath) } catch { /* Keep any directory that gained files. */ }
    }
    throw error
  }
}

function courseResult(task) {
  const { id, title, workspacePath, parentGroupId, dshOnly, template, dailyNew, dailyReview, grading, scheduled, scheduledAt } = task
  return { id, title, workspacePath, parentGroupId, dshOnly, template, dailyNew, dailyReview, grading, scheduled, scheduledAt }
}

export async function manageGroupCourse(store, groupId, name, args, host) {
  if (!groupId || !Object.hasOwn(actions, name)) fail('请先选择有权限管理的任务分组。')
  const { properties } = groupCourseSchema(name, host).parameters
  if (Object.keys(args).some((key) => !Object.hasOwn(properties, key))) fail('当前工具不接受此参数，请按工具说明操作。')
  const root = store.studyGroups.courseRoot(groupId)
  const tasks = store.listStudyTasks()
  const external = host === 'external'
  const candidate = (task) => {
    if (!task || task.parentGroupId || task.missing) return false
    if (directCourse(root, task)) return true
    if (external || !relative(root, dirname(task.workspacePath)) || !validFolder(basename(task.workspacePath))) return false
    try {
      return lstatSync(task.workspacePath).isDirectory() && !relative(realpathSync(task.workspacePath), task.workspacePath) &&
        !existsSync(join(root, basename(task.workspacePath)))
    } catch { return false }
  }
  if (name === 'study_group_candidates') {
    return { groupId, tasks: tasks.filter(candidate).map((task) => ({
      id: task.id, title: task.title, folderName: basename(task.workspacePath),
      requiresCopy: !directCourse(root, task), hasExternalLink: Boolean(task.externalWorkspaceId),
    })) }
  }
  if (name === 'study_group_create_course') return createCourse(store, groupId, root, args, tasks)
  const task = tasks.find((item) => item.id === args.taskId)
  if (name === 'study_group_add_course') {
    if (task?.parentGroupId === groupId && directCourse(root, task)) return { ...courseResult(task), alreadyMember: true }
    if (!candidate(task)) fail('请从 study_group_candidates 返回的可加入任务中选择。')
    const copy = !directCourse(root, task)
    const needTitle = copy || task.externalWorkspaceId || args.confirmTitle != null
    if ((copy && args.copyFromOutside !== true) || (needTitle && args.confirmTitle !== task.title)) {
      fail('请先确认目录复制或已有独立关联的变更，并传入完整课程名称 confirmTitle。')
    }
    store.externalStudy.assertCourseIdle(task.id)
    const group = await store.studyGroups.attach(groupId, task.id)
    return courseResult(group.tasks.find((row) => row.id === task.id))
  }
  if (!task || task.parentGroupId !== groupId || !directCourse(root, task)) fail('只能管理本分组中的现有课程。')
  if (args.confirmTitle !== task.title) fail('请先核实要操作的课程并传入完整的当前名称 confirmTitle。')
  if (name === 'study_group_remove_course') return store.studyGroups.removeCourse(groupId, task.id)
  if (name !== 'study_group_delete_course' || args.confirmDelete !== true) {
    fail('删除任务和插件中的进度需要明确确认。只移出分组请用 study_group_remove_course。')
  }
  store.externalStudy.assertCourseIdle(task.id, true)
  return { ...store.deleteStudyTask(task.id, { requireIdle: true }), groupId, filesPreserved: true }
}
