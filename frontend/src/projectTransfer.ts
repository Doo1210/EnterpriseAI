import { makeId, nowIso, usePlatformStore } from '@/stores/platform'
import { useSharedWorkspacesStore } from '@/stores/sharedWorkspaces'
import { transferKey, type TransferItem } from '@/workspaceTransfer'
import { workspaceFileSizeLimit, workspaceTotalSizeLimit } from '@/workspaceTextFiles'
import { type WorkspaceDirectory } from '@/workspaceDirectory'

// 仅处理用户主动选取的文件。每次按原件 ID 重新核对个人归属或共享权限。
export function workspaceFile(item: TransferItem) {
  const files = item.spaceId
    ? useSharedWorkspacesStore().workspaces.find(space => space.id === item.spaceId)?.files
    : usePlatformStore().myFiles
  return files?.find(file => file.id === item.id)
}
export const workspaceRefId = (item: TransferItem) => 'workspace:' + transferKey(item)

export function copyWorkspaceFile(item: TransferItem) {
  const file = workspaceFile(item)
  if (!file) throw Error('文件已移除或无权读取，请重新选择。')
  if (!file.dataUrl) return new File([file.content], file.name)
  const data = file.dataUrl
  if (!data.startsWith('data:') || !data.includes(';base64,')) throw Error('无法读取该文件，请从本机上传。')
  const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), char => char.charCodeAt(0))
  return new File([bytes], file.name, { type: data.slice(5, data.indexOf(';')) })
}

export async function exportToDrive(file: File, destination: WorkspaceDirectory) {
  const platform = usePlatformStore()
  const owner = platform.currentUser.id
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(Error('压缩包读取失败。'))
    reader.readAsDataURL(file)
  })
  if (owner !== platform.currentUser.id || destination.spaceId || !platform.resolveConversationDirectory(destination)?.canWrite)
    throw Error('保存目录已失效，请重新选择。')
  if (file.size > workspaceFileSizeLimit || platform.files.reduce((sum, entry) => sum + entry.size, file.size) > workspaceTotalSizeLimit)
    throw Error('文件大小或云盘容量超出限制，请下载到本机。')
  const { folderId } = destination
  let name = file.name
  for (let n = 1; platform.workspaceDirectoryHasName(name, folderId); n++) name = file.name.slice(0, -4) + ' (' + n + ').zip'
  const ok = platform.commitWorkspaceFiles([...platform.files, {
    id: makeId('file'), userId: owner, folderId, name, content: '', type: 'document', size: file.size,
    source: 'transfer', dataUrl, updatedAt: nowIso(),
  }], platform.workspaceFolders)
  if (!ok) throw Error('保存失败，请检查云盘容量。')
  return name
}
