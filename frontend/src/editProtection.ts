import type { KnowledgeDocument } from './assetDetailContent'
import type { AssistantDraft } from './stores/platform'
import type { AutomationDraft } from './stores/personalAutomations'

// Count final additions and removals, independent of checkbox order.
export function changedSelections<T>(original: T[], current: T[]) {
  const changes = new Set(original)
  for (const id of new Set(current)) {
    if (!changes.delete(id)) changes.add(id)
  }
  return changes
}

export function knowledgeContents(documents: KnowledgeDocument[]) {
  return JSON.stringify(documents.flatMap(doc => {
    const text = doc.text.trim()
    const sections = doc.paragraphs?.map(part => [part.heading.trim(), part.body.trim()]) ?? []
    return text || sections.length ? [[text, sections]] : []
  }))
}

export function assistantContents(draft: AssistantDraft, instructions: string) {
  return JSON.stringify([
    instructions.trim(), [...draft.resourceIds].sort(), [...(draft.disabledSkillIds ?? [])].sort(),
    [...(draft.disabledCapabilityIds ?? [])].sort(), [...(draft.disabledBuiltinToolIds ?? [])].sort(),
    [...(draft.disabledExtensionToolIds ?? [])].sort(),
    Object.entries(draft.assetBindings ?? {}).sort(([a], [b]) => a.localeCompare(b)),
  ])
}

export function importantTaskChanges(original: AutomationDraft, current: AutomationDraft,
  generated: Partial<Pick<AutomationDraft, 'customRule' | 'startAt'>> = {}) {
  if (original.instruction.trim() !== current.instruction.trim()) return true
  if (current.frequency === 'custom') {
    const rule = current.customRule?.trim() ?? ''
    if (!rule && original.frequency !== 'custom') return false
    return rule !== (original.customRule || generated.customRule || '').trim()
  }

  // Ignore hidden fields and the automatic time reset for hourly/minutely schedules.
  const frequency = current.frequency
  const [date, time] = current.startAt.split('T')
  const [autoDate, autoTime] = generated.startAt?.split('T') ?? []
  const changes = [
    original.frequency !== frequency,
    original.timeZone !== current.timeZone,
    frequency !== 'once' && (original.interval ?? 1) !== (current.interval ?? 1),
    frequency === 'monthly' && original.monthDay !== current.monthDay,
    frequency === 'once' && date !== autoDate && date !== original.startAt.slice(0, 10),
    !['minutely', 'hourly'].includes(frequency) && time !== autoTime && time !== original.startAt.slice(11),
  ].filter(Boolean).length
  const days = frequency === 'weekly' ? changedSelections(original.weekdays ?? [], current.weekdays ?? []).size : 0
  return changes + days >= 2
}
