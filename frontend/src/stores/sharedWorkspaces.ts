import { demoStorage } from '@/demoStorage'
import { etReviewMaterialsSource, reviewDrawingName, reviewDrawingSource } from '@/components/etReviewDrawing'
import { computed, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { validWorkspaceEntryName as validEntryName, workspaceDirectoryKey, workspaceFolderTree, type WorkspaceDirectory } from '@/workspaceDirectory'
import { failedTransfer, planWorkspaceTransfer, type TransferRequest } from '@/workspaceTransfer'
import { isWorkspaceTextFile, planWorkspaceTextFiles, workspaceFileSizeLimit, workspaceTotalSizeLimit, type WorkspaceTextWrite } from '@/workspaceTextFiles'
import { makeId, nowIso, usePlatformStore, type WorkspaceFile, type WorkspaceFolder } from './platform'

export const etWorkspaceId = 'ET-052'
export type SharedWorkspacePermission = 'view' | 'edit'
export type SharedWorkspaceFolder = Omit<WorkspaceFolder, 'userId'>

export interface SharedWorkspaceFile extends Omit<WorkspaceFile, 'userId' | 'source'> {
  uploadedById: string
}

export interface SharedWorkspace {
  id: string
  name: string
  description: string
  creatorId: string
  createdAt: string
  updatedAt: string
  members: { userId: string; permission: SharedWorkspacePermission }[]
  folders: SharedWorkspaceFolder[]
  files: SharedWorkspaceFile[]
}

type FileInput = Pick<SharedWorkspaceFile, 'name' | 'folderId' | 'type' | 'size' | 'content' | 'dataUrl'>
type WorkspaceRole = SharedWorkspacePermission | 'owner'
type EntryKind = 'file' | 'folder'
type EntryKey = { kind: EntryKind; id: string }
type EntryLocation = { name: string; folderId?: string }
type StoredWorkspaces = { version: 2; workspaces: SharedWorkspace[] }
type WorkspaceExample = Pick<SharedWorkspace, 'id' | 'name' | 'description' | 'creatorId' | 'members'> & {
  daysAgo: number
  folderName: string
  documents: { name: string; content: string }[]
}

const storageKey = 'ai-worker-shared-workspaces-v1'
const fileSizeLimit = workspaceFileSizeLimit
const sharedSizeLimit = workspaceTotalSizeLimit
const fileTypes = new Set<WorkspaceFile['type']>(['document', 'sheet', 'pdf', 'text', 'image'])
const normalizedName = (value: string) => value.normalize('NFC').toLowerCase()
const allowedRoles: Record<'owner' | 'edit' | 'member', WorkspaceRole[]> = {
  owner: ['owner'],
  edit: ['owner', 'edit'],
  member: ['view', 'edit'],
}

const etWorkspaceExample = {
  id: etWorkspaceId, name: '南区产线 · 电气图纸评审', creatorId: 'lin',
  description: '存放电气图纸、材料清单和各版出图检查清单。',
}

function sampleWorkspace(): SharedWorkspace {
  const date = '2026-11-16T00:00:00.000Z'
  const documents = [
    ...(['V1', 'V2'] as const).map(version => ({
      id: version, name: reviewDrawingName(version), type: 'document' as const, content: reviewDrawingSource(version),
    })),
    { id: 'materials', name: '材料清单 V1.csv', type: 'sheet' as const, content: etReviewMaterialsSource },
  ]
  return {
    ...etWorkspaceExample, createdAt: date, updatedAt: date,
    members: [{ userId: 'zhou', permission: 'edit' }],
    folders: [
      { id: 'files', name: '共享资料', updatedAt: date },
      { id: 'checklists', name: '已确认的检查清单', updatedAt: date },
      { id: 'deliveries', name: 'AI 员工任务与交付', updatedAt: date },
    ],
    files: documents.map(file => ({
      ...file, folderId: 'files', size: new Blob([file.content]).size, updatedAt: date, uploadedById: etWorkspaceExample.creatorId,
    })),
  }
}

const joinedWorkspaceExamples: WorkspaceExample[] = [
  {
    id: 'demo-customer-delivery', name: '客户交付资料', creatorId: 'zhou', daysAgo: 0, folderName: '交付准备',
    description: '汇总本周交付计划、验收清单和客户交接纪要。',
    members: [{ userId: 'lin', permission: 'edit' }, { userId: 'song', permission: 'view' }],
    documents: [
      { name: '本周交付计划.md', content: '# 本周交付计划\n- 周二核对验收范围\n- 周四完成材料复核\n- 周五确认交付安排' },
      { name: '交付检查清单.csv', content: '事项,状态\n版本核对,已完成\n验收说明,待复核\n培训安排,待确认' },
      { name: '交接纪要.md', content: '# 交接纪要\n先在验收会上集中确认待补资料，再更新交付计划。' },
    ],
  },
  {
    id: 'demo-tender-research', name: '招投标研判', creatorId: 'song', daysAgo: 2, folderName: '初筛资料',
    description: '跟踪招标机会，核对报名时间、交付周期和资质要求。',
    members: [{ userId: 'lin', permission: 'view' }, { userId: 'zhou', permission: 'edit' }],
    documents: [
      { name: '机会跟踪表.csv', content: '机会,跟进状态\n园区设备改造,待核实\n厂房维保服务,已记录' },
      { name: '复核要点.md', content: '# 复核要点\n重点检查报名窗口、交付周期和资质要求。' },
    ],
  },
  {
    id: 'demo-service-library', name: '服务知识库', creatorId: 'zhou', daysAgo: 5, folderName: '服务手册',
    description: '查阅客户问题处理流程、常见问题解答和服务交接模板。',
    members: [{ userId: 'lin', permission: 'view' }],
    documents: [
      { name: '客户问题处理说明.md', content: '# 客户问题处理说明\n记录问题、影响范围和反馈期限，再按处理进度跟进。' },
      { name: '服务交接模板.md', content: '# 服务交接模板\n- 当前进度\n- 待解决事项\n- 下一次跟进时间' },
      { name: '常见问题.md', content: '# 常见问题\n交接后可从原服务记录查询进度。' },
      { name: '资料更新记录.txt', content: '本次整理了客户问题处理说明和服务交接模板。' },
    ],
  },
]

const workspaceExamples = [etWorkspaceExample, ...joinedWorkspaceExamples]

function seedJoinedWorkspaces(): SharedWorkspace[] {
  const now = new Date()
  const encoder = new TextEncoder()
  return joinedWorkspaceExamples.map(({ id, name, description, creatorId, daysAgo, folderName, members, documents }) => {
    const date = new Date(now)
    date.setUTCDate(date.getUTCDate() - daysAgo)
    const updatedAt = date.toISOString()
    const folderId = 'materials'
    return {
      id, name, description, creatorId, createdAt: updatedAt, updatedAt, members,
      folders: [{ id: folderId, name: folderName, updatedAt }],
      files: documents.map(({ name, content }, index) => ({
        id: `document-${index + 1}`, folderId, name, content,
        type: name.endsWith('.csv') ? 'sheet' : 'text',
        size: encoder.encode(content).byteLength, updatedAt, uploadedById: creatorId,
      })),
    }
  })
}

function seedWorkspaces() {
  return [sampleWorkspace(), ...seedJoinedWorkspaces()]
}

function writeWorkspaces(workspaces: SharedWorkspace[]) {
  try {
    const stored: StoredWorkspaces = { version: 2, workspaces }
    demoStorage.set(storageKey, JSON.stringify(stored))
    return true
  } catch {
    return false
  }
}

function readWorkspaces(): SharedWorkspace[] | undefined {
  try {
    const raw = demoStorage.get(storageKey)
    if (raw === undefined) {
      const seeded = seedWorkspaces()
      writeWorkspaces(seeded)
      return seeded
    }
    const stored = JSON.parse(raw) as StoredWorkspaces | SharedWorkspace[] | null
    const value = Array.isArray(stored) ? stored : stored?.version === 2 ? stored.workspaces : undefined
    if (!Array.isArray(value) || !value.every(item => item && typeof item.id === 'string'
      && typeof item.name === 'string' && typeof item.creatorId === 'string' && typeof item.updatedAt === 'string' && Array.isArray(item.members)
      && Array.isArray(item.folders) && Array.isArray(item.files))) return
    // 旧数据只给保留原名的内置空间补示例描述，已清空的描述保持为空。
    for (const space of value) {
      if (typeof space.description === 'string') continue
      const example = workspaceExamples.find(item => item.id === space.id && item.name === space.name)
      space.description = example?.description ?? ''
    }
    if (!Array.isArray(stored)) return value

    const additions = seedJoinedWorkspaces().filter(example => !value.some(space => space.id === example.id)
      && !workspaceNameTaken(value, example.creatorId, example.name))
    const migrated = [...value, ...additions]
    writeWorkspaces(migrated)
    return migrated
  } catch {
    return undefined
  }
}

function workspaceNameTaken(workspaces: SharedWorkspace[], creatorId: string, name: string, exceptId?: string) {
  const comparison = normalizedName(name)
  return workspaces.some(space => space.id !== exceptId && space.creatorId === creatorId
    && normalizedName(space.name) === comparison)
}

function directoryHasName(workspace: SharedWorkspace, name: string, folderId?: string, ignored?: EntryKey) {
  const comparison = normalizedName(name)
  return workspace.folders.some(folder => folder.parentId === folderId
    && (ignored?.kind !== 'folder' || folder.id !== ignored.id) && normalizedName(folder.name) === comparison)
    || workspace.files.some(file => file.folderId === folderId
      && (ignored?.kind !== 'file' || file.id !== ignored.id) && normalizedName(file.name) === comparison)
}

export const useSharedWorkspacesStore = defineStore('shared-workspaces', () => {
  const platform = usePlatformStore()
  const state = shallowRef(readWorkspaces() ?? seedWorkspaces())

  function isActive(userId: string) {
    return platform.users.some(user => user.id === userId && user.status !== 'disabled')
  }

  function canAssignMember(creatorId: string, userId: string, permission: SharedWorkspacePermission) {
    return creatorId !== userId && isActive(userId) && (permission === 'view' || permission === 'edit')
  }

  function canAssignMembers(creatorId: string, members: SharedWorkspace['members']) {
    const ids = new Set(members.map(member => member.userId))
    return ids.size === members.length && members.every(member => canAssignMember(creatorId, member.userId, member.permission))
  }

  function roleFor(workspace: SharedWorkspace | undefined, userId: string): WorkspaceRole | undefined {
    if (!workspace || !isActive(userId)) return
    if (workspace.creatorId === userId) return 'owner'
    const permission = workspace.members.find(member => member.userId === userId)?.permission
    if (permission === 'view' || permission === 'edit') return permission
  }

  function canAccess(id: string, userId = platform.currentUser.id) {
    return roleFor(state.value.find(workspace => workspace.id === id), userId) !== undefined
  }

  function canEdit(id: string, userId = platform.currentUser.id) {
    const role = roleFor(state.value.find(workspace => workspace.id === id), userId)
    return role === 'owner' || role === 'edit'
  }

  function canManage(id: string, userId = platform.currentUser.id) {
    return roleFor(state.value.find(workspace => workspace.id === id), userId) === 'owner'
  }

  const workspaces = computed(() => state.value.filter(workspace => roleFor(workspace, platform.currentUser.id))
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)))
  const editableWorkspaces = computed(() => workspaces.value.filter(space => canEdit(space.id)))

  function loadLatest() {
    const stored = readWorkspaces()
    if (stored) state.value = stored
    return state.value
  }

  function commit(next: SharedWorkspace[]) {
    if (!writeWorkspaces(next)) return false
    state.value = next
    return true
  }

  function changeWorkspace(
    id: string, required: keyof typeof allowedRoles, update: (workspace: SharedWorkspace) => Partial<SharedWorkspace> | undefined,
  ) {
    const existing = loadLatest()
    const workspace = existing.find(item => item.id === id)
    const role = roleFor(workspace, platform.currentUser.id)
    if (!workspace || !role || !allowedRoles[required].includes(role)) return false
    const changes = update(workspace)
    if (!changes) return false
    const changed = { ...workspace, ...changes, updatedAt: nowIso() }
    return commit(existing.map(item => item.id === id ? changed : item))
  }

  function createWorkspace(name: string, members: SharedWorkspace['members'] = [], description = ''): string | undefined {
    const userId = platform.currentUser.id
    const trimmed = name.trim()
    if (!isActive(userId) || !validEntryName(trimmed) || !canAssignMembers(userId, members)) return
    const existing = loadLatest()
    if (workspaceNameTaken(existing, userId, trimmed)) return
    const id = makeId('shared-space')
    const date = nowIso()
    const workspace: SharedWorkspace = {
      id, name: trimmed, description: description.trim(), creatorId: userId, createdAt: date, updatedAt: date,
      members: members.map(({ userId, permission }) => ({ userId, permission })), folders: [], files: [],
    }
    if (commit([...existing, workspace])) return id
  }

  function updateWorkspaceInfo(id: string, name: string, description: string) {
    const trimmed = name.trim()
    if (!validEntryName(trimmed)) return false
    return changeWorkspace(id, 'owner', workspace => {
      if (workspaceNameTaken(state.value, workspace.creatorId, trimmed, id)) return
      return { name: trimmed, description: description.trim() }
    })
  }

  function deleteWorkspace(id: string, confirmedName: string) {
    const existing = loadLatest()
    const workspace = existing.find(item => item.id === id)
    if (!workspace || !confirmedName || confirmedName !== workspace.name || !canManage(id)) return false
    return commit(existing.filter(workspace => workspace.id !== id))
  }

  function leaveWorkspace(id: string) {
    const userId = platform.currentUser.id
    return changeWorkspace(id, 'member', workspace => ({
      members: workspace.members.filter(member => member.userId !== userId),
    }))
  }

  function saveMemberChanges(
    id: string, expected: SharedWorkspace['members'], changes: ReadonlyMap<string, SharedWorkspacePermission | null>,
  ) {
    if (!changes.size) return false
    return changeWorkspace(id, 'owner', workspace => {
      const members = new Map(workspace.members.map(member => [member.userId, member.permission]))
      if (members.size !== expected.length || expected.some(member => members.get(member.userId) !== member.permission)) return
      for (const [userId, permission] of changes) {
        if (userId === workspace.creatorId) return
        if (permission === null) {
          if (!members.delete(userId)) return
        } else {
          if (!canAssignMember(workspace.creatorId, userId, permission)) return
          members.set(userId, permission)
        }
      }
      return { members: Array.from(members, ([userId, permission]) => ({ userId, permission })) }
    })
  }

  function inviteMembers(id: string, members: SharedWorkspace['members']) {
    if (!members.length) return false
    return changeWorkspace(id, 'owner', workspace => {
      const existing = new Set(workspace.members.map(member => member.userId))
      if (!canAssignMembers(workspace.creatorId, members) || members.some(member => existing.has(member.userId))) return
      return { members: [...workspace.members, ...members.map(({ userId, permission }) => ({ userId, permission }))] }
    })
  }

  function setMember(id: string, userId: string, permission: SharedWorkspacePermission) {
    return changeWorkspace(id, 'owner', workspace => {
      if (!canAssignMember(workspace.creatorId, userId, permission)) return
      const members = workspace.members.filter(member => member.userId !== userId)
      return { members: [...members, { userId, permission }] }
    })
  }

  function removeDeletedMember(userId: string) {
    if (platform.users.some(user => user.id === userId)) return
    const spaces = loadLatest()
    if (!spaces.some(space => space.members.some(member => member.userId === userId))) return
    commit(spaces.map(space => ({ ...space, members: space.members.filter(member => member.userId !== userId) })))
  }

  function removeMember(id: string, userId: string) {
    return changeWorkspace(id, 'owner', workspace => {
      if (workspace.creatorId === userId || !workspace.members.some(member => member.userId === userId)) return
      return { members: workspace.members.filter(member => member.userId !== userId) }
    })
  }

  function createFolder(spaceId: string, name: string, parentId?: string) {
    return changeWorkspace(spaceId, 'edit', workspace => {
      const trimmed = name.trim()
      if (!validEntryName(trimmed) || directoryHasName(workspace, trimmed, parentId)
        || (parentId !== undefined && !workspace.folders.some(folder => folder.id === parentId))) return
      const folder: SharedWorkspaceFolder = { id: makeId('shared-folder'), name: trimmed, parentId, updatedAt: nowIso() }
      return { folders: [...workspace.folders, folder] }
    })
  }

  function writeFile(spaceId: string, file: FileInput, artifact?: { id: string; rootFolderId?: string }) {
    return changeWorkspace(spaceId, 'edit', workspace => {
      const name = file.name.trim()
      const existing = artifact && workspace.files.find(item => item.id === artifact.id)
      const userId = platform.currentUser.id
      if (existing && existing.uploadedById !== userId) return
      if (artifact?.rootFolderId !== undefined) {
        if (!workspace.folders.some(folder => folder.id === artifact.rootFolderId)) return
        const subtree = workspaceFolderTree(workspace.folders, artifact.rootFolderId)
        if (!subtree.has(file.folderId ?? '') || (existing && !subtree.has(existing.folderId ?? ''))) return
      }
      if (!validEntryName(name) || !fileTypes.has(file.type) || !Number.isSafeInteger(file.size)
        || file.size < 0 || file.size > fileSizeLimit
        || directoryHasName(workspace, name, file.folderId, existing ? { kind: 'file', id: existing.id } : undefined)
        || (file.folderId !== undefined && !workspace.folders.some(folder => folder.id === file.folderId))
        || state.value.reduce((sum, entry) => sum + entry.files.reduce((total, item) =>
          total + (entry.id === spaceId && item.id === existing?.id ? 0 : item.size), 0), file.size) > sharedSizeLimit) return

      const uploaded: SharedWorkspaceFile = {
        ...file, id: artifact?.id ?? makeId('shared-file'), name, updatedAt: nowIso(), uploadedById: userId,
      }
      return { files: existing ? workspace.files.map(item => item.id === uploaded.id ? uploaded : item) : [...workspace.files, uploaded] }
    })
  }

  function addFile(spaceId: string, file: FileInput) {
    return writeFile(spaceId, file)
  }

  function saveArtifact(spaceId: string, id: string, file: FileInput, rootFolderId?: string) {
    return writeFile(spaceId, file, { id, rootFolderId })
  }

  function saveGeneratedDocument(spaceId: string, folderId: string, id: string, title: string, content: string) {
    const space = workspaces.value.find(item => item.id === spaceId)
    if (!space || space.files.some(file => file.id === id)) return false
    // Follow renamed/moved folders by ID. Never recreate a folder the member removed.
    const destination = space.folders.find(folder => folder.id === folderId)?.id
    let name = title + '.md'
    for (let n = 2; directoryHasName(space, name, destination); n++) name = title + ' (' + n + ').md'
    return saveArtifact(spaceId, id, { name, type: 'text', content, folderId: destination, size: new Blob([content]).size })
  }

  function createTextProject(spaceId: string, parentId: string | undefined, name: string, entries: Record<string, string>) {
    const id = makeId('shared-folder')
    const created = changeWorkspace(spaceId, 'edit', workspace => {
      if (!validEntryName(name) || directoryHasName(workspace, name, parentId)
        || (parentId !== undefined && !workspace.folders.some(folder => folder.id === parentId))) return
      const updatedAt = nowIso()
      const root = { id, name, parentId, updatedAt }
      const additions = planWorkspaceTextFiles([...workspace.folders, root], workspace.files, id,
        Object.entries(entries), () => makeId('shared-folder'))
      if (!additions || additions.files.some(file => file.size > fileSizeLimit)) return
      const used = state.value.reduce((sum, item) => sum + item.files.reduce((total, file) => total + file.size, 0), 0)
      if (additions.files.reduce((size, file) => size + file.size, used) > sharedSizeLimit) return
      return {
        folders: [...workspace.folders, root, ...additions.folders.map(folder => ({ ...folder, updatedAt }))],
        files: [...workspace.files, ...additions.files.map(file => ({
          ...file, id: makeId('shared-file'), updatedAt, uploadedById: platform.currentUser.id,
        }))],
      }
    })
    if (created) return id
  }

  function writeWorkspaceTextFile(spaceId: string, rootId: string | undefined, change: WorkspaceTextWrite) {
    let fileId: string | undefined
    const saved = changeWorkspace(spaceId, 'edit', workspace => {
      const updatedAt = nowIso()
      if ('path' in change) {
        const additions = planWorkspaceTextFiles(workspace.folders, workspace.files, rootId,
          [[change.path, '']], () => makeId('shared-folder'))
        const file = additions?.files[0]
        if (!additions || !file) return
        fileId = makeId('shared-file')
        return {
          folders: [...workspace.folders, ...additions.folders.map(folder => ({ ...folder, updatedAt }))],
          files: [...workspace.files, { ...file, id: fileId, updatedAt, uploadedById: platform.currentUser.id }],
        }
      }
      if (rootId !== undefined && !workspace.folders.some(folder => folder.id === rootId)) return
      const file = workspace.files.find(item => item.id === change.fileId)
      if (!file || !isWorkspaceTextFile(file) || file.content !== change.before
        || (rootId !== undefined && !workspaceFolderTree(workspace.folders, rootId).has(file.folderId ?? ''))) return
      const size = new Blob([change.content]).size
      if (size > fileSizeLimit || state.value.reduce((sum, entry) => sum + entry.files.reduce((total, item) =>
        total + (entry.id === spaceId && item.id === file.id ? 0 : item.size), 0), size) > sharedSizeLimit) return
      fileId = file.id
      return { files: workspace.files.map(item => item.id === file.id ? { ...item, content: change.content, size, updatedAt } : item) }
    })
    return saved ? fileId : undefined
  }

  function canCopyIntoChat(chat: NonNullable<TransferRequest['chat']>, target: WorkspaceDirectory) {
    if (chat.readOnly || chat.root.spaceId !== target.spaceId) return false
    if (chat.id) {
      const current = platform.personalConversations.find(item => item.id === chat.id)
      if (!current || !platform.canSaveConversationArtifact(current)
        || workspaceDirectoryKey(current.directory ?? {}) !== workspaceDirectoryKey(chat.root)) return false
    }
    const directory = platform.resolveConversationDirectory(chat.root)
    return !!directory && (directory.folderId === target.folderId || directory.folders.some(item => item.id === target.folderId))
  }

  function transferEntries(request: TransferRequest) {
    const fail = (reason: string) => ({ conflicts: [] as string[], results: request.items.map(item => failedTransfer(item, reason)) })
    const spaces = loadLatest()
    if (request.userId !== platform.currentUser.id || !isActive(request.userId)) return fail('账号已变更，请重新选择')
    if (request.chat && (request.action !== 'copy' || !canCopyIntoChat(request.chat, request.target)))
      return fail('会话没有该目录的写入权限')
    const personal = { files: platform.files.map(file => ({ ...file })), folders: platform.workspaceFolders.map(folder => ({ ...folder })) }
    const next = spaces.map(space => ({ ...space, folders: space.folders.map(folder => ({ ...folder })), files: space.files.map(file => ({ ...file })) }))
    const { results, changed, conflicts } = planWorkspaceTransfer(request, personal, next, canAccess, canEdit)
    if (conflicts.length) return { conflicts, results: [] }
    // Stage both snapshots before publishing either. Restore the shared snapshot on a failed personal write.
    const sharedChanged = next.some(space => changed.has(space.id))
    if (sharedChanged) {
      for (const space of next) if (changed.has(space.id)) space.updatedAt = nowIso()
      if (!writeWorkspaces(next)) return fail('无法保存共享空间，原件已保留')
    }
    if (changed.has(undefined) && !platform.commitWorkspaceFiles(personal.files, personal.folders)) {
      if (sharedChanged) writeWorkspaces(spaces)
      return fail('无法保存我的云盘，原件已保留')
    }
    if (sharedChanged) state.value = next
    return { results, conflicts }
  }

  function changeEntry(
    spaceId: string, kind: EntryKind, id: string,
    update: (workspace: SharedWorkspace, current: EntryLocation) => EntryLocation | undefined,
  ) {
    return changeWorkspace(spaceId, 'edit', workspace => {
      if (kind === 'file') {
        const file = workspace.files.find(item => item.id === id)
        if (!file) return
        const next = update(workspace, { name: file.name, folderId: file.folderId })
        if (!next) return
        const changed = { ...file, ...next, updatedAt: nowIso() }
        return { files: workspace.files.map(item => item.id === id ? changed : item) }
      }
      if (kind !== 'folder') return
      const folder = workspace.folders.find(item => item.id === id)
      if (!folder) return
      const next = update(workspace, { name: folder.name, folderId: folder.parentId })
      if (!next) return
      const changed = { ...folder, name: next.name, parentId: next.folderId, updatedAt: nowIso() }
      return { folders: workspace.folders.map(item => item.id === id ? changed : item) }
    })
  }

  function renameEntry(spaceId: string, kind: EntryKind, id: string, name: string) {
    return changeEntry(spaceId, kind, id, (workspace, current) => {
      const trimmed = name.trim()
      if (!validEntryName(trimmed) || directoryHasName(workspace, trimmed, current.folderId, { kind, id })) return
      return { ...current, name: trimmed }
    })
  }

  function moveEntry(spaceId: string, kind: EntryKind, id: string, folderId?: string) {
    return changeEntry(spaceId, kind, id, (workspace, current) => {
      if (folderId !== undefined && (!workspace.folders.some(folder => folder.id === folderId)
        || (kind === 'folder' && workspaceFolderTree(workspace.folders, id).has(folderId)))) return
      if (directoryHasName(workspace, current.name, folderId, { kind, id })) return
      return { name: current.name, folderId }
    })
  }

  function deleteEntry(spaceId: string, kind: EntryKind, id: string) {
    return changeWorkspace(spaceId, 'edit', workspace => {
      if (kind === 'file') {
        if (!workspace.files.some(file => file.id === id)) return
        return { files: workspace.files.filter(file => file.id !== id) }
      }
      if (kind !== 'folder' || !workspace.folders.some(folder => folder.id === id)) return
      const folderIds = workspaceFolderTree(workspace.folders, id)
      return {
        folders: workspace.folders.filter(folder => !folderIds.has(folder.id)),
        files: workspace.files.filter(file => file.folderId === undefined || !folderIds.has(file.folderId)),
      }
    })
  }

  return {
    workspaces, editableWorkspaces, canAccess, canEdit, canManage, createWorkspace, updateWorkspaceInfo, deleteWorkspace, leaveWorkspace,
    saveMemberChanges, inviteMembers, setMember, removeMember, removeDeletedMember, createFolder, addFile, saveArtifact, saveGeneratedDocument, writeWorkspaceTextFile, createTextProject,
    renameEntry, moveEntry, deleteEntry, transferEntries, canCopyIntoChat,
  }
})
