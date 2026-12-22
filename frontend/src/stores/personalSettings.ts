import { computed, reactive, watch } from 'vue'
import { defineStore } from 'pinia'
import { defaultConversationPermission, type ConversationPermission } from '@/conversationPermission'
import { usePlatformStore } from './platform'

export const defaultParallelCalls = 10

interface Preferences {
  permission: ConversationPermission
  steps: 'compact' | 'standard' | 'detailed' | 'verbose'
  collapse: 'completion' | 'next-input'
  replies: 'all' | 'final'
  usage: 'compact' | 'detailed'
  busy: 'queue' | 'steer'
  links: 'sidebar' | 'new-tab'
  // Platform preference only. The bundled dsh Host supplies a single ReAct loop.
  agentLoop: 'platform' | 'react'
  parallelCalls: number
}

// Demo preferences follow the signed-in member across both shells until reload.
export const usePersonalSettings = defineStore('personal-settings', () => {
  const platform = usePlatformStore()
  const members = reactive(new Map<string, Preferences>())
  watch(() => platform.currentUser.id, id => {
    if (!members.has(id)) members.set(id, {
      permission: defaultConversationPermission, steps: 'standard', collapse: 'completion',
      replies: 'final', usage: 'compact', busy: 'queue', links: 'sidebar',
      agentLoop: 'platform', parallelCalls: defaultParallelCalls,
    })
  }, { immediate: true, flush: 'sync' })
  const current = computed(() => members.get(platform.currentUser.id)!)
  return { current }
})
