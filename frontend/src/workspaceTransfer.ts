import { makeId, nowIso, type WorkspaceEntryKind, type WorkspaceFile, type WorkspaceFolder } from '@/stores/platform'
import type { SharedWorkspace } from '@/stores/sharedWorkspaces'
import { validWorkspaceEntryName, workspaceFolderTree, type WorkspaceDirectory } from '@/workspaceDirectory'
import { workspaceFileSizeLimit, workspaceTotalSizeLimit } from '@/workspaceTextFiles'

export interface TransferItem extends WorkspaceDirectory {
  kind: WorkspaceEntryKind
  id: string
  name: string
}

export interface TransferRequest {
  userId: string
  action: 'copy' | 'move'
  items: TransferItem[]
  target: WorkspaceDirectory
  conflict?: 'keep' | 'skip'
  confirmedMove?: boolean
  chat?: { id: string; root: WorkspaceDirectory; readOnly: boolean }
}

export interface TransferResult {
  name: string
  status: 'done' | 'failed' | 'skipped'
  detail: string
  fileIds: string[]
}

export function transferKey(item: Pick<TransferItem, 'spaceId' | 'kind' | 'id'>) {
  return JSON.stringify([item.spaceId ?? null, item.kind, item.id])
}

type PersonalDrive = { files: WorkspaceFile[]; folders: WorkspaceFolder[] }
type Drive = PersonalDrive | SharedWorkspace
const normalize = (value: string) => value.normalize('NFC').toLowerCase()
function uniqueName(names: Set<string>, name: string, kind: WorkspaceEntryKind) {
  const dot = kind === 'file' ? name.lastIndexOf('.') : -1
  const base = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot) : ''
  for (let i = 2; ; i++) {
    const candidate = base + ' (' + i + ')' + ext
    if (!names.has(normalize(candidate))) return candidate
  }
}

export function failedTransfer({ name }: TransferItem, detail: string): TransferResult {
  return { name, status: 'failed', detail, fileIds: [] }
}

