import { demoStorage } from '@/demoStorage'
import { computed, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import type { EtReviewFinding, EtReviewVersion } from '@/components/etReviewDrawing'
import { makeId, nowIso, usePlatformStore } from './platform'
import { etWorkspaceId, useSharedWorkspacesStore } from './sharedWorkspaces'

const storageKey = 'ai-worker-et-drawing-review-v1'

export interface EtReviewDraft {
  version: EtReviewVersion
  scope: string
  assistantName: string
  findings: EtReviewFinding[]
}

interface EtConfirmedReview extends EtReviewDraft {
  id: string
  authorName: string
  confirmedAt: string
}

function checklistDocument(checklist: EtConfirmedReview) {
  const title = '出图检查清单 · ' + checklist.version
  const content = [
    '# ' + title, checklist.scope + ' · ' + checklist.authorName + '确认 · ' + checklist.confirmedAt,
    ...checklist.findings.map((finding, index) =>
      '## ' + (index + 1) + '. ' + finding.layer + '\n\n' + finding.evidence + '\n\n' + finding.conclusion),
  ].join('\n\n')
  return { title, content }
}

interface EtDrawingRelease {
  taskId: string
  authorName: string
  publishedAt: string
}

interface EtDrawingReviewState {
  drafts: Record<string, Partial<Record<EtReviewVersion, EtReviewDraft>>>
  confirmed: EtConfirmedReview[]
  release?: EtDrawingRelease
}

function readReviewState(): EtDrawingReviewState | undefined {
  try {
    const data = demoStorage.get(storageKey)
    if (data) {
      const saved = JSON.parse(data) as EtDrawingReviewState
      if (saved?.drafts && Array.isArray(saved.confirmed)) return saved
    }
  } catch {
    // Ignore an invalid review snapshot.
  }
}

export const useEtDrawingReviewStore = defineStore('et-drawing-review', () => {
  const platform = usePlatformStore()
  const workspaces = useSharedWorkspacesStore()
  const state = shallowRef<EtDrawingReviewState>(readReviewState() ?? { drafts: {}, confirmed: [] })
  let storageWritable = true
  const space = computed(() => workspaces.workspaces.find(item => item.id === etWorkspaceId))
  const hasWorkspaceAccess = computed(() => !!space.value)
  const drawingFor = (version: EtReviewVersion) => space.value?.files.find(file => file.id === version)
  const materials = computed(() => space.value?.files.find(file => file.id === 'materials'))
  const canEdit = computed(() => workspaces.canEdit(etWorkspaceId))
  const confirmed = computed(() => {
    if (!space.value) return []
    const files = new Map(space.value.files.map(file => [file.id, file.content]))
    // A changed document remains usable as a file, but no longer represents the confirmed findings.
    return state.value.confirmed.filter(item => files.get(item.id) === checklistDocument(item).content)
  })
  const release = computed(() => hasWorkspaceAccess.value ? state.value.release : undefined)
  const canPublish = computed(() => canEdit.value && !!drawingFor('V2') && !release.value
    && confirmed.value.some(checklist => checklist.version === 'V2'))

  function latest() {
    return (storageWritable ? readReviewState() : undefined) ?? state.value
  }

  function commit(next: EtDrawingReviewState) {
    state.value = next
    if (!storageWritable) return
    try {
      demoStorage.set(storageKey, JSON.stringify(next))
    } catch {
      storageWritable = false
    }
  }

  function draftFor(version: EtReviewVersion) {
    return canEdit.value ? state.value.drafts[platform.currentUser.id]?.[version] : undefined
  }

  function setDraft(draft: EtReviewDraft) {
    if (!canEdit.value) return
    const current = latest()
    const userId = platform.currentUser.id
    commit({ ...current, drafts: { ...current.drafts, [userId]: { ...current.drafts[userId], [draft.version]: draft } } })
  }

  function clearDeletedMemberDrafts(userId: string) {
    const current = latest()
    if (!current.drafts[userId] || platform.users.some(user => user.id === userId)) return
    const drafts = { ...current.drafts }
    delete drafts[userId]
    commit({ ...current, drafts })
  }

  function clearDraft(version: EtReviewVersion) {
    if (!canEdit.value) return
    const current = latest()
    const userId = platform.currentUser.id
    const userDrafts = { ...current.drafts[userId] }
    delete userDrafts[version]
    commit({ ...current, drafts: { ...current.drafts, [userId]: userDrafts } })
  }

  function confirmDraft(version: EtReviewVersion) {
    if (!canEdit.value) return false
    const current = latest()
    const userId = platform.currentUser.id
    const draft = current.drafts[userId]?.[version]
    if (!draft?.findings.length || draft.findings.some(finding => !finding.conclusion.trim())) return false
    const userDrafts = { ...current.drafts[userId] }
    delete userDrafts[version]
    const checklist = {
      ...draft,
      findings: draft.findings.map(finding => ({ ...finding, conclusion: finding.conclusion.trim() })),
      id: makeId('et-checklist'),
      authorName: platform.currentUser.name,
      confirmedAt: nowIso(),
    }
    const { title, content } = checklistDocument(checklist)
    if (!workspaces.saveGeneratedDocument(etWorkspaceId, 'checklists', checklist.id, title, content)) return false
    commit({ ...current, drafts: { ...current.drafts, [userId]: userDrafts }, confirmed: [checklist, ...current.confirmed] })
    return true
  }

  function publish(taskId: string) {
    if (!canPublish.value) return
    const current = latest()
    if (current.release) {
      state.value = current
      return
    }
    commit({ ...current, release: { taskId, authorName: platform.currentUser.name, publishedAt: nowIso() } })
  }

  return { space, drawingFor, materials, hasWorkspaceAccess, canEdit, confirmed, release, canPublish, draftFor, setDraft, clearDraft, clearDeletedMemberDrafts, confirmDraft, publish }
})
