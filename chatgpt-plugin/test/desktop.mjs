import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { buildPortableClient } from '../../plugin/build-client.mjs'
import { registerLocalInstallation } from '../../plugin/src/host/local-installations.mjs'
import { openPlannerHost } from '../src/planner-host.mjs'

const testRoot = mkdtempSync(join(process.env.LIFE_PLANNER_TEST_ROOT || tmpdir(), 'life-planner-desktop-'))
const install = (host, root, dshHome) => registerLocalInstallation({ host, root, dshHome })

async function withDesktop(root, dshHome, body) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('../dist/server.mjs', import.meta.url))],
    env: { ...process.env, LIFE_PLANNER_LOCAL_ROOT: root, DSH_HOME: dshHome, LIFE_PLANNER_DEV: '1' },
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

try {
  const viewModule = await import(`data:text/javascript;base64,${Buffer.from(buildPortableClient()).toString('base64')}`)
  const views = viewModule.createPlannerPanels(React, { api: async () => null })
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
    const created = await call('item.add', { title: '模版任务', priority: 7 })
    assert.ok((await call('snapshot')).items.some(({ id }) => id === created.id))
    assert.deepEqual(await call('study-tasks'), [])
    await call('item.delete', { id: created.id })
    assert.ok((await call('trash')).some(({ id }) => id === created.id))
    await call('item.undelete', { id: created.id })
    const asset = await call('background?area=default')
    assert.equal(asset.type, 'image/webp')
    assert.ok(Buffer.from(asset.base64, 'base64').length > 0)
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
      const other = await call('item.add', { title: '并发任务' })
      const changes = await Promise.all([
        dsh.request('item.depends', { id: other.id, dependsOn: [created.id] }),
        call('item.depends', { id: created.id, dependsOn: [other.id] }).then(() => ({ ok: true }), () => ({ ok: false })),
      ])
      assert.equal(changes.filter(({ ok }) => ok).length, 1, 'concurrent cross-host mutations cannot commit a dependency cycle')
      const advice = await client.callTool({ name: 'life_planner_advice_input', arguments: {} })
      const { day } = JSON.parse(advice.content[0].text)
      const saved = await client.callTool({ name: 'life_planner_advice_save', arguments: { day, text: '先处理当天最重要的一项任务。' } })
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
        const result = await client.callTool({ name: 'life_planner_correct_study_time', arguments: { action, evidence: 'user', spans } })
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
      const readProfile = async () => JSON.parse((await client.callTool({ name: 'study_profile_read', arguments: {} })).content[0].text)
      assert.deepEqual(await readProfile(), {}, 'model access flags are independent of on-device profile sync')
      assert.equal((await call('study-profile')).profiles.longTerm.entries[0].summary, '合成学习观察')
      await call('study-profile.permission', { consumer: 'chatgpt', kind: 'longTerm', enabled: true })
      assert.equal((await readProfile()).longTerm.entries[0].summary, '合成学习观察')
      const lessons = await client.callTool({ name: 'study_task_list', arguments: {} })
      assert.deepEqual(JSON.parse(lessons.content[0].text), { tasks: [] })
    } finally { dsh.close() }
  })
  await withDesktop(toolRoot, toolHome, async (_client, call) => {
    assert.ok((await call('snapshot')).items.some(({ title }) => title === '交叉编辑'))
  })
  console.log('Desktop MCP panels, local storage, and isolated adoption tests passed.')
} finally { rmSync(testRoot, { recursive: true, force: true }) }