// Work on private snapshots only. A folder and all of its descendants form one item.
export function planWorkspaceTransfer(
  request: TransferRequest, personal: PersonalDrive, shared: SharedWorkspace[],
  canAccess: (id: string) => boolean, canEdit: (id: string) => boolean,
) {
  const { target, items, userId, action } = request
  const move = action === 'move'
  const changed = new Set<string | undefined>()
  const conflicts: string[] = []
  const drive = (spaceId?: string): Drive | undefined => spaceId === undefined ? personal
    : shared.find(space => space.id === spaceId && canAccess(spaceId))
  const dest = drive(target.spaceId)
  const validFolder = (disk: Drive, folderId: string | undefined) => folderId === undefined ||
    disk.folders.some(folder => folder.id === folderId && (!('userId' in folder) || folder.userId === userId))
  const fail = (reason: string) => ({ results: items.map(item => failedTransfer(item, reason)), changed, conflicts })
  if (!dest || ('id' in dest && !canEdit(dest.id)) || !validFolder(dest, target.folderId))
    return fail('目标目录不可用或没有编辑权限')
  if (move && items.some(item => item.spaceId !== target.spaceId) && !request.confirmedMove)
    return fail('请先确认跨空间移动的影响')

  const names = new Set([
    ...dest.files.filter(f => f.folderId === target.folderId && (!('userId' in f) || f.userId === userId)).map(f => f.name),
    ...dest.folders.filter(f => f.parentId === target.folderId && (!('userId' in f) || f.userId === userId)).map(f => f.name),
  ].map(normalize))
  const total = (disk: Drive) => disk.files.reduce((sum, item) => sum + item.size, 0)
  let used = 'id' in dest ? shared.reduce((sum, space) => sum + total(space), 0) : total(dest)
  const updatedAt = nowIso()
  const seen = new Set<string>()
  const selected = new Set(items.filter(item => item.kind === 'folder').map(transferKey))
  const results = items.map((item): TransferResult => {
    const { name, kind, id, spaceId, folderId } = item
    const source = drive(spaceId)
    const error = (message: string) => failedTransfer(item, message)
    if (!source || ('id' in source && move && !canEdit(source.id))) return error('来源权限不足')
    const folders = source.folders.filter(f => !('userId' in f) || f.userId === userId)
    const files = source.files.filter(f => !('userId' in f) || f.userId === userId)
    const root = kind === 'folder' ? folders.find(f => f.id === id && f.parentId === folderId)
      : files.find(f => f.id === id && f.folderId === folderId)
    if (!root || root.name !== name || !validWorkspaceEntryName(name) || !validFolder(source, folderId))
      return error('来源项目已变更，请重新选择')
    const key = transferKey(item)
    const parents = new Map(folders.map(f => [f.id, f.parentId]))
    for (let parent = folderId; parent; parent = parents.get(parent)) {
      if (selected.has(transferKey({ spaceId, kind: 'folder', id: parent }))) return error('上级文件夹已选中')
    }
    if (seen.has(key)) return error('重复选择')
    seen.add(key)
    const tree = kind === 'folder' ? workspaceFolderTree(folders, id) : new Set<string>()
    if (dest === source && tree.has(target.folderId ?? '')) return error('不能放入自身或子目录')
    const sameParent = dest === source && folderId === target.folderId
    if (move && sameParent) return error('已在目标目录中')
    let nextName = name
    if (names.has(normalize(name))) {
      if (!sameParent && !request.conflict) conflicts.push(name)
      if (!sameParent && request.conflict === 'skip') return { name, status: 'skipped', detail: '同名项目已跳过', fileIds: [] }
      nextName = uniqueName(names, name, kind)
    }
    const content = files.filter(f => kind === 'file' ? f.id === id : tree.has(f.folderId ?? ''))
    const size = move && ('id' in source) === ('id' in dest) ? 0 : content.reduce((sum, file) => sum + file.size, 0)
    if (content.some(file => !Number.isSafeInteger(file.size) || file.size < 0 || file.size > workspaceFileSizeLimit))
      return error('包含大小无效或超过 1 MiB 的文件')
    if (size && used + size > workspaceTotalSizeLimit) return error('目标存储空间不足（原型上限 2 MiB）')

    const fileIds: string[] = []
    if (move && source === dest) {
      // Preserve file and folder identities so in-scope references and bindings survive.
      if (kind === 'folder') Object.assign(root, { parentId: target.folderId, name: nextName, updatedAt })
      else Object.assign(root, { folderId: target.folderId, name: nextName, updatedAt })
    } else {
      const ids = new Map([...tree].map(oldId => [oldId, makeId('folder')]))
      for (const folder of folders) {
        if (!tree.has(folder.id)) continue
        const copy = { id: ids.get(folder.id)!, name: folder.id === id ? nextName : folder.name,
          parentId: folder.id === id ? target.folderId : ids.get(folder.parentId!)!, updatedAt }
        if ('id' in dest) dest.folders.push(copy)
        else dest.folders.push({ ...copy, userId })
      }
      for (const file of content) {
        const copy = { id: makeId('file'), name: kind === 'file' ? nextName : file.name,
          folderId: kind === 'file' ? target.folderId : ids.get(file.folderId!)!, updatedAt,
          type: file.type, content: file.content, dataUrl: file.dataUrl, size: file.size }
        if ('id' in dest) dest.files.push({ ...copy, uploadedById: userId })
        else dest.files.push({ ...copy, userId, source: 'transfer' })
        fileIds.push(copy.id)
      }
      if (move) {
        const removed = new Set(content.map(file => file.id))
        if ('id' in source) {
          source.files = source.files.filter(file => !removed.has(file.id))
          source.folders = source.folders.filter(folder => !tree.has(folder.id))
        } else {
          source.files = source.files.filter(file => file.userId !== userId || !removed.has(file.id))
          source.folders = source.folders.filter(folder => folder.userId !== userId || !tree.has(folder.id))
        }
      }
    }
    used += size
    names.add(normalize(nextName))
    changed.add(target.spaceId)
    if (move) changed.add(spaceId)
    return { name, status: 'done', detail: nextName, fileIds }
  })
  return { results, changed, conflicts }
}
