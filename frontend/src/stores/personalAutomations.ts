import { demoStorage } from '@/demoStorage'
import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { makeId, nowIso, usePlatformStore } from './platform'
import {
  automationFrequencies,
  automationRule,
  validateAutomationTiming,
  type AutomationTiming,
} from '@/automationSchedule'
import { makePersonalAutomationSamples } from './personalAutomationSample'
import type { WorkspaceDirectory } from '@/workspaceDirectory'
export type { AutomationFrequency } from '@/automationSchedule'

const frequencies = Object.keys(automationFrequencies)

export type AutomationStatus = 'active' | 'paused' | 'ended'

export interface AutomationDraft extends AutomationTiming {
  name: string
  instruction: string
  target?: 'new_once' | 'new_each' | 'session'
  sessionId?: string
  assistantId?: string
  directory?: WorkspaceDirectory
}

export interface PersonalAutomation extends AutomationDraft {
  id: string
  status: AutomationStatus
  runs: AutomationRun[]
  updatedAt?: string
}

export interface AutomationRun {
  id: string
  ranAt: string
  instruction?: string
  sessionId?: string
  outcome?: 'simulated' | 'failed'
  error?: string
}

interface OwnedAutomation extends PersonalAutomation {
  userId: string
}

const storageKey = 'ai-worker-personal-automations-v1'
const sampleUpgradeKey = 'ai-worker-personal-automations-samples-20261207'

