import { demoStorage } from '@/demoStorage'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { automationRule, nextAutomationRun, validateAutomationTiming } from '@/automationSchedule'
import { usePersonalAutomationsStore } from '@/stores/personalAutomations'
import { usePlatformStore } from '@/stores/platform'

const after = new Date('2026-12-07T03:00:00Z')
const base = { frequency: 'daily' as const, startAt: '2026-12-01T18:00', timeZone: 'Asia/Shanghai' }
assert.equal(nextAutomationRun(base, after)?.toISOString(), '2026-12-07T10:00:00.000Z')
assert.equal(
  nextAutomationRun({ ...base, timeZone: 'America/New_York' }, after)?.toISOString(),
  '2026-12-07T23:00:00.000Z',
)
assert.equal(
  nextAutomationRun({ ...base, frequency: 'monthly', monthDay: 31 }, new Date('2027-02-01T00:00:00Z'))?.toISOString(),
  '2027-02-28T10:00:00.000Z',
)
assert.equal(
  nextAutomationRun({ ...base, frequency: 'weekdays' }, new Date('2026-12-11T11:00:00Z'))?.toISOString(),
  '2026-12-14T10:00:00.000Z',
)
assert.equal(
  nextAutomationRun({ ...base, frequency: 'weekly', weekdays: [1, 3, 5] }, after)?.toISOString(),
  '2026-12-07T10:00:00.000Z',
)
assert.equal(
  nextAutomationRun({ ...base, frequency: 'custom', customRule: '0 9 * * 1-5' }, after)?.toISOString(),
  '2026-12-08T01:00:00.000Z',
)
assert.equal(
  nextAutomationRun({ ...base, frequency: 'custom', customRule: automationRule(base) }, after)?.toISOString(),
  '2026-12-07T10:00:00.000Z',
)
assert(validateAutomationTiming({ ...base, frequency: 'custom', customRule: '' }))
assert(validateAutomationTiming({ ...base, startAt: '2027-02-30T09:00' }))
assert(validateAutomationTiming({ ...base, frequency: 'weekly', weekdays: [] }))
assert(validateAutomationTiming({ ...base, timeZone: 'invalid-zone' }))

demoStorage.set('ai-worker-personal-automations-samples-20261207', '1')
demoStorage.set('ai-worker-platform-prototype-v2', '')
demoStorage.set(
  'ai-worker-personal-automations-v1',
  JSON.stringify([
    {
      id: 'legacy-task',
      userId: 'lin',
      name: '历史自动化',
      instruction: '整理项目资料',
      frequency: 'daily',
      startAt: '2026-11-01T09:00',
      status: 'active',
      runs: [{ id: 'old-run', ranAt: '2026-11-02T01:00:00Z' }],
    },
  ]),
)
setActivePinia(createPinia())
const platform = usePlatformStore()
platform.setCurrentUser('lin')
const store = usePersonalAutomationsStore()
assert.equal(store.tasks.length, 1)
assert.equal(
  store.tasks[0]!.runs[0]!.instruction,
  undefined,
  'Old history must not claim the current instruction was delivered',
)
const draft = { ...base, name: '每日报告', instruction: '汇总项目进展' }
const task = store.save(draft)!
assert(task)
const updated = store.save({ ...draft, name: '更新名称' }, task.id, task.updatedAt)!
assert(updated)
assert(!store.save({ ...draft, name: '过期修改' }, task.id, 'outdated'))
assert.equal(task.name, '更新名称')
store.setPaused(task.id, true)
assert.equal(task.status, 'paused')
store.setPaused(task.id, false)
assert.equal(task.status, 'active')
const running = store.runNow(task.id)
assert(store.runningIds.includes(task.id))
assert.equal(await store.runNow(task.id), undefined, 'The same task cannot be delivered twice concurrently')
const first = await running
assert.equal(first?.outcome, 'simulated')
assert.equal(first?.instruction, '汇总项目进展')
assert(first.sessionId)
assert.equal(task.sessionId, first.sessionId)
assert(platform.personalConversations.some((item) => item.id === first.sessionId))
assert.equal(
  (await store.runNow(task.id))?.sessionId,
  first.sessionId,
  'A reusable destination keeps the same conversation',
)
assert(platform.setConversationArchived(first.sessionId, true))
assert.equal((await store.runNow(task.id))?.outcome, 'failed')
assert(task.runs[0]!.error?.includes('归档'))
assert.equal(task.runs[1]!.instruction, '汇总项目进展')
platform.setCurrentUser('song')
assert.equal(store.tasks.length, 0)
assert.equal(await store.runNow(task.id), undefined)
platform.setCurrentUser('lin')
store.remove(task.id)
assert(
  platform.personalConversations.some((item) => item.id === first.sessionId),
  'Deleting a task preserves delivered conversations',
)
assert.equal(store.tasks.length, 1)
console.log(
  'Personal automation checks passed: zoned recurrence, monthly fallback, custom rules, legacy history, stale edits, account isolation, reusable delivery, busy protection and archived destinations.',
)

