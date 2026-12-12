import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { openPlannerHost } from '../src/planner-host.mjs'

// Separate module instances model the two desktop processes. All calls use
// disposable local storage, fake weather and an in-memory advice provider.
const root = mkdtempSync(join(process.env.LIFE_PLANNER_TEST_ROOT || tmpdir(), 'life-planner-scheduler-'))
const localRoot = join(root, 'desktop')
const dshHome = join(root, 'profile')
const open = async (host, name, llm, production = false) => {
  process.env.LIFE_PLANNER_DEV = production ? '0' : '1'
  const { activatePlanner } = await import(`../../plugin/index.js?fixture=${name}`)
  const services = {
    llm,
    agents: { get: (id) => id === 'fixture-study' ? { session: { id, preset: 'study-teach' } } : undefined },
    agentPresets: { presetForSession: (session) => session.preset },
  }
  return openPlannerHost((ctx, ...args) => activatePlanner({
    ...ctx, get: (key) => services[key],
  }, ...args), { host, localRoot, dshHome })
}
const call = async (host, method, body) => {
  const result = await host.request(method, body)
  assert.ok(result.ok, result.error)
  return result.data
}
const waitFor = async (predicate) => {
  for (let i = 0; i < 120; i++) {
    if (await predicate()) return
    await delay(10)
  }
  assert.fail('the simulated refresh did not settle')
}
const originalFetch = globalThis.fetch
const originalDev = process.env.LIFE_PLANNER_DEV
let forecasts = 0
let resumeWeather
let resumeAdvice
let calls = 0
const weatherGate = new Promise((resolve) => { resumeWeather = resolve })
const adviceGate = new Promise((resolve) => { resumeAdvice = resolve })
globalThis.fetch = async (input) => {
  const url = new URL(input)
  if (url.hostname === 'geocoding-api.open-meteo.com') {
    return Response.json({ results: [{ latitude: 30, longitude: 120, country_code: 'CN' }] })
  }
  if (url.hostname === 'api.open-meteo.com') {
    const attempt = ++forecasts
    if (attempt === 1) await weatherGate
    const time = ['start_date', 'end_date'].map((key) => url.searchParams.get(key))
    return Response.json({ daily: { time, weather_code: [1, 2], temperature_2m_min: [5, 6], temperature_2m_max: [10 + attempt, 16] } })
  }
  if (url.hostname === 'timor.tech') return Response.json({ code: 0, type: { type: 0, name: '工作日' } })
  throw new Error('The fixture does not use online services')
}
let desktop, dsh, automatic, peer
try {
  desktop = await open('chatgpt', 'first')
  await call(desktop, 'settings.save', { calendarAutoRefresh: false, dailyAdvice: false, adviceRegion: '甲地' })
  await waitFor(() => forecasts === 1)
  dsh = await open('dsh', 'second')
  assert.ok((await call(dsh, 'calendar.refresh', {})).updating)
  await delay(20)
  assert.equal(forecasts, 1, 'refreshing the same location joins an existing weather request')
  await call(dsh, 'settings.save', { adviceRegion: '乙地' })
  await waitFor(async () => !(await call(desktop, 'calendar.context')).updating)
  resumeWeather()
  await delay(40)
  for (const host of [desktop, dsh]) {
    const data = await call(host, 'calendar.context')
    assert.equal(data.region, '乙地')
    assert.equal(data.weather.maxC, 12, 'a slow response from the other app cannot roll back the selected city')
  }
  const backups = readdirSync(join(localRoot, 'data', 'backups')).filter((name) => name.endsWith('.db'))
  assert.equal(backups.length, 1, 'closely spaced local hosts share one automatic backup')
  await call(desktop, 'settings.save', { dailyAdvice: true })
  const provider = {
    listProviders: () => ['deepseek-official'],
    async *stream() {
      calls++
      await adviceGate
      yield { type: 'text-delta', delta: '较早的自动建议' }
    },
  }
  // ChatGPT already owns the general timer. No tasks exist during these
  // production-mode provider checks, so an OS notification cannot be raised.
  automatic = await open('dsh', 'auto', provider, true)
  peer = await open('dsh', 'restarted', provider, true)
  await waitFor(() => calls > 0)
  assert.equal(calls, 1, 'one automatic model request is allowed per shared study day')
  const { day } = await call(desktop, 'tip')
  await call(desktop, 'tip.chatgpt-save', { day, text: '手动确认的建议' })
  resumeAdvice()
  await delay(40)
  assert.equal((await call(dsh, 'tip')).text, '手动确认的建议', 'late AI replies preserve the newer manual suggestion')
  automatic.close()
  peer.close()
  const period = '08:00-16:00'
  await call(desktop, 'settings.save', {
    weekdayWindows: period, weekendWindows: period, notifyGapMinutes: 10, maxRemindersPerWindow: 2,
  })
  const at = (minute) => new Date(2032, 4, 10, 10, minute).toISOString()
  for (const name of ['first', 'second', 'third']) {
    await call(dsh, 'item.add', { title: name, dueAt: at(0) })
  }
  const scan = (host, minute) => call(host, 'dev.scan', { at: at(minute) })
  await scan(desktop, 1)
  await scan(dsh, 2)
  assert.equal((await call(dsh, 'notifications')).length, 1, 'handover preserves the minimum gap')
  await scan(dsh, 15)
  await scan(desktop, 30)
  assert.equal((await call(desktop, 'notifications')).length, 2, 'both apps share one reminder cap')
  const end = Date.now() - 2000
  const interval = (older, newer) => [{ from: end - older * 1000, to: end - newer * 1000 }]
  const dshMeasure = (spans) => call(dsh, 'habit.beat', { sessionId: 'fixture-study', spans })
  const desktopMeasure = (action, spans) => call(desktop, 'habit.chatgpt', { action, spans })
  await dshMeasure(interval(40, 20))
  await desktopMeasure('measure', interval(30, 10))
  await dshMeasure(interval(20, 15))
  const summary = () => call(dsh, 'habits')
  const total = async () => (await summary()).days.reduce((n, day) => n + day.seconds, 0)
  const details = (await summary()).sessions
  assert.equal(details.find((row) => row.title === 'ChatGPT').seconds, 20)
  assert.equal(details.find((row) => row.id === 'fixture-study').seconds, 25)
  assert.equal(await total(), 30, 'overlapping DSH and ChatGPT time enters daily totals just once in either order')
  await desktopMeasure('remove', interval(26, 12))
  assert.equal(await total(), 27, 'a correction preserves DSH time and only removes the three seconds that GPT uniquely measured')
  assert.equal((await summary()).hours.reduce((n, hour) => n + hour.seconds, 0), 27)
  const { days } = await call(desktop, 'study-time')
  if ((await summary()).days.every((row) => days.some((day) => row.day === day.day))) {
    assert.equal(days.reduce((n, day) => n + day.actualSeconds, 0), 27, 'the timetable uses the same union')
  }
  const oldBackup = await call(desktop, 'export')
  assert.ok(oldBackup.tables.study_activity_overlap.length)
  delete oldBackup.tables.study_activity_overlap
  await call(dsh, 'import', { payload: oldBackup })
  assert.equal(await total(), 27, 'an older backup can still be read without losing local overlap corrections')
  console.log('Shared calendar, backup, daily advice, reminder gap and cap, and study time passed.')
} finally {
  resumeWeather()
  resumeAdvice()
  for (const host of [automatic, peer, dsh, desktop]) host?.close()
  globalThis.fetch = originalFetch
  if (originalDev === undefined) delete process.env.LIFE_PLANNER_DEV
  else process.env.LIFE_PLANNER_DEV = originalDev
  rmSync(root, { recursive: true, force: true })
}
