export function readConfigurationDraft<Fields>(key: string): { revision: string; fields: Fields } | undefined {
  try {
    const saved = localStorage.getItem(key)
    if (!saved) return
    const draft = JSON.parse(saved)
    if (typeof draft?.revision === 'string' && draft.fields && typeof draft.fields === 'object') return draft
  } catch {
    return undefined
  }
}

export function saveConfigurationDraft<Fields>(key: string, draft?: { revision: string; fields: Fields }) {
  try {
    if (draft) localStorage.setItem(key, JSON.stringify(draft))
    else localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}