const ended = store.tasks.find((item) => item.id === 'legacy-task')!
store.remove(ended.id)
demoStorage.set(
  'ai-worker-personal-automations-v1',
  JSON.stringify([
    {
      id: 'old-once',
      userId: 'lin',
      name: '已结束',
      instruction: '保留历史',
      frequency: 'once',
      startAt: '2020-01-01T09:00',
      status: 'ended',
      runs: [],
    },
  ]),
)
setActivePinia(createPinia())
const reloadedPlatform = usePlatformStore()
reloadedPlatform.setCurrentUser('lin')
const reloaded = usePersonalAutomationsStore()
const oldOnce = reloaded.tasks[0]!
assert(reloaded.save({ ...oldOnce, name: '修改历史名称' }, oldOnce.id, oldOnce.updatedAt))
assert.equal(oldOnce.status, 'ended')
assert(reloaded.save({ ...oldOnce, startAt: '2099-01-01T09:00' }, oldOnce.id, oldOnce.updatedAt))
assert.equal(oldOnce.status, 'active', 'An ended task with a new timing is rearmed')

demoStorage.set('ai-worker-personal-automations-samples-20261207', '')
demoStorage.set(
  'ai-worker-personal-automations-v1',
  JSON.stringify([
    { ...oldOnce, id: 'custom-task', name: '本人创建的任务', runs: [] },
    { ...oldOnce, id: 'automation-demo-morning-priorities', name: '本人修改过的示例', runs: [] },
  ]),
)
setActivePinia(createPinia())
const upgradedPlatform = usePlatformStore()
upgradedPlatform.setCurrentUser('lin')
const upgraded = usePersonalAutomationsStore()
assert.equal(upgraded.tasks.find((item) => item.id === 'custom-task')?.name, '本人创建的任务')
assert.equal(upgraded.tasks.find((item) => item.id === 'automation-demo-morning-priorities')?.name, '本人修改过的示例')
assert(upgraded.tasks.some((item) => item.frequency === 'monthly'))
assert(upgraded.tasks.some((item) => item.runs.some((run) => run.outcome === 'failed' && run.error)))
assert(upgraded.tasks.some((item) => item.instruction.length > 90))
upgradedPlatform.setCurrentUser('zhou')
assert.equal(upgraded.tasks.length, 4)
upgradedPlatform.setCurrentUser('song')
assert.equal(upgraded.tasks.length, 4)
upgradedPlatform.setCurrentUser('lin')
upgraded.remove('automation-demo-meeting-actions')
const upgradedCount = upgraded.tasks.length
setActivePinia(createPinia())
const restoredPlatform = usePlatformStore()
restoredPlatform.setCurrentUser('lin')
const restored = usePersonalAutomationsStore()
assert.equal(restored.tasks.length, upgradedCount)
assert(
  !restored.tasks.some((item) => item.id === 'automation-demo-meeting-actions'),
  'Recreating the store within a demo must preserve deletions',
)
console.log(
  'Automation sample upgrade checks passed: new samples, per-account data, edits and deletions within a demo.',
)
