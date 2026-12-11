import { randomUUID } from 'node:crypto'

export const PROFILE_KINDS = ['longTerm', 'recent']
export const PROFILE_TOOLS = ['study_profile_read', 'study_profile_update']

export class StudyProfileInputError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

const isKind = (kind) => PROFILE_KINDS.includes(kind)
const blank = () => ({ revision: 0, entries: [] })
const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : ''
const keyOf = (value) => value.normalize('NFKC').toLowerCase()

export function createStudyProfile(db, write, { validDate, dayKey }) {
  db.exec(`CREATE TABLE IF NOT EXISTS study_profile (
    id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL
  )`)
  const read = db.prepare('SELECT data FROM study_profile WHERE id=1')
  const save = db.prepare(`INSERT INTO study_profile VALUES (1,?)
    ON CONFLICT(id) DO UPDATE SET data=excluded.data`)
  const state = () => JSON.parse(read.get()?.data || 'null') || {
    profiles: { longTerm: blank(), recent: blank() }, permissions: {}, pending: [], recentRequests: [],
  }
  const kindOf = (kind) => {
    if (!isKind(kind)) throw new StudyProfileInputError('请选择长期画像或近期画像。')
    return kind
  }

  function change(operation) {
    return write(() => {
      const data = state()
      const result = operation(data)
      save.run(JSON.stringify(data))
      return result
    })
  }

  function entryFrom(input, owner, now) {
    const topic = text(input.topic, 64).replace(/\s+/g, ' ')
    const summary = text(input.summary, 500)
    const evidence = text(input.evidence, 500)
    const observedOn = input.observedOn || (owner ? dayKey(now) : '')
    const basis = input.basis || (owner ? 'self' : '')
    if (!topic || !summary) throw new StudyProfileInputError('请填写主题和画像内容。')
    if (!validDate(observedOn) || observedOn > dayKey(now)) throw new StudyProfileInputError('请填写有效的观察日期。')
    if (!['self', 'observed'].includes(basis) || (!owner && !evidence)) {
      throw new StudyProfileInputError('请区分用户自述与学习观察，并提供简短依据。')
    }
    return { topic, summary, evidence, observedOn, basis, needsConfirmation: input.needsConfirmation === true }
  }

  function latest(data, kind, expectedRevision) {
    const profile = data.profiles[kindOf(kind)]
    if (profile.revision !== expectedRevision) throw new StudyProfileInputError('画像已更新，请刷新后核对最新内容。', 409)
    return profile
  }

  function put(profile, entry, source, now, previousTopic = entry.topic) {
    const previous = keyOf(previousTopic)
    const index = profile.entries.findIndex(({ topic }) => keyOf(topic) === previous)
    const prior = profile.entries[index]
    const fromStudyMode = ['dsh', 'chatgpt'].includes(source.kind)
    if (fromStudyMode && prior?.reviewed) throw new StudyProfileInputError('这项画像已由用户确认，请保留用户的更正。', 409)
    if (fromStudyMode && prior && entry.observedOn < prior.observedOn) throw new StudyProfileInputError('请保留日期更新的画像。', 409)
    const duplicate = profile.entries.some(({ topic }, i) => i !== index && keyOf(topic) === keyOf(entry.topic))
    if (duplicate) throw new StudyProfileInputError('已有同名画像主题。', 409)
    const updated = { ...entry, source, updatedAt: now.toISOString(), reviewed: !fromStudyMode }
    if (index >= 0) profile.entries[index] = updated
    else {
      if (profile.entries.length >= 60) throw new StudyProfileInputError('此类画像已达到 60 条，请先整理已有记录。')
      profile.entries.push(updated)
    }
    profile.revision += 1
    return updated
  }

  const publicProfile = ({ revision, entries }) => ({ revision, entries: entries.map(({ topic, summary, observedOn, basis, updatedAt, needsConfirmation }) =>
    ({ topic, summary, observedOn, basis, updatedAt, needsConfirmation })) })
  const permission = (data, consumer, kind) => data.permissions[consumer]?.[kind] === true

  return {
    view() {
      const { profiles, permissions, pending } = state()
      return { profiles, permissions, pending: pending.map(({ workspaceId, ...proposal }) => proposal) }
    },
    setPermission({ consumer, kind, enabled }) {
      if (!['dsh', 'chatgpt', 'advice'].includes(consumer) || typeof enabled !== 'boolean') throw new StudyProfileInputError('画像授权无效。')
      return change((data) => {
        data.permissions[consumer] = { ...data.permissions[consumer], [kindOf(kind)]: enabled }
      })
    },
    readFor(consumer, allowed) {
      const data = state()
      const kinds = PROFILE_KINDS.filter((kind) => allowed ? allowed.includes(kind) : permission(data, consumer, kind))
      return Object.fromEntries(kinds.map((kind) => [kind, publicProfile(data.profiles[kind])]))
    },
    edit(input, source = { kind: 'user' }, now = new Date()) {
      return change((data) => {
        const { kind, expectedRevision, previousTopic } = input
        const fromStudyMode = ['dsh', 'chatgpt'].includes(source.kind)
        if (fromStudyMode && !permission(data, source.kind, kind)) throw new StudyProfileInputError('请先授权本学习模式维护此类画像。', 403)
        const profile = latest(data, kind, expectedRevision)
        const record = entryFrom(input, source.kind === 'user', now)
        return put(profile, record, source, now, fromStudyMode ? record.topic : text(previousTopic, 64) || record.topic)
      })
    },
    remove({ kind, topic, expectedRevision, confirm }) {
      return change((data) => {
        if (confirm !== true) throw new StudyProfileInputError('请先确认清除操作。')
        const profile = latest(data, kind, expectedRevision)
        if (typeof topic === 'string' && topic) {
          const key = keyOf(topic)
          profile.entries = profile.entries.filter((entry) => keyOf(entry.topic) !== key)
          data.pending = data.pending.filter((item) => item.kind !== kind || keyOf(item.entry.topic) !== key)
        } else {
          profile.entries = []
          data.pending = data.pending.filter((item) => item.kind !== kind)
        }
        profile.revision += 1
      })
    },
    propose(input, folder, requestId, now = new Date()) {
      return change((data) => {
        const kind = kindOf(input.kind)
        const existing = requestId && data.recentRequests.find((request) => request.requestId === requestId && request.workspaceId === folder.id)
        if (existing) return { id: existing.id, submitted: true }
        if (data.pending.length >= 60) throw new StudyProfileInputError('待确认的画像建议已满，请先在习惯页处理。')
        const entry = entryFrom(input, false, now)
        const id = randomUUID()
        data.pending.push({ id, kind, entry, at: now.toISOString(), workspaceId: folder.id,
          source: { kind: 'external', title: text(folder.title || folder.taskTitle, 80) } })
        if (requestId) data.recentRequests = [...data.recentRequests.slice(-119), { requestId, id, workspaceId: folder.id }]
        return { id, submitted: true }
      })
    },
    discardWorkspace(workspaceId, kind) {
      const pending = state().pending
      if (!pending.some((item) => item.workspaceId === workspaceId && (!kind || item.kind === kind))) return
      change((data) => {
        data.pending = data.pending.filter((item) => item.workspaceId !== workspaceId || (kind && item.kind !== kind))
      })
    },
    review(input, now = new Date()) {
      return change((data) => {
        const item = data.pending.find((proposal) => proposal.id === input.id)
        if (!item) throw new StudyProfileInputError('建议已处理，请刷新列表。', 409)
        if (!['accept', 'reject'].includes(input.action)) throw new StudyProfileInputError('请选择接受或拒绝。')
        if (input.action === 'accept') {
          const profile = latest(data, item.kind, input.expectedRevision)
          const entry = entryFrom({ ...item.entry, ...(input.entry || {}) }, true, now)
          put(profile, entry, item.source, now, item.entry.topic)
        }
        data.pending = data.pending.filter((proposal) => proposal.id !== item.id)
      })
    },
  }
}
