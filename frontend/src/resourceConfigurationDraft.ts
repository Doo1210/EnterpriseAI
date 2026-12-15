import { demoStorage } from '@/demoStorage'

export function assistantDraftKey(memberId: string, assistantId: string) {
  return `ai-worker-draft:assistant:${memberId}:${assistantId}`
}

export function readConfigurationDraft<Fields>(key: string): { revision: string; fields: Fields } | undefined {
  try {
    const saved = demoStorage.get(key)
    if (!saved) return
    const draft = JSON.parse(saved)
    if (typeof draft?.revision === 'string' && draft.fields && typeof draft.fields === 'object') return draft
  } catch {
    return undefined
  }
}

export function saveConfigurationDraft<Fields>(key: string, draft?: { revision: string; fields: Fields }) {
  try {
    if (draft) demoStorage.set(key, JSON.stringify(draft))
    else demoStorage.delete(key)
    return true
  } catch {
    return false
  }
}
