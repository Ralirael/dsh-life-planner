import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { rejects } from 'node:assert/strict'

// Runs under smoke.mjs's isolated host. The bridge calls use the same files
// and client process as a real external agent; no chat or model is started.
export async function checkCourseManagement({ home, tools, post, get, requestTool, assert, courseManagementTools }) {
  const session = (id, cwd) => ({ agent: { session: { id, preset: 'study-teach', header: { cwd } } } })
  const call = (exec, name, args = {}) => tools.get(name).definition.execute(args, exec)
  const tasks = async () => (await get('study-tasks')).json.data
  const root = join(home, 'Management group')
  const outside = join(home, 'Management outside')
  await mkdir(root)
  await mkdir(outside)
  const ordinary = session('manager-single', outside)
  const independent = await call(ordinary, 'study_register_task', { title: 'Ordinary fixture', dailyNew: 2, dailyReview: 3 })
  const repeated = await call(ordinary, 'study_register_task', { title: 'Ordinary fixture' })
  assert(independent.id === repeated.id && independent.workspacePath === outside && repeated.dailyNew === 2,
    'an unbound study conversation uses the real workspace and keeps the same task when registration is retried')
  const auto = session('manager-auto')
  const empty = await call(auto, 'study_register_task', { title: 'Auto fixture' })
  assert(existsSync(empty.workspacePath) && empty.sessionId === 'manager-auto' &&
    (await call(auto, 'study_register_task', { title: empty.title })).id === empty.id,
    'a study conversation without a workspace can create and reuse its own local folder')
  const autoParent = session('manager-parent-auto')
  const autoGroup = await call(autoParent, 'study_group_create', { title: 'Auto parent fixture' })
  assert(existsSync(autoGroup.root) && (await call(autoParent, 'study_group_status')).group.id === autoGroup.id &&
    (await call(autoParent, 'study_group_create', { title: autoGroup.title })).id === autoGroup.id,
    'an unbound grouping conversation without a supplied folder creates only one parent on retry')
  await rejects(() => call(ordinary, 'study_register_task', { title: 'Bad', workspacePath: root }), /自己的学习工作区/)
  await rejects(() => call(session('other-single', outside), 'study_register_task', { title: 'Bad' }), /其他学习对话/)
  await rejects(() => call(ordinary, 'study_group_create', { title: 'Bad' }), /独立学习任务/)
  await rejects(() => call({ agent: { session: { id: 'ordinary' } } }, 'study_register_task', { title: 'Bad' }), /学习模式/)
  const parent = session('manager-parent', root)
  const group = await call(parent, 'study_group_create', { title: 'Management fixture' })
  const native = (tool, args) => call(parent, 'study_group_' + tool, args)
  await rejects(() => call(parent, 'study_register_task', { title: 'Bad' }), /study_group_create_course/)
  await rejects(() => call(ordinary, 'study_group_create_course', { title: 'Bad', workspacePath: root }), /分组/)
  const created = await native('create_course', { title: 'Managed course', dailyNew: 4, dailyReview: 2, grading: 'strict' })
  assert(created.dshOnly && created.parentGroupId === group.id && created.dailyNew === 4 && created.grading === 'strict' &&
    (await native('create_course', { title: created.title })).id === created.id,
    'the parent session creates a real child in place without claiming a new session or duplicating a retry')
  const panel = await post('studytask.create', { title: 'Compatibility', groupId: group.id })
  assert(panel.json.data?.parentGroupId === group.id && panel.json.data.dshOnly,
    'a generic panel create with a group ID never drops the membership')
  const existingRoot = join(root, 'Unassigned fixture')
  await mkdir(existingRoot)
  await writeFile(join(existingRoot, 'AGENTS.md'), 'Local instructions.\n')
  const existing = (await post('studytask.register', { title: 'Unassigned fixture', workspacePath: existingRoot,
    dailyNew: 3, dailyReview: 1, grading: 'neutral' })).json.data
  await post('studytask.summary', { id: existing.id, summary: { total: 27 } })
  // An old direct connection can leave a valid, inactive workspace.json
  // next to AGENTS.md even though the task is now independent.
  const oldShare = { path: existingRoot, taskId: existing.id, share: true }
  const oldPreview = (await post('external-study.preview', oldShare)).json.data
  const oldLink = (await post('external-study.attach', { ...oldShare, append: true, revision: oldPreview.revision })).json.data
  await post('external-study.detach', { id: oldLink.id })
  const rulesPath = join(existingRoot, 'AGENTS.md')
  const previousRules = (await readFile(rulesPath, 'utf8')).replace('## Life Planner 学习模式', '## Personal course rules')
  await writeFile(rulesPath, previousRules)
  const configPath = join(existingRoot, '.dsh-study', 'workspace.json')
  const retired = JSON.parse(await readFile(configPath, 'utf8'))
  assert(!retired.active && !retired.grouped && !existsSync(join(existingRoot, 'learning', 'knowledge.db')),
    'a retired direct workspace can have only its old instructions and tools before being enrolled')
  const share = { path: root, groupId: group.id, share: true }
  const preview = (await post('external-study.preview', share)).json.data
  await post('external-study.attach', { ...share, append: true, revision: preview.revision })
  const permissions = (enabled) => post('external-study.permissions', { id: group.id, capability: 'tools', enabled })
  await permissions(true)
  const bridge = (action, args = {}) => requestTool(root, join(root, '.dsh-study', 'group.mjs'),
    action === 'tools' ? 'tools' : 'study_group_' + action, args)
  const catalog = (await bridge('tools')).data.tools
  const examples = (await get('external-study.samples')).json.data
  const readSample = (args) => requestTool(root, join(root, '.dsh-study', 'group.mjs'), 'study_agents_md', args)
  const parentSample = (await readSample()).data
  assert(catalog.find((tool) => tool.name === 'study_agents_md')?.parameters.additionalProperties === false &&
    parentSample.kind === 'group' && parentSample.content === examples.group &&
    (await readSample({ kind: 'course' })).data.content === examples.course &&
    (await readSample({ ifRevision: parentSample.revision })).data.unchanged &&
    !(await readSample({ workspacePath: existingRoot })).ok,
    'the authorized parent bridge reads only bundled examples and supports no-argument calls and revision checks')
  assert(courseManagementTools.every((name) => catalog.some((tool) => tool.name === name)) &&
    !catalog.find((tool) => tool.name === 'study_group_add_course').parameters.properties.copyFromOutside,
    'the external parent discovers scoped management without unrestricted copy or path arguments')
  const candidates = (await bridge('candidates')).data.tasks
  assert(candidates.length === 1 && candidates[0].id === existing.id && !('sessionId' in candidates[0]) &&
    !('workspacePath' in candidates[0]) && !('summary' in candidates[0]) &&
    (await native('candidates')).tasks.some((row) => row.id === independent.id && row.requiresCopy),
    'the external group sees only direct unassigned courses while the native parent can offer an approved copy')
  assert(!(await bridge('add_course', { taskId: independent.id })).ok &&
    !(await bridge('add_course', { taskId: independent.id, copyFromOutside: true, confirmTitle: independent.title })).ok &&
    !(await bridge('create_course', { title: 'Bad', folderName: '../outside' })).ok &&
    !(await bridge('create_course', { title: 'Bad', folderName: '.dsh-study' })).ok &&
    !(await bridge('create_course', { title: 'Bad', groupId: 'other-group' })).ok &&
    !(await bridge('create_course', { title: existing.title })).ok,
    'an external parent cannot reach outside, change group identity, reuse a reserved folder or duplicate an independent task')
  const add = await bridge('add_course', { taskId: existing.id })
  const joined = (await tasks()).find((task) => task.id === existing.id)
  const reactivated = JSON.parse(await readFile(configPath, 'utf8'))
  assert(reactivated.active && reactivated.grouped && reactivated.id === retired.id && joined.externalWorkspaceId === oldLink.id &&
    await readFile(rulesPath, 'utf8') === previousRules,
    'adding a formerly linked task reuses its retired workspace and preserves custom instructions byte for byte')
  assert(add.ok && add.data.dshOnly && joined.workspacePath === existingRoot && joined.parentGroupId === group.id &&
    joined.summary.total === 27 && joined.dailyNew === 3 && joined.grading === 'neutral' &&
    (await bridge('add_course', { taskId: existing.id })).data.alreadyMember &&
    (await readFile(join(existingRoot, 'AGENTS.md'), 'utf8')).startsWith('Local instructions.') &&
    !(await get('external-studies')).json.data.some((row) => row.taskId === existing.id),
    'an unassigned direct task joins under its original ID, retaining progress, rules, goals and default parent management')
  const fresh = await bridge('create_course', { title: 'New course', folderName: 'New child', template: 'tree',
    grading: 'lenient', dailyNew: 2, dailyReview: 6, future: true })
  assert(fresh.ok && fresh.data.scheduled && fresh.data.dshOnly && fresh.data.template === 'tree' &&
    fresh.data.grading === 'lenient' && fresh.data.workspacePath === join(root, 'New child') &&
    JSON.parse(await readFile(join(root, '.dsh-study', 'group.json'), 'utf8')).tasks.some((row) => row.id === fresh.data.id && row.scheduled),
    'creating a future course updates the group snapshot and keeps the original course settings')
  const fields = { taskId: existing.id, confirmTitle: existing.title }
  await bridge('today', { taskIds: [existing.id, created.id] })
  const lease = await native('course', { taskId: existing.id, operation: 'acquire' })
  assert(!(await bridge('remove_course', fields)).ok && !(await bridge('delete_course', { ...fields, confirmDelete: true })).ok,
    'neither removal nor deletion can interrupt another agent’s active course lease')
  const request = { taskId: existing.id, holder: lease.holder }
  await native('course', { ...request, operation: 'add', payload: [{ id: 'pending', prompt: 'Test prompt', answer: 'Test answer' }] })
  const pending = await native('course', { ...request, operation: 'pick', payload: ['pending'] })
  await native('course', { taskId: existing.id, operation: 'release', holder: lease.holder })
  assert(!(await bridge('remove_course', fields)).ok && !(await bridge('delete_course', { ...fields, confirmDelete: true })).ok,
    'releasing a holder does not allow discarding an unfinished shared round')
  const resumed = await native('course', { taskId: existing.id, operation: 'acquire' })
  await native('course', { taskId: existing.id, holder: resumed.holder, operation: 'end-round', roundId: pending.roundId })
  await native('course', { taskId: existing.id, holder: resumed.holder, operation: 'release' })
  assert(!(await bridge('remove_course', { ...fields, confirmTitle: 'Wrong name' })).ok &&
    !(await bridge('delete_course', fields)).ok &&
    !(await bridge('delete_course', { taskId: independent.id, confirmTitle: independent.title, confirmDelete: true })).ok,
    'deletion requires explicit confirmation and removal cannot target a stale name or unrelated course')
  const removed = await bridge('remove_course', fields)
  const remaining = (await native('status')).group
  const kept = (await tasks()).find((task) => task.id === existing.id)
  assert(removed.data?.deleted === false && !kept.parentGroupId && !kept.externalWorkspaceId && kept.summary.total === 27 &&
    kept.itemId === existing.itemId && remaining.selectedTaskIds.length === 1 && remaining.selectedTaskIds[0] === created.id &&
    !remaining.tasks.some((task) => task.id === existing.id) && (await bridge('candidates')).data.tasks[0].id === existing.id,
    'removing a child preserves the original standalone task and clears only its own selection for today')
  const solo = { path: existingRoot, taskId: existing.id, share: true }
  const soloPreview = (await post('external-study.preview', solo)).json.data
  const independentShare = await post('external-study.attach', { ...solo, append: true, revision: soloPreview.revision })
  assert(independentShare.status === 200 && !existsSync(join(existingRoot, '.dsh-study', 'dsh-only.json')) &&
    (await post('external-study.permissions', { id: independentShare.json.data.id, capability: 'tools', enabled: true })).status === 200,
    'a removed course can be shared independently without a stale parent-only marker')
  const childBridge = (name, args) => requestTool(existingRoot, join(existingRoot, '.dsh-study', 'study.mjs'), name, args)
  const localInstructions = await readFile(rulesPath, 'utf8')
  const directSample = (await childBridge('study_agents_md')).data
  assert(directSample.kind === 'course' && directSample.content === examples.course &&
    localInstructions !== directSample.content && await readFile(rulesPath, 'utf8') === localInstructions,
    'an authorized independent agent gets only the course preset and leaves personal instructions intact')
  assert(!(await childBridge('tools')).data.tools.some(({ name }) => courseManagementTools.includes(name)) &&
    !(await childBridge('study_group_delete_course', { ...fields, confirmDelete: true })).ok &&
    !(await bridge('add_course', { taskId: existing.id })).ok,
    'independent agents cannot manage a group and an existing direct authorization cannot be silently taken over')
  assert((await native('add_course', fields)).id === existing.id &&
    (await bridge('status')).data.group.tasks.some((task) => task.id === existing.id),
    'a removed course can rejoin and immediately becomes visible to the other agent')
  await post('study-group.management', { id: group.id, taskId: existing.id, externalManagement: true })
  const releaseDirect = await bridge('remove_course', fields)
  const independentAgain = (await tasks()).find((task) => task.id === existing.id)
  assert(releaseDirect.data?.independentExternal && independentAgain.externalWorkspaceId && !independentAgain.parentGroupId &&
    !JSON.parse(await readFile(join(existingRoot, '.dsh-study', 'workspace.json'), 'utf8')).grouped,
    'removing a separately managed member preserves its independent link and refreshes the workspace settings')
  await post('external-study.detach', { id: independentAgain.externalWorkspaceId })
  const dropped = await bridge('delete_course', { taskId: fresh.data.id, confirmTitle: fresh.data.title, confirmDelete: true })
  assert(dropped.data?.deleted && dropped.data.filesPreserved && !(await tasks()).some((task) => task.id === fresh.data.id) &&
    existsSync(join(fresh.data.workspacePath, 'AGENTS.md')) &&
    !(await bridge('status')).data.group.tasks.some((task) => task.id === fresh.data.id),
    'confirmed deletion removes only the intended task and its group entry, preserving files')
  await rejects(() => native('add_course', { taskId: independent.id }), /确认/)
  const copy = await native('add_course', { taskId: independent.id, copyFromOutside: true, confirmTitle: independent.title })
  assert(copy.id === independent.id && copy.workspacePath === join(root, 'Management outside') && existsSync(outside),
    'an approved native copy keeps the original folder and task ID')
  await permissions(false)
  await post('external-study.detach', { groupId: group.id })
}