function localDateTime(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

function sampleTasks(): OwnedAutomation[] {
  const scheduled = (days: number, hour: number) => {
    const date = new Date()
    date.setDate(date.getDate() + days)
    date.setHours(hour, 0, 0, 0)
    return date
  }
  return [
    {
      id: 'automation-daily-summary',
      userId: 'lin',
      name: '每日工作摘要',
      instruction: '整理今天的工作进展，列出完成事项、待跟进问题和下一步行动。',
      frequency: 'daily',
      startAt: localDateTime(scheduled(-3, 18)),
      status: 'active',
      runs: [{ id: 'run-daily-summary', ranAt: scheduled(-1, 18).toISOString() }],
    },
    {
      id: 'automation-weekly-report',
      userId: 'lin',
      name: '整理每周项目进展',
      instruction: '把本周项目资料整理成周报初稿，按进展、风险和下一步分组。',
      frequency: 'weekly',
      startAt: localDateTime(scheduled(2, 16)),
      status: 'active',
      runs: [],
    },
    {
      id: 'automation-materials',
      userId: 'lin',
      name: '检查项目资料',
      instruction: '按交付清单汇总缺失和待更新的文件。',
      frequency: 'weekly',
      startAt: localDateTime(scheduled(3, 10)),
      status: 'paused',
      runs: [],
    },
    {
      id: 'automation-review-reminder',
      userId: 'lin',
      name: '交付评审准备提醒',
      instruction: '提醒确认评审资料和参会名单。',
      frequency: 'once',
      startAt: localDateTime(scheduled(-1, 10)),
      status: 'ended',
      runs: [{ id: 'run-review-reminder', ranAt: scheduled(-1, 10).toISOString() }],
    },
    ...makePersonalAutomationSamples(),
  ]
}

function readTasks(): OwnedAutomation[] | undefined {
  try {
    const saved = demoStorage.get(storageKey)
    const records: unknown = JSON.parse(saved ?? 'null')
    if (Array.isArray(records)) {
      return records.filter(
        (record) =>
          record &&
          typeof record.id === 'string' &&
          typeof record.userId === 'string' &&
          typeof record.name === 'string' &&
          typeof record.instruction === 'string' &&
          frequencies.includes(record.frequency) &&
          ['active', 'paused', 'ended'].includes(record.status) &&
          typeof record.startAt === 'string' &&
          Number.isFinite(Date.parse(record.startAt)) &&
          Array.isArray(record.runs) &&
          record.runs.every(
            (run: unknown) =>
              run !== null &&
              typeof run === 'object' &&
              'id' in run &&
              typeof run.id === 'string' &&
              'ranAt' in run &&
              typeof run.ranAt === 'string' &&
              Number.isFinite(Date.parse(run.ranAt)),
          ),
      )
    }
  } catch {
    // Demo tasks remain available if storage cannot be read.
  }
  return undefined
}

function loadTasks(): OwnedAutomation[] {
  const stored = readTasks()
  if (demoStorage.get(sampleUpgradeKey) === '1') return stored ?? sampleTasks()
  const existingIds = new Set(stored?.map((task) => task.id))
  const tasks = stored
    ? [...stored, ...makePersonalAutomationSamples().filter((task) => !existingIds.has(task.id))]
    : sampleTasks()
  try {
    demoStorage.set(storageKey, JSON.stringify(tasks))
    demoStorage.set(sampleUpgradeKey, '1')
  } catch {
    // Keep samples in memory and retry the upgrade on the next visit.
  }
  return tasks
}

export const usePersonalAutomationsStore = defineStore('personal-automations', () => {
  const platform = usePlatformStore()
  const records = ref(loadTasks())
  const runningIds = ref<string[]>([])
  const tasks = computed(() => records.value.filter((task) => task.userId === platform.currentUser.id))

  function persist() {
    try {
      demoStorage.set(storageKey, JSON.stringify(records.value))
    } catch {
      // Keep the current task state if the snapshot cannot be saved.
    }
  }

  function findTask(id: string) {
    return tasks.value.find((task) => task.id === id)
  }

  function save(draft: AutomationDraft, id?: string, expectedUpdatedAt?: string): PersonalAutomation | undefined {
    const name = draft.name.trim()
    const instruction = draft.instruction.trim()
    const weekdays = draft.weekdays ?? [new Date(draft.startAt.slice(0, 10) + 'T00:00:00Z').getUTCDay()]
    const assistantId = platform.resolveAssistantId(draft.assistantId ?? 'default')
    const values = { ...draft, name, instruction, weekdays, assistantId }
    const existing = id === undefined ? undefined : findTask(id)
    if (
      !name ||
      name.length > 120 ||
      !instruction ||
      instruction.length > 2000 ||
      validateAutomationTiming(values, !!existing && automationRule(existing) === automationRule(values)) ||
      (id !== undefined && (!existing || runningIds.value.includes(id))) ||
      existing?.updatedAt !== expectedUpdatedAt
    )
      return
    const target = draft.target ?? 'new_once'
    if (target === 'session') {
      const conversation = platform.personalConversations.find((item) => item.id === draft.sessionId)
      if (!conversation || conversation.archived || platform.conversationDirectoryIssue(conversation.directory)) return
      values.directory = conversation.directory ?? {}
      values.assistantId = conversation.assistantId
    } else if (
      !platform.visibleAssistants.some((item) => item.id === assistantId) ||
      !platform.resolveConversationDirectory(draft.directory)
    )
      return
    const changedRule = !existing || automationRule(existing) !== automationRule(values)
    const configuration = { ...values, target, updatedAt: nowIso() }
    if (existing) {
      const targetChanged =
        (existing.target ?? 'new_once') !== target ||
        platform.resolveAssistantId(existing.assistantId ?? 'default') !== assistantId ||
        JSON.stringify(existing.directory ?? {}) !== JSON.stringify(draft.directory ?? {})
      Object.assign(existing, configuration)
      if (existing.status === 'ended' && changedRule) existing.status = 'active'
      if (targetChanged) existing.sessionId = target === 'session' ? draft.sessionId : undefined
      persist()
      return existing
    }
    const task: OwnedAutomation = {
      ...configuration,
      id: makeId('automation'),
      userId: platform.currentUser.id,
      status: 'active',
      runs: [],
    }
    records.value.unshift(task)
    persist()
    return task
  }

  function setPaused(id: string, paused: boolean) {
    const task = findTask(id)
    const status = paused ? 'paused' : 'active'
    if (!task || task.status === 'ended' || task.status === status || runningIds.value.includes(id)) return
    task.status = status
    task.updatedAt = nowIso()
    persist()
  }

  async function runNow(id: string) {
    const task = findTask(id)
    if (!task || task.status === 'ended' || runningIds.value.includes(id)) return
    const run: AutomationRun = { id: makeId('automation-run'), ranAt: nowIso(), instruction: task.instruction }
    runningIds.value.push(id)
    try {
      const target = task.target ?? 'new_once'
      let sessionId = target === 'new_each' ? undefined : task.sessionId
      if (sessionId) {
        const conversation = platform.personalConversations.find((item) => item.id === sessionId)
        if (!conversation || conversation.archived) throw new Error('关联会话已归档或不可访问，请更换执行位置。')
        const issue = platform.conversationDirectoryIssue(conversation.directory)
        if (issue) throw new Error(issue)
        if (conversation.messages.some((message) => message.execution?.state === 'pending'))
          throw new Error('关联会话正在执行，请稍后再试。')
      } else if (target === 'session') {
        throw new Error('关联会话不可访问，请更换执行位置。')
      } else {
        const issue = platform.conversationDirectoryIssue(task.directory)
        if (issue) throw new Error(issue)
        sessionId = platform.createConversation(task.assistantId ?? 'default', task.name, task.directory)
        if (!sessionId) throw new Error('助理或工作目录不可用，请检查执行配置和权限。')
        task.sessionId = sessionId
        persist()
      }
      run.sessionId = sessionId
      const conversation = platform.personalConversations.find((item) => item.id === sessionId)!
      const previousLength = conversation.messages.length
      await platform.sendConversationMessage(sessionId, task.instruction)
      if (conversation.messages.length === previousLength) throw new Error('关联会话暂不可接收任务，请稍后再试。')
      run.outcome = 'simulated'
    } catch (error) {
      run.outcome = 'failed'
      run.error = error instanceof Error ? error.message : '模拟投递失败，请检查运行条件。'
    } finally {
      task.runs.unshift(run)
      runningIds.value = runningIds.value.filter((value) => value !== id)
      persist()
    }
    return run
  }

  function remove(id: string) {
    const task = findTask(id)
    if (!task || runningIds.value.includes(id)) return
    records.value = records.value.filter((record) => record !== task)
    persist()
  }

  function clearEnded() {
    records.value = records.value.filter((task) => task.userId !== platform.currentUser.id || task.status !== 'ended')
    persist()
  }

  function purgeDeletedMemberTasks(userId: string) {
    if (platform.users.some(user => user.id === userId)) return
    const removed = new Set(records.value.filter(task => task.userId === userId).map(task => task.id))
    if (!removed.size) return
    records.value = records.value.filter(task => task.userId !== userId)
    runningIds.value = runningIds.value.filter(id => !removed.has(id))
    persist()
  }

  return { tasks, runningIds, save, setPaused, runNow, remove, clearEnded, purgeDeletedMemberTasks }
})
