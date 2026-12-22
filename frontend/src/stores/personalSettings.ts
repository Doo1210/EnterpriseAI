import { computed, reactive, watch } from 'vue'
import { defineStore } from 'pinia'
import { defaultConversationPermission, type ConversationPermission } from '@/conversationPermission'
import type { enginePlugins, strategyPlugins } from '@/runtimePlugins'
import { usePlatformStore } from './platform'

export const defaultParallelCalls = 10

// The prototype stores percentages, minutes and KiB as displayed in the form.
export function defaultEngines() {
  return {
    agentLoop: 'react' as keyof typeof enginePlugins.agentLoop,
    maxParallelToolCalls: defaultParallelCalls,
    loopEngine: { engine: 'Codex', engineContextWindow: 262144 },
    toolRegistry: 'native' as keyof typeof enginePlugins.toolRegistry,
    ptc: { maxParallelSubCalls: 10, maxSubCallsPerMinute: 1024 },
    compaction: 'basic' as keyof typeof enginePlugins.compaction,
    basic: { thresholdRatio: 80, retainRatio: 16 },
    instant: { thresholdRatio: 50, retainTurns: 1 },
    hypercompact: { contextRatio: 85, maxRequestKB: 5000, targetRequestKB: 1500 },
  }
}

export function defaultStrategies() {
  return {
    planning: {
      enabled: true, plugin: 'todo' as const,
      allowParallelInProgress: true, reminder: { enabled: false, intervalSteps: 64 },
    },
    review: {
      enabled: false, plugin: 'goal' as keyof typeof strategyPlugins.review,
      defaultMaxGoalRounds: 256, blockedAfterConsecutiveRounds: 3,
      autopilot: { maxRepairAttempts: 5, maxEvaluations: 10, maxRounds: 8 },
    },
    context: {
      enabled: true, plugin: 'instructions' as keyof typeof strategyPlugins.context,
      maxKiB: 64, refreshMinutes: 10,
      baize: { scope: 'session', maxKiB: 8, refreshAfterSteps: 20 },
    },
    memory: {
      enabled: false, plugin: 'dsh-suzu-memory' as keyof typeof strategyPlugins.memory,
      automaticMaintenance: true, recallLimit: 5, recallMaximumCharacters: 24000,
      dshMemory: { autoInject: true, maxRecentMemories: 6, maxRelevantMemories: 4, refreshEveryTurns: 6 },
    },
    routing: {
      enabled: false, plugin: 'subagent' as keyof typeof strategyPlugins.routing,
      allowedModels: [] as string[], defaultModel: '',
      submodel: { executors: [] as string[], experts: [] as string[], maxRetries: 0 },
    },
    guard: {
      enabled: true, plugin: 'reminder' as keyof typeof strategyPlugins.guard,
      thresholds: [3, 5, 8], argumentsPreviewChars: 500,
      loopGuard: { maxToolAttemptsPerTurn: 64, maxCallsPerRepeatGroup: 5, maxOscillationRepeats: 3, maxRepeatedAssistantLines: 5 },
    },
  }
}

interface Preferences {
  permission: ConversationPermission
  steps: 'compact' | 'standard' | 'detailed' | 'verbose'
  collapse: 'completion' | 'next-input'
  replies: 'all' | 'final'
  usage: 'compact' | 'detailed'
  busy: 'queue' | 'steer'
  links: 'sidebar' | 'new-tab'
  engines: ReturnType<typeof defaultEngines>
  strategies: ReturnType<typeof defaultStrategies>
}

// Demo preferences follow the signed-in member across both shells until reload.
export const usePersonalSettings = defineStore('personal-settings', () => {
  const platform = usePlatformStore()
  const members = reactive(new Map<string, Preferences>())
  watch(() => platform.currentUser.id, id => {
    if (!members.has(id)) members.set(id, {
      permission: defaultConversationPermission, steps: 'standard', collapse: 'completion',
      replies: 'final', usage: 'compact', busy: 'queue', links: 'sidebar',
      engines: defaultEngines(), strategies: defaultStrategies(),
    })
  }, { immediate: true, flush: 'sync' })
  const current = computed(() => members.get(platform.currentUser.id)!)
  return { current }
})
