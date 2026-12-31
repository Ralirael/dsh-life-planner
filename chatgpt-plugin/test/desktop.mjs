import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { buildPortableClient } from '../../plugin/build-client.mjs'
import { panelApi } from '../src/panel-reads.mjs'
import { registerLocalInstallation } from '../../plugin/src/host/local-installations.mjs'
import { openPlannerHost } from '../src/planner-host.mjs'
import { desktopLabels } from '../src/locale.mjs'

const testRoot = mkdtempSync(join(process.env.LIFE_PLANNER_TEST_ROOT || tmpdir(), 'life-planner-desktop-'))
const install = (host, root, dshHome) => registerLocalInstallation({ host, root, dshHome })

async function withDesktop(root, dshHome, body, { production = false } = {}) {
  const env = { ...process.env, LIFE_PLANNER_LOCAL_ROOT: root, DSH_HOME: dshHome }
  if (production) delete env.LIFE_PLANNER_DEV
  else env.LIFE_PLANNER_DEV = '1'
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [process.env.LIFE_PLANNER_TEST_ENTRY || fileURLToPath(new URL('../dist/server.mjs', import.meta.url))],
    env,
    stderr: 'inherit',
  })
  const client = new Client({ name: 'isolated-life-planner-check', version: '1.0.0' })
  await client.connect(transport)
  try {
    const call = async (route, payload) => {
      const result = await client.callTool({ name: 'life_planner_panel_request', arguments: { route, body: payload } })
      assert.deepEqual(result.content, [], 'panel data stays in app metadata')
      assert.equal(result._meta?.response?.ok, true, result._meta?.response?.error)
      return result._meta.response.data
    }
    await body(client, call)
  } finally { await client.close() }
}

function samplePdf() {
  const stream = 'BT /F1 12 Tf 20 80 Td (Standalone PDF example) Tj ET\n'
  const nodes = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 250 100] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let text = '%PDF-1.4\n'
  const offsets = nodes.map((node, index) => {
    const offset = text.length
    text += `${index + 1} 0 obj\n${node}\nendobj\n`
    return String(offset).padStart(10, '0') + ' 00000 n \n'
  })
  return text + `xref\n0 6\n${'0'.repeat(10)} 65535 f \n${offsets.join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${text.length}\n%%EOF\n`
}

