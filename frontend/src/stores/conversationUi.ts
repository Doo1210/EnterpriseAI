import { defineStore } from 'pinia'
import { reactive, ref } from 'vue'
import type { Conversation } from './platform'
import type { ConversationAttachment } from '@/conversationAttachments'
import type { ConversationPermission } from '@/conversationPermission'
import type { WorkspaceDirectory } from '@/workspaceDirectory'

export interface ComposerDraft {
  text: string
  references: string[]
  attachments: ConversationAttachment[]
  assistant?: string
  directory?: WorkspaceDirectory
  permission?: ConversationPermission
  model?: string
}

// Only mounted views share this state. Nothing is written to browser storage.
export const useConversationUi = defineStore('conversation-ui', () => {
  const drafts = reactive(new Map<string, ComposerDraft>())
  const followUps = reactive(new Map<string, string[]>())
  const blank = ref<Conversation>()
  const dragging = ref('')
  return { drafts, followUps, blank, dragging }
})

export function conversationActivity(chat: Conversation) {
  const last = chat.messages.at(-1)
  const running = last?.execution?.state === 'pending'
  const children = running ? last.runningChildren : undefined
  const waiting = last?.interaction === 'approval' ? '待审批'
    : last?.interaction === 'question' || last?.automationRequest ? '待回答' : ''
  const unread = chat.unread
  const state = chat.archived ? 'archived' : waiting ? 'waiting' : running ? 'running' : unread || 'idle'
  const detail = chat.archived ? '已归档' : waiting || (children ? children + ' 个子助理运行中' : running ? '进行中'
    : unread === 'failed' ? '运行出错，未读' : unread ? '未读' : '空闲')
  return { state, waiting, running, detail, attention: !chat.archived && !!(running || waiting || unread) }
}
