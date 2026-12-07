export const conversationPermissions = {
  'read-only': '仅可查看',
  'directory-write': '工作目录内修改',
  'full-access': '完全权限',
} as const

export type ConversationPermission = keyof typeof conversationPermissions
export const defaultConversationPermission: ConversationPermission = 'directory-write'

export interface ConversationAttachment {
  name: string
  content: string
}

export const conversationAttachmentLimit = 256 * 1024
export const conversationAttachmentName = /\.(md|txt|csv|tsv|json)$/i