try {
  const viewModule = await import(`data:text/javascript;base64,${Buffer.from(buildPortableClient()).toString('base64')}`)
  const views = viewModule.createPlannerPanels(React, { api: async () => null })
  for (const locale of ['zh-CN', 'en-US']) {
    const t = desktopLabels(views.localize, locale)
    for (const key of ['habitTimingScope', 'studyCreateNeedsRestart', 'generalHint', 'notifyWindowsSent', 'notifyWindowsDisabled',
      'notifyWindowsUnavailable', 'notifyWindowsUnregistered', 'notifyDenied', 'profileAdviceLocal', 'studyExternalShared']) {
      assert.notEqual(t(key), key)
      assert.doesNotMatch(t(key), /DSH|DeepSeek/, key)
    }
    assert.match(t('profileDsh'), /DSH/, 'a DSH-specific profile permission still identifies that host')
  }
  for (const component of [views.Panel, views.StudyPanel]) {
    const output = renderToStaticMarkup(React.createElement(component, { t: views.localize('zh') }))
    assert.match(output, /class="lp-page/, 'both shared views can render with the standalone React runtime')
  }
  const sharedRoot = join(testRoot, 'shared')
  const dshHome = join(testRoot, 'dsh')
  const desktopFirst = install('chatgpt', sharedRoot, dshHome)
  const dshSecond = install('dsh', sharedRoot, dshHome)
  assert.equal(desktopFirst.dataDir, dshSecond.dataDir, 'the second install uses the first store')
  assert.equal(desktopFirst.status().shared, true)
  assert.equal(desktopFirst.claimBackground(), true)
  assert.equal(dshSecond.claimBackground(), false, 'the same store has one background worker')
  const at = Date.now() + 50
  assert.equal(desktopFirst.claimBackground(at, 'dsh'), false)
  assert.equal(dshSecond.claimBackground(at, 'dsh'), true, 'DSH takes over when preferred')
  assert.equal(desktopFirst.claimBackground(at + 5000, 'dsh'), false)
  assert.equal(desktopFirst.claimBackground(at + 16000, 'dsh'), true, 'an absent preferred host cannot block the fallback')
  desktopFirst.close()
  assert.equal(dshSecond.claimBackground(), true, 'the remaining host can assume the lease')
  dshSecond.close()

  const legacyRoot = join(testRoot, 'legacy')
  const legacyHome = join(testRoot, 'old-dsh')
  const originalDataDir = join(legacyHome, 'life-planner')
  mkdirSync(originalDataDir, { recursive: true })
  const oldDatabase = new DatabaseSync(join(originalDataDir, 'data.db'))
  oldDatabase.exec('CREATE TABLE legacy_fixture (note TEXT); INSERT INTO legacy_fixture VALUES (\'保留原记录\')')
  oldDatabase.close()
  const oldBytes = readFileSync(join(originalDataDir, 'data.db'))
  const followDsh = install('chatgpt', legacyRoot, legacyHome)
  assert.equal(followDsh.dataDir, originalDataDir)
  assert.equal(followDsh.status().peerDetected, true)
  assert.deepEqual(readFileSync(join(originalDataDir, 'data.db')), oldBytes, 'discovery does not modify an existing database')
  followDsh.close()
  const isolatedCustom = install('dsh', sharedRoot, legacyHome)
  assert.equal(isolatedCustom.status().conflict, true, 'two initialized stores are kept separate')
  assert.equal(isolatedCustom.dataDir, originalDataDir)
  const originalDesktop = install('chatgpt', sharedRoot, dshHome)
  assert.equal(originalDesktop.status().conflict, true, 'a conflict is visible in both hosts')
  originalDesktop.close()
  isolatedCustom.close()

  const toolRoot = join(testRoot, 'protocol')
  const toolHome = join(testRoot, 'studio')
  process.env.LIFE_PLANNER_DEV = '1'
  const { activatePlanner } = await import('../../plugin/index.js')
  await withDesktop(toolRoot, toolHome, async (client, call) => {
    const startup = await call('panel.read', ['snapshot', 'settings', 'learning', 'study-tasks'])
    assert.ok(Array.isArray(startup.snapshot.data.items))
    assert.ok(startup.settings.ok && startup.learning.ok && startup['study-tasks'].ok)
    for (const route of ['item.delete', 'conversation.permissions', 'session', 'panel.read', 'dev.scan']) {
      await assert.rejects(call('panel.read', ['snapshot', route]), /Invalid panel reads/)
    }
    const requests = []
    const api = panelApi({ async callServerTool({ arguments: args }, options) {
      requests.push([args.route, options.timeout])
      if (args.route === 'item.add' || args.route === 'panel.read' || requests.length === 2) throw new Error('timeout')
      return { _meta: { response: { ok: true, data: args.route } } }
    } })
    assert.deepEqual(await Promise.all([api('snapshot'), api('settings'), api('settings')]),
      ['snapshot', 'settings', 'settings'])
    assert.deepEqual(requests, [['panel.read', 3500], ['snapshot', 4500], ['settings', 4500], ['snapshot', 10000]])
    await assert.rejects(api('item.add', { title: 'test' }, { timeout: 65000 }), /timeout/)
    assert.deepEqual(requests.slice(4), [['item.add', 65000]], 'lost writes never replay')
    const descriptions = (await client.listTools()).tools
    for (const [id, title] of [['planning', '规划'], ['study', '学习']]) {
      const tool = descriptions.find(({ name }) => name === `life_planner_open_${id}`)
      assert.equal(tool.title, title)
      assert.ok(tool._meta['openai/ui'].entrypoints.some(({ type }) => type === 'global'))
      const response = await client.readResource({ uri: tool._meta.ui.resourceUri })
      assert.match(response.contents[0].text, new RegExp(`data-panel="${id}"`))
    }
    const panelData = descriptions.find(({ name }) => name === 'life_planner_panel_request')
    assert.deepEqual(panelData._meta.ui.visibility, ['app'])
    const chatPermissionTool = descriptions.find(({ name }) => name === 'life_planner_open_permissions')
    assert.ok(chatPermissionTool._meta['openai/ui'].entrypoints.some(({ type }) => type === 'thread'))
    const chatMeta = { 'openai/session': 'fixture-current-chat', 'openai/subject': 'fixture-user' }
    const otherMeta = { ...chatMeta, 'openai/session': 'fixture-other-chat' }
    const model = (name, args = {}, meta = chatMeta) => client.callTool({ name, arguments: args, _meta: meta })
    assert.equal((await model('planner_overview', {}, {})).isError, true, 'chat metadata is required')
    assert.equal((await model('planner_overview')).isError, true, 'a new chat has no planning data access')
    const registered = JSON.parse((await model('life_planner_register_conversation')).content[0].text)
    const closedChatter = (await call('conversation.permissions')).chats.find(({ id }) => id.startsWith(registered.code))
    assert.deepEqual(closedChatter.granted, [])
    const grant = (scope, enabled = true) => call('conversation.permissions', { id: closedChatter.id, scope, enabled })
    const named = await call('conversation.permissions', { id: closedChatter.id, label: '独立测试对话' })
    assert.equal(named.chats[0].label, '独立测试对话')
    await grant('planning-read')
    assert.ok(!(await model('planner_overview')).isError)
    assert.equal((await model('planner_overview', {}, otherMeta)).isError, true, 'a grant cannot leak into another chat')
    assert.equal((await model('item_add', { title: '权限回归测试' })).isError, true, 'read permission cannot change planning data')
    await grant('planning-write')
    assert.ok(!(await model('item_add', { title: '权限回归测试' })).isError)
    assert.ok((await call('snapshot')).items.some(({ title }) => title === '权限回归测试'))
    await grant('planning-write', false)
    assert.equal((await model('item_add', { title: '撤销权限后提交' })).isError, true)
    for (const scope of ['study', 'profile', 'advice', 'study-time']) await grant(scope)
    const created = await call('item.add', { title: '模版任务', priority: 7 })
    assert.ok((await call('snapshot')).items.some(({ id }) => id === created.id))
    assert.deepEqual(await call('study-tasks'), [])
    await call('item.delete', { id: created.id })
    assert.ok((await call('trash')).some(({ id }) => id === created.id))
    await call('item.undelete', { id: created.id })
    const asset = await call('background?area=default')
    assert.equal(asset.type, 'image/webp')
    assert.ok(Buffer.from(asset.base64, 'base64').length > 0)
    const builtIn = await call('background?area=default&offset=0')
    assert.equal(builtIn.type, asset.type)
    assert.equal(builtIn.size, Buffer.from(asset.base64, 'base64').length)
    assert.ok(builtIn.base64.length < asset.base64.length)
    const localImage = Buffer.alloc(2 * 1024 * 1024 + 19)
    for (let index = 0; index < localImage.length; index++) localImage[index] = index % 251
    const savedImage = await call('background.set', { area: 'planning', forPreset: true, dataUrl: `data:image/png;base64,${localImage.toString('base64')}` })
    const route = savedImage.url.split('/').pop()
    const assetName = new URL(savedImage.url, 'http://fixture').searchParams.get('asset')
    assert.deepEqual(readFileSync(join(toolRoot, 'data', 'backgrounds', 'images', assetName)), localImage)
    const chunks = []
    for (let offset = 0; offset < localImage.length;) {
      const part = await call(`${route}&offset=${offset}`)
      assert.equal(part.offset, offset)
      assert.equal(part.size, localImage.length)
      assert.equal(part.type, 'image/png')
      const chunk = Buffer.from(part.base64, 'base64')
      assert.ok(chunk.length > 0 && part.base64.length < 64 * 1024)
      chunks.push(chunk)
      offset += chunk.length
    }
    assert.deepEqual(Buffer.concat(chunks), localImage)
    assert.equal((await call('local.status')).host, 'chatgpt')
    const background = await call('local.background')
    assert.equal(background.enabled, false)
    assert.equal(background.startOnLogin, false)
    assert.equal((await call('local.background', { enabled: false })).enabled, false)
    const dsh = openPlannerHost(activatePlanner, { host: 'dsh', localRoot: toolRoot, dshHome: toolHome })
    try {
      const snapshot = await dsh.request('snapshot')
      assert.ok(snapshot.data.items.some(({ id }) => id === created.id), 'DSH reads data created by ChatGPT')
      const updated = await dsh.request('item.update', { id: created.id, title: '交叉编辑' })
      assert.equal(updated.ok, true)
      assert.ok((await call('snapshot')).items.some(({ title }) => title === '交叉编辑'), 'ChatGPT reads the DSH edit')
      const notices = new DatabaseSync(join(toolRoot, 'data', 'data.db'))
      try {
        const insertNote = notices.prepare('INSERT INTO notifications(id,item_id,title,kind,created_at) VALUES (?,?,?,?,?)')
        const id = 'fixture-notification'
        insertNote.run(id, created.id, '任务提醒', 'long', new Date().toISOString())
        assert.ok((await call('notifications')).some((note) => note.id === id && note.inAppPending))
        assert.ok((await dsh.request('notifications')).data.some((note) => note.id === id && note.inAppPending))
        const [fromDsh, fromDesktop] = await Promise.all([
          dsh.request('notifications.ack', { ids: [id] }), call('notifications.ack', { ids: [id] }),
        ])
        assert.deepEqual([...fromDsh.data.claimed, ...fromDesktop.claimed], [id], 'one panel receives the reminder across both apps')
        assert.equal((await call('notifications')).some((note) => note.id === id), false)
        insertNote.run('queued-before-mute', created.id, '待处理提醒', 'long', new Date().toISOString())
        await call('settings.save', { patch: { panelNotify: false, notificationHost: 'dsh' } })
        assert.equal((await dsh.request('settings')).data.panelNotify, false)
        assert.equal((await dsh.request('settings')).data.notificationHost, 'dsh')
        assert.equal((await dsh.request('settings')).data.systemNotify, true)
        assert.equal((await dsh.request('notifications')).data.length, 0)
        await dsh.request('settings.save', { patch: { systemNotify: false, panelNotify: true } })
        assert.equal((await call('settings')).systemNotify, false)
        assert.equal((await call('settings')).panelNotify, true)
        assert.equal((await call('notifications')).length, 0, 'unmuting a channel does not replay old reminders')
        await call('settings.save', { patch: { systemNotify: true, notificationHost: 'auto' } })
        assert.equal(notices.prepare('SELECT SUM(1-host_notified) AS pending FROM notifications').get().pending, 0)
      } finally { notices.close() }
      const other = await call('item.add', { title: '并发任务' })
      const changes = await Promise.all([
        dsh.request('item.depends', { id: other.id, dependsOn: [created.id] }),
        call('item.depends', { id: created.id, dependsOn: [other.id] }).then(() => ({ ok: true }), () => ({ ok: false })),
      ])
      assert.equal(changes.filter(({ ok }) => ok).length, 1, 'concurrent cross-host mutations cannot commit a dependency cycle')
      const advice = await model('life_planner_advice_input')
      const { day } = JSON.parse(advice.content[0].text)
      const saved = await model('life_planner_advice_save', { day, text: '先处理当天最重要的一项任务。' })
      assert.equal(JSON.parse(saved.content[0].text).saved, true)
      assert.equal((await dsh.request('tip')).data.source, 'chatgpt')
      const adviceDb = new DatabaseSync(join(toolRoot, 'data', 'data.db'), { readOnly: true })
      try {
        const row = adviceDb.prepare('SELECT model_attempted FROM daily_tips WHERE day=?').get(day)
        assert.equal(row.model_attempted, 1, 'the other host does not automatically replace requested model advice')
      } finally { adviceDb.close() }
      const endpoint = Date.now() - 2000
      const span = { from: endpoint - 20000, to: endpoint }
      const measured = await call('habit.chatgpt', { action: 'measure', spans: [span] })
      assert.equal(measured.recordedSeconds, 20)
      const adjust = async (action, spans) => {
        const result = await model('life_planner_correct_study_time', { action, evidence: 'user', spans })
        return JSON.parse(result.content[0].text)
      }
      assert.equal((await adjust('add', [span])).recordedSeconds, 0, 'measured time and model correction do not count twice')
      assert.equal((await adjust('remove', [{ from: endpoint - 5000, to: endpoint }])).removedSeconds, 5)
      assert.equal((await call('habit.chatgpt', { action: 'measure', spans: [span] })).recordedSeconds, 0,
        'a delayed measurement does not re-add removed time')
      const habits = (await dsh.request('habits')).data
      assert.equal(habits.days.reduce((sum, row) => sum + row.seconds, 0), 15, 'DSH reads the corrected time in its normal habit totals')
      const profile = await dsh.request('study-profile.edit', { kind: 'longTerm', topic: '资料示例', summary: '合成学习观察', expectedRevision: 0 })
      assert.equal(profile.ok, true)
      assert.equal((await dsh.request('study-profile.permission', { consumer: 'dsh', kind: 'longTerm', enabled: true })).ok, true)
      const readProfile = async () => JSON.parse((await model('study_profile_read')).content[0].text)
      assert.deepEqual(await readProfile(), {}, 'model access flags are independent of on-device profile sync')
      assert.equal((await call('study-profile')).profiles.longTerm.entries[0].summary, '合成学习观察')
      await call('study-profile.permission', { consumer: 'chatgpt', kind: 'longTerm', enabled: true })
      assert.equal((await readProfile()).longTerm.entries[0].summary, '合成学习观察')
      const lessons = await model('study_task_list')
      assert.deepEqual(JSON.parse(lessons.content[0].text), { tasks: [] })
    } finally { dsh.close() }
  })
  await withDesktop(toolRoot, toolHome, async (client, call) => {
    assert.ok((await call('snapshot')).items.some(({ title }) => title === '交叉编辑'))
    const read = await client.callTool({ name: 'planner_overview', arguments: {},
      _meta: { 'openai/session': 'fixture-current-chat', 'openai/subject': 'fixture-user' } })
    assert.ok(!read.isError, 'chat permissions survive a server restart')
  })
  const standalone = join(testRoot, 'standalone')
  const absentDsh = join(testRoot, 'no-dsh-installation')
  const metadata = { 'openai/session': 'standalone-lesson', 'openai/subject': 'standalone-account' }
  await withDesktop(standalone, absentDsh, async (client, call) => {
    assert.deepEqual(await call('local.status'), { host: 'chatgpt', conflict: false, peerDetected: false, shared: false })
    assert.ok(!existsSync(absentDsh), 'standalone startup does not create or start DSH')
    assert.deepEqual(await call('external-studies'), [])
    assert.deepEqual(await call('external-study.samples'), {
      course: readFileSync(new URL('../../plugin/templates/external-agent.md', import.meta.url), 'utf8').trim(),
      group: readFileSync(new URL('../../plugin/templates/external-group-agent.md', import.meta.url), 'utf8').trim(),
    }, 'the standalone panel offers the same two bundled preset samples without a linked course')
    assert.deepEqual(await call('external-studies'), [], 'opening the samples leaves the external workspace list empty')
    const model = async (name, args = {}, expectError = false) => {
      const result = await client.callTool({ name, arguments: args, _meta: metadata })
      assert.equal(Boolean(result.isError), expectError, `${name}: ${result.content[0]?.text}`)
      return expectError ? null : JSON.parse(result.content[0].text)
    }
    const desktopTools = (await client.listTools()).tools
    const list = new Set(desktopTools.map(({ name }) => name))
    const sampleTool = desktopTools.find((tool) => tool.name === 'study_agents_md')
    assert.equal(sampleTool.annotations.readOnlyHint, true)
    assert.equal(sampleTool.annotations.destructiveHint, false)
    const management = ['study_group_candidates', 'study_group_create_course', 'study_group_add_course',
      'study_group_remove_course', 'study_group_delete_course']
    for (const name of management) {
      const definition = desktopTools.find((tool) => tool.name === name)
      assert.ok(definition.inputSchema.required.includes('groupId'), 'a desktop management tool always targets a named group')
      assert.equal(definition.annotations.destructiveHint, name === 'study_group_delete_course')
    }
    const coreSource = readFileSync(new URL('../../plugin/index.js', import.meta.url), 'utf8')
    const coreStudyTools = [...coreSource.matchAll(/name: '(study_[a-z_]+)'/g)].map((entry) => entry[1])
    assert.deepEqual(coreStudyTools.filter((name) => !list.has(name)),
      ['study_group_status', 'study_group_create', 'study_group_today', 'study_group_course'])
    for (const name of ['life_planner_study_groups', 'life_planner_create_study_group', 'life_planner_select_courses', 'life_planner_course_round']) {
      assert.ok(list.has(name), `ChatGPT has a corresponding group tool: ${name}`)
    }
    await model('life_planner_register_conversation')
    const [{ id }] = (await call('conversation.permissions')).chats
    await model('study_group_candidates', { groupId: 'unapproved' }, true)
    await model('study_agents_md', {}, true)
    await model('study_register_task', { title: 'Unapproved task' }, true)
    assert.deepEqual(await call('study-tasks'), [])
    await call('conversation.permissions', { id, scope: 'study', enabled: true })
    const builtIns = await call('external-study.samples')
    const example = await model('study_agents_md', { kind: 'group' })
    assert.equal(example.content, builtIns.group)
    assert.equal((await model('study_agents_md')).content, builtIns.course)
    assert.deepEqual(await model('study_agents_md', { kind: 'group', ifRevision: example.revision }),
      { kind: 'group', revision: example.revision, unchanged: true })
    await model('study_agents_md', { path: 'AGENTS.md' }, true)
    assert.deepEqual(await call('study-tasks'), [])
    assert.deepEqual(await call('external-studies'), [])
    const task = await model('study_register_task', { title: '独立学习样例', dailyNew: 1, dailyReview: 0 })
    const code = `
      import { DatabaseSync } from 'node:sqlite';
      const db = new DatabaseSync('learning/knowledge.db');
      db.exec("CREATE TABLE cards(id TEXT PRIMARY KEY, front TEXT, back TEXT, extra TEXT, proficiency INTEGER, learned INTEGER, updated_at TEXT);");
      db.prepare('INSERT INTO cards(id, front, back, extra, proficiency, learned) VALUES (?,?,?,?,?,?)').run('one','留存','保留','',4,0);
      db.close();
      console.log('fixture initialized');
    `
    await model('study_run_program', { taskId: task.id, code }, true)
    await call('conversation.permissions', { id, scope: 'study-program', enabled: true })
    const script = await model('study_run_program', { taskId: task.id, code })
    assert.equal(script.exitCode, 0, script.stderr || script.error)
    assert.match(script.stdout, /fixture initialized/)
    const sourcePath = join(testRoot, 'example.txt')
    writeFileSync(sourcePath, 'example text')
    const shelf = await model('study_shelf_add', { kind: 'file', path: sourcePath, title: '独立书架样例' })
    const material = await model('study_import_material', { taskId: task.id, shelfId: shelf.id })
    assert.equal((await model('study_read_file', { taskId: task.id, relative: material.relative })).content, 'example text')
    const pdfPath = join(testRoot, 'example.pdf')
    writeFileSync(pdfPath, samplePdf())
    const pdf = await model('study_shelf_add', { kind: 'file', path: pdfPath })
    const pdfFile = await model('study_import_material', { taskId: task.id, shelfId: pdf.id })
    if (process.env.LIFE_PLANNER_TEST_PDF === '1') {
      const extracted = await model('study_pdf_text', { taskId: task.id, relative: pdfFile.relative, numbered: true, fromPage: 1, toPage: 1 })
      assert.match(extracted.content, /Standalone PDF example/)
    }
    const question = (await model('study_next_questions', { taskId: task.id, count: 1 })).questions[0]
    assert.equal(question.prompt, '留存')
    assert.ok(!('answer' in question) && !('extra' in question))
    const attempt = { taskId: task.id, itemId: question.itemId, answerId: question.answerId }
    await model('study_answer', { ...attempt, action: 'confirm' })
    const submitted = await model('study_answer', { ...attempt, action: 'submit', response: 'test' })
    assert.ok(submitted.answer)
    await model('study_answer', { ...attempt, action: 'grade', verdict: 'correct' })
    assert.equal((await call('study-tasks')).find(({ id }) => id === task.id).doneToday, true)
    const group = await model('life_planner_create_study_group', { title: '独立分组' })
    assert.ok((await model('life_planner_study_groups')).some(({ id }) => id === group.id))
    const course = await model('study_group_create_course', { groupId: group.id, title: '交接样例', template: 'list',
      dailyNew: 1, dailyReview: 0, grading: 'strict' })
    const otherGroup = await model('life_planner_create_study_group', { title: 'Other fixture' })
    const member = { groupId: group.id, taskId: course.id, confirmTitle: course.title }
    await model('study_group_remove_course', { ...member, groupId: otherGroup.id }, true)
    assert.equal((await model('study_group_remove_course', member)).deleted, false)
    assert.ok((await model('study_group_candidates', { groupId: group.id })).tasks.some((item) => item.id === course.id))
    assert.equal((await model('study_group_add_course', member)).id, course.id)
    const temp = await model('study_group_create_course', { groupId: otherGroup.id, title: 'Future fixture', future: true })
    assert.ok(temp.scheduled)
    const toDelete = { groupId: otherGroup.id, taskId: temp.id, confirmTitle: temp.title, confirmDelete: true }
    await model('study_group_delete_course', { ...toDelete, confirmDelete: false }, true)
    assert.ok((await model('study_group_delete_course', toDelete)).filesPreserved)
    assert.ok(existsSync(temp.workspacePath))
    await model('life_planner_select_courses', { id: group.id, taskIds: [course.id] })
    const round = (operation, fields = {}) => model('life_planner_course_round',
      { groupId: group.id, taskId: course.id, operation, ...fields })
    const lease = await round('acquire')
    await round('add', { holder: lease.holder, payload: [
      { id: 'test1', prompt: 'fixture one', answer: 'first solution' },
      { id: 'test2', prompt: 'fixture two', answer: 'second solution' },
    ] })
    const quiz = await round('pick', { holder: lease.holder, payload: ['test1', 'test2'] })
    assert.equal(quiz.grading, 'strict')
    const answer = (holder, index, data) => round('answer', { holder, roundId: quiz.roundId, payload: [{
      answerId: quiz.questions[index].answerId, itemId: quiz.questions[index].itemId, ...data,
    }] })
    await answer(lease.holder, 0, { action: 'hint', hint: 'private clue', hintLevel: 2 })
    await round('release', { holder: lease.holder })
    const { holder } = await round('acquire')
    const resumed = await round('next', { holder, count: 1 })
    assert.equal(resumed.roundId, quiz.roundId)
    assert.equal(resumed.questions[0].hintLevel, 2)
    assert.doesNotMatch(JSON.stringify(resumed), /private clue/)
    for (const index of [0, 1]) {
      await answer(holder, index, { action: 'submit', response: 'response' })
      const report = await answer(holder, index, { action: 'grade', verdict: 'correct' })
      assert.equal(report.results[0].credited, index === 1)
      assert.equal(report.results[0].correct, index === 1)
      const current = (await model('life_planner_study_groups')).find(g => g.id === group.id)
      assert.equal(current.doneToday, index === 1)
      assert.equal(current.tasks[0].answeredNew, index)
    }
    await round('release', { holder })
    assert.equal((await call('habits')).practice.hinted, 1)
    assert.equal((await call('mistakes')).filter(m => m.taskId === course.id && m.hintLevel === 2).length, 1)
    await call('conversation.permissions', { id, scope: 'study-program', enabled: false })
    await model('study_run_program', { taskId: task.id, code: "console.log('revoked')" }, true)
    await call('conversation.permissions', { id, scope: 'study', enabled: false })
    await model('study_agents_md', { kind: 'group' }, true)
    await model('study_group_create_course', { groupId: group.id, title: 'After revocation' }, true)
    assert.equal((await call('study-groups')).find((entry) => entry.id === group.id).tasks.length, 1)
  }, { production: true })
  console.log('Desktop MCP panels, local storage, and isolated adoption tests passed.')
} finally { rmSync(testRoot, { recursive: true, force: true }) }
