<script setup lang="ts">
import { useListPaging } from '@/useListPaging'
import ListPagination from '@/components/ListPagination.vue'
import { computed, defineAsyncComponent, nextTick, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Download, Search, Upload } from '@element-plus/icons-vue'
import {
  ChevronRight, ClipboardCheck, Download as DownloadIcon, Eye, FileBox, FileImage, FileSpreadsheet, FileText,
  Copy, Ellipsis, Folder, FolderInput, FolderOpen, FolderPlus, Pencil, Trash2, UsersRound, X,
} from 'lucide-vue-next'
import { ElMessage, ElTooltip } from 'element-plus'
import ConversationMarkdown from '@/components/ConversationMarkdown.vue'
import DeleteByNameDialog, { type DeleteTarget } from '@/components/DeleteByNameDialog.vue'
import EtReviewFindings from '@/components/EtReviewFindings.vue'
import SharedWorkspaceCards from '@/components/SharedWorkspaceCards.vue'
import SharedWorkspaceMembersDialog from '@/components/SharedWorkspaceMembersDialog.vue'
import WorkspaceDialog from '@/components/WorkspaceDialog.vue'
import WorkspaceTransferDialog from '@/components/WorkspaceTransferDialog.vue'
import type { TransferItem } from '@/workspaceTransfer'
import type { EtReviewVersion } from '@/components/etReviewDrawing'
import { useEtDrawingReviewStore } from '@/stores/etDrawingReview'
import { makeId, nowIso, usePlatformStore, type WorkspaceFile, type WorkspaceFolder } from '@/stores/platform'
import { etWorkspaceId, useSharedWorkspacesStore, type SharedWorkspaceFile } from '@/stores/sharedWorkspaces'
import { scenarioStatusLabels, useScenarioTaskStore } from '@/stores/scenarioTasks'
import { personalFilesName, sharedSpacesName, workspaceName, workspacePath, type WorkspaceDirectory } from '@/workspaceDirectory'
import { isWorkspaceTextFileName, workspaceTextFileAccept } from '@/workspaceTextFiles'

const EtSharedDrawingPreview = defineAsyncComponent(() => import('@/components/EtSharedDrawingPreview.vue'))

const platform = usePlatformStore()
const etReview = useEtDrawingReviewStore()
const scenarioTasks = useScenarioTaskStore()
const shared = useSharedWorkspacesStore()
const workspaceUserId = platform.currentUser.id
const route = useRoute()
const router = useRouter()
const sharedGroups = [
  { id: 'all', name: '全部' },
  { id: 'created', name: '我创建的' },
  { id: 'joined', name: '我加入的' },
] as const
type SharedGroup = typeof sharedGroups[number]['id']
const sharedScope = computed(() => route.query.scope === 'shared')
const selectedSpace = computed(() => route.query.space)
const currentSpace = computed(() => sharedScope.value
  ? shared.workspaces.find(space => space.id === selectedSpace.value) : undefined)
const isEtSpaceOpen = computed(() => currentSpace.value?.id === etWorkspaceId)
const folderQuery = computed(() => sharedScope.value ? route.query.folder ?? route.query.section : route.query.folder)
const isSharedList = computed(() => sharedScope.value && selectedSpace.value === undefined && folderQuery.value === undefined)
const requestedGroup = computed(() => sharedGroups.find(group => group.id === route.query.group)?.id)
const lastSharedGroup = ref<SharedGroup>()
const activeSharedGroup = computed(() => requestedGroup.value ?? lastSharedGroup.value ?? 'all')
watch([sharedScope, activeSharedGroup], ([isShared, group]) => {
  if (isShared) lastSharedGroup.value = group
}, { immediate: true })
const sharedLocation = computed(() => ({
  path: workspacePath,
  query: { scope: 'shared', group: activeSharedGroup.value },
}))
const spaceLocation = (space: string, folder?: string) => ({
  path: workspacePath,
  query: { ...sharedLocation.value.query, space, folder },
})
const unavailableSpace = computed(() => sharedScope.value
  && ((selectedSpace.value !== undefined && !currentSpace.value)
    || (folderQuery.value !== undefined && !currentFolder.value)))
const canEditDirectory = computed(() => !sharedScope.value || (!!currentSpace.value && !unavailableSpace.value && shared.canEdit(currentSpace.value.id)))
const currentSpacePermission = computed(() => currentSpace.value && spacePermissionLabel(currentSpace.value.id))

function spacePermissionLabel(spaceId: string, isOwner = shared.canManage(spaceId)) {
  return isOwner ? '可管理' : shared.canEdit(spaceId) ? '可编辑' : '可查看'
}

const sharedTasks = computed(() => isEtSpaceOpen.value ? scenarioTasks.tasksForObject('et-review', etWorkspaceId) : [])
type EntryIcon = WorkspaceFile['type'] | 'folder' | 'drawing' | 'task'
type EntryKind = 'file' | 'folder'
type Entry = {
  id: string
  name: string
  icon: EntryIcon
  date?: string
  size?: number
  subtitle?: string
  editableKind?: EntryKind
  open: () => void
  action?: { label: string; icon: typeof Pencil }
}
type EditableEntry = Entry & { editableKind: EntryKind }
const renameAction = { id: 'rename', label: '重命名' } as const
const deleteAction = { id: 'delete', label: '删除' } as const
type EntryAction = typeof renameAction | typeof deleteAction
const entryMutation = shallowRef<{ action: EntryAction; entry: EditableEntry }>()
const entryKindLabel = computed(() => entryMutation.value?.entry.editableKind === 'folder' ? '文件夹' : '文件')
const entryDialogOpen = computed({
  get: () => !!entryMutation.value,
  set: (open: boolean) => { if (!open) entryMutation.value = undefined },
})
const renameName = ref('')
const selected = ref<string[]>([])
const transfer = shallowRef<{ action: 'copy' | 'move'; directory: WorkspaceDirectory; items: TransferItem[] }>()
const entryError = ref('')
const directorySearch = ref('')
const sharedSearch = ref({ all: '', created: '', joined: '' })
const search = computed({
  get: () => isSharedList.value ? sharedSearch.value[activeSharedGroup.value] : directorySearch.value,
  set: (keyword: string) => {
    if (isSharedList.value) sharedSearch.value[activeSharedGroup.value] = keyword
    else directorySearch.value = keyword
  },
})
const searchKeyword = computed(() => search.value.trim().toLocaleLowerCase())
const compactSearchOpen = ref(false)
const searchInput = ref<{ focus: () => void }>()
const searchToggle = ref<HTMLButtonElement>()
const fileInput = ref<HTMLInputElement>()
const address = ref<HTMLElement>()
const previewId = ref('')
const previewOpen = ref(false)
const checklistId = ref('')
const drawingPreview = ref<{ version: EtReviewVersion; indices?: number[] }>()
const previewDrawingFile = computed(() => drawingPreview.value && etReview.drawingFor(drawingPreview.value.version))
const checklistPreview = computed(() => isEtSpaceOpen.value ? etReview.confirmed.find(item => item.id === checklistId.value) : undefined)
const sharedPreviewOpen = computed({
  get: () => isEtSpaceOpen.value && !!(drawingPreview.value || checklistPreview.value),
  set: (open: boolean) => {
    if (open) return
    checklistId.value = ''
    drawingPreview.value = undefined
  },
})
const uploading = ref(false)
type SpaceCardAction = 'edit' | 'members' | 'leave'
const deletingSpace = ref<DeleteTarget>()
const spaceAction = shallowRef<{ kind: 'create' } | { kind: SpaceCardAction; spaceId: string; startAdding?: boolean }>()
const spaceActionTitles = {
  create: '新建共享空间', edit: '编辑空间信息', leave: '退出共享空间',
}
const spaceSubmitLabels = {
  create: '完成', edit: '保存', leave: '退出空间',
}
const actionSpace = computed(() => {
  const action = spaceAction.value
  if (action && action.kind !== 'create') return shared.workspaces.find(space => space.id === action.spaceId)
})
const spaceDialogOpen = computed({
  get: () => !!spaceAction.value,
  set: (open: boolean) => { if (!open) spaceAction.value = undefined },
})
const spaceName = ref('')
const spaceDescription = ref('')
const spaceSubmitDisabled = computed(() => {
  const action = spaceAction.value?.kind
  if (action !== 'create' && action !== 'edit') return false
  const name = spaceName.value.trim()
  if (!name) return true
  if (action === 'create') return false
  const space = actionSpace.value
  return !space || (name === space.name && spaceDescription.value.trim() === space.description)
})
const spaceError = ref('')
const folderDialog = ref(false)
const folderName = ref('')
const folderError = ref('')
const personalPreview = computed(() => !sharedScope.value ? platform.myFiles.find(file => file.id === previewId.value) : undefined)
const preview = computed(() => sharedScope.value
  ? currentSpace.value?.files.find(file => file.id === previewId.value) : personalPreview.value)
const previewDxf = computed(() => !!preview.value?.content && /\.dxf$/i.test(preview.value.name))
const previewContext = computed(() => {
  const file = preview.value
  if (file) return [typeLabels[file.type], displaySize(file.size), personalPreview.value ? sourceLabels[personalPreview.value.source] : '共享文件'].join(' · ')
})
const sharedPreviewContext = computed(() => {
  if (drawingPreview.value) return [etWorkspaceId, drawingPreview.value.version].join(' · ')
  const checklist = checklistPreview.value
  if (checklist) return [etWorkspaceId, checklist.version, checklist.scope, checklist.authorName + '确认', modifiedDate.format(new Date(checklist.confirmedAt))].join(' · ')
})
const foldersById = computed(() => new Map((sharedScope.value ? currentSpace.value?.folders ?? [] : platform.myFolders)
  .map(folder => [folder.id, folder])))
const currentFolder = computed(() => typeof folderQuery.value === 'string' ? foldersById.value.get(folderQuery.value) : undefined)
const currentFolderId = computed(() => currentFolder.value?.id)
function folderPath(folderId?: string) {
  const parents: FolderEntry[] = []
  const visited = new Set<string>()
  for (let folder = foldersById.value.get(folderId ?? ''); folder && !visited.has(folder.id); folder = foldersById.value.get(folder.parentId ?? '')) {
    parents.push(folder)
    visited.add(folder.id)
  }
  return parents.reverse()
}
const breadcrumbs = computed(() => folderPath(currentFolderId.value))
const directoryRootName = computed(() => currentSpace.value?.name ?? personalFilesName)
const directoryPath = computed(() => [directoryRootName.value, ...breadcrumbs.value.map(folder => folder.name)].join(' / '))
const typeLabels: Record<WorkspaceFile['type'], string> = { document: '文档', sheet: '表格', pdf: 'PDF', text: '文本', image: '图片' }
const sourceLabels: Record<WorkspaceFile['source'], string> = { assistant: '助理产物', upload: '个人上传', sample: '示例资料', coding: 'Coding 工作台', transfer: '工作空间' }
const fileIcons = {
  document: FileText, sheet: FileSpreadsheet, pdf: FileText, text: FileText, image: FileImage,
  folder: Folder, drawing: FileBox, task: ClipboardCheck,
} satisfies Record<EntryIcon, typeof FileText>
const modifiedDate = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
type FolderEntry = Pick<WorkspaceFolder, 'id' | 'name' | 'parentId' | 'updatedAt'>

function folderEntries(folders: FolderEntry[]): Entry[] {
  return folders
    .filter(folder => folder.parentId === currentFolderId.value)
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    .map(folder => ({
      id: folder.id, name: folder.name, icon: 'folder', date: folder.updatedAt,
      editableKind: 'folder',
      open: () => openFolder(folder.id),
    }))
}

const personalEntries = computed<Entry[]>(() => {
  const files = platform.myFiles.filter(file => file.folderId === currentFolderId.value)
  return [
    ...folderEntries(platform.myFolders),
    ...files.map(file => ({
      id: file.id, name: file.name, icon: file.type, date: file.updatedAt,
      editableKind: 'file' as const,
      size: file.size, open: () => showFile(file),
    })),
  ]
})

function sharedFileEntry(file: SharedWorkspaceFile): Entry {
  const entry: Entry = {
    id: file.id, name: file.name, icon: file.type, date: file.updatedAt,
    editableKind: 'file', size: file.size, open: () => showFile(file),
  }
  if (!isEtSpaceOpen.value) return entry
  const version = file.id
  if (version === 'V1' || version === 'V2') {
    entry.icon = 'drawing'
    entry.subtitle = version === 'V1' ? '初始版本' : etReview.release ? '已发布' : '待发布'
  } else {
    entry.subtitle = etReview.confirmed.find(item => item.id === file.id)?.scope
  }
  return entry
}

const sharedEntries = computed<Entry[]>(() => {
  const space = currentSpace.value
  if (!space || unavailableSpace.value) return []
  return [
    ...folderEntries(space.folders),
    ...space.files.filter(file => file.folderId === currentFolderId.value).map(sharedFileEntry),
    ...(currentFolderId.value === 'deliveries' ? sharedTasks.value.map((task): Entry => ({
      id: task.id, name: task.title + ' · ' + task.objectVersion, icon: 'task',
      date: task.writtenAt ?? task.updatedAt, subtitle: task.writtenAt ? '已写回' : scenarioStatusLabels[task.status],
      open: () => { void router.push({ name: 'scenario-task', params: { taskId: task.id } }) },
      action: { label: '查看', icon: Eye },
    })) : []),
  ]
})

const sharedCards = computed(() => {
  const group = activeSharedGroup.value
  return shared.workspaces
    .filter(space => group === 'all' || (space.creatorId === platform.currentUser.id) === (group === 'created'))
    .map(space => {
      const isEt = space.id === etWorkspaceId
      const isOwner = shared.canManage(space.id)
      const updatedAt = isEt
        ? [space.updatedAt, etReview.confirmed[0]?.confirmedAt ?? '', etReview.release?.publishedAt ?? '',
          ...scenarioTasks.tasksForObject('et-review', etWorkspaceId).map(task => task.writtenAt ?? ''),
        ].sort((a, b) => b.localeCompare(a))[0]
        : space.updatedAt
      return {
        id: space.id, name: space.name, description: space.description, updatedAt, isOwner,
        ownerName: platform.users.find(user => user.id === space.creatorId)?.name ?? '未知成员',
        permission: spacePermissionLabel(space.id, isOwner),
        memberCount: space.members.length + 1,
        fileCount: space.files.length,
        to: spaceLocation(space.id),
      }
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
})

const filteredCards = computed(() => sharedCards.value.filter(card =>
  card.name.toLocaleLowerCase().includes(searchKeyword.value)
  || card.ownerName.toLocaleLowerCase().includes(searchKeyword.value)
  || (card.id === etWorkspaceId && etWorkspaceId.toLocaleLowerCase().includes(searchKeyword.value))))
const directoryEntries = computed(() => sharedScope.value ? sharedEntries.value : personalEntries.value)
const filteredEntries = computed(() => directoryEntries.value.filter(entry => entry.name.toLocaleLowerCase().includes(searchKeyword.value)))
const entryKey = (entry: Entry) => entry.editableKind + ':' + entry.id
const selectable = computed(() => filteredEntries.value.filter(entry => entry.editableKind))
const selection = computed(() => selectable.value.filter(entry => selected.value.includes(entryKey(entry))))
const allSelected = computed(() => !!selectable.value.length && selection.value.length === selectable.value.length)
watch(searchKeyword, () => { selected.value = [] })

function startTransfer(action: 'copy' | 'move', entries: Entry[]) {
  if (unavailableSpace.value || (action === 'move' && !canEditDirectory.value)) return
  const directory = { spaceId: currentSpace.value?.id, folderId: currentFolderId.value }
  const items = entries.flatMap(entry => entry.editableKind
    ? [{ ...directory, kind: entry.editableKind, id: entry.id, name: entry.name }] : [])
  if (items.length) transfer.value = { action, directory, items }
}

function downloadEntry(entry: Entry) {
  const file = (currentSpace.value?.files ?? platform.myFiles).find(file => file.id === entry.id)
  if (file) download(file)
}
const visibleCount = computed(() => isSharedList.value ? filteredCards.value.length : filteredEntries.value.length)
const totalCount = computed(() => isSharedList.value ? sharedCards.value.length : directoryEntries.value.length)
const emptyMessage = computed(() => {
  if (unavailableSpace.value) return '当前共享目录不可用'
  if (searchKeyword.value) return isSharedList.value ? '没有找到匹配的共享空间' : '没有找到匹配的项目'
  if (!sharedScope.value) return '此文件夹为空'
  if (isSharedList.value) {
    if (activeSharedGroup.value === 'all') return '暂无共享空间'
    return activeSharedGroup.value === 'created' ? '你还没有创建共享空间' : '你还没有加入共享空间'
  }
  return '此文件夹为空'
})

watch([sharedScope, currentFolderId, activeSharedGroup, selectedSpace, () => currentSpace.value?.id], () => {
  directorySearch.value = ''
  compactSearchOpen.value = false
  folderDialog.value = false
  spaceAction.value = undefined
  deletingSpace.value = undefined
  previewOpen.value = false
  checklistId.value = ''
  drawingPreview.value = undefined
  entryMutation.value = undefined
  selected.value = []
  transfer.value = undefined
  void nextTick(revealCurrentFolder)
}, { immediate: true })

watch(canEditDirectory, allowed => {
  if (allowed) return
  folderDialog.value = false
  entryMutation.value = undefined
})

watch(address, (element, _, onCleanup) => {
  if (!element) return
  const observer = new ResizeObserver(revealCurrentFolder)
  observer.observe(element)
  onCleanup(() => observer.disconnect())
})

watch([() => route.query.file, currentFolderId, sharedScope, () => currentSpace.value?.id], ([fileId, folderId, isShared], [previousFileId]) => {
  if (route.path !== workspacePath) return
  if (typeof fileId !== 'string') {
    if (previousFileId === previewId.value) previewOpen.value = false
    return
  }
  const files = isShared ? currentSpace.value?.files ?? [] : platform.myFiles
  const file = files.find(item => item.id === fileId && item.folderId === folderId)
  if (file) showFile(file)
  else previewOpen.value = false
}, { immediate: true })

function revealCurrentFolder() {
  if (address.value) address.value.scrollLeft = address.value.scrollWidth
}

function selectSharedGroup(group?: SharedGroup) {
  // 手动切换范围时恢复各自的搜索词，点清除时只移除范围限制。
  if (!group) sharedSearch.value.all = search.value
  void router.push({ path: workspacePath, query: { ...sharedLocation.value.query, group: group ?? 'all' } })
}

function openFolder(id?: string) {
  if (sharedScope.value) {
    if (currentSpace.value) void router.push(spaceLocation(currentSpace.value.id, id))
  } else {
    void router.push({ path: workspacePath, query: { folder: id } })
  }
}

function openSharedDrawing(version: EtReviewVersion, indices?: number[]) {
  if (!isEtSpaceOpen.value) return
  if (!etReview.drawingFor(version)) return ElMessage.warning('原图纸已移出共享空间或被删除。')
  drawingPreview.value = { version, indices }
}

async function toggleCompactSearch() {
  compactSearchOpen.value = !compactSearchOpen.value
  if (!compactSearchOpen.value && !isSharedList.value) directorySearch.value = ''
  await nextTick()
  if (compactSearchOpen.value) searchInput.value?.focus()
  else searchToggle.value?.focus()
}

function newSpace() {
  spaceName.value = ''
  spaceDescription.value = ''
  spaceError.value = ''
  spaceAction.value = { kind: 'create' }
}

function openSpaceAction(kind: SpaceCardAction | 'delete', spaceId: string) {
  if (kind === 'members') {
    if (shared.canAccess(spaceId)) spaceAction.value = { kind, spaceId }
    return
  }
  const space = sharedCards.value.find(card => card.id === spaceId)
  if (!isSharedList.value || !space || (space.isOwner ? kind === 'leave' : kind !== 'leave')) return
  if (kind === 'delete') {
    deletingSpace.value = { id: spaceId, name: space.name }
    return
  }
  spaceName.value = space.name
  spaceDescription.value = space.description
  spaceError.value = ''
  spaceAction.value = { kind, spaceId }
}

function submitSpaceAction(addMembers = false) {
  const action = spaceAction.value
  if (!isSharedList.value || !action || action.kind === 'members' || spaceSubmitDisabled.value) return
  switch (action.kind) {
    case 'create': {
      const spaceId = shared.createWorkspace(spaceName.value, [], spaceDescription.value)
      if (!spaceId) {
        spaceError.value = '无法创建空间，请检查名称是否有效或与已有空间重名'
        return
      }
      ElMessage.success('共享空间已创建')
      spaceAction.value = addMembers ? { kind: 'members', spaceId, startAdding: true } : undefined
      return
    }
    case 'edit':
      if (!shared.updateWorkspaceInfo(action.spaceId, spaceName.value, spaceDescription.value)) {
        spaceError.value = '无法保存，请检查空间名称是否有效、是否重名及当前管理权限'
        return
      }
      ElMessage.success('空间信息已更新')
      break
    case 'leave':
      if (!shared.leaveWorkspace(action.spaceId)) {
        spaceError.value = '无法退出空间，请检查成员状态'
        return
      }
      ElMessage.success('已退出空间')
      break
  }
  spaceAction.value = undefined
}

function newFolder() {
  if (!canEditDirectory.value) return
  folderName.value = ''
  folderError.value = ''
  folderDialog.value = true
}

function createFolder() {
  if (!canEditDirectory.value) return
  const name = folderName.value.trim()
  if (!name) {
    folderError.value = '请输入文件夹名称'
    return
  }
  const created = currentSpace.value
    ? shared.createFolder(currentSpace.value.id, name, currentFolderId.value)
    : platform.createWorkspaceFolder(name, currentFolderId.value)
  if (!created) {
    folderError.value = '名称无效或当前目录已有同名项目'
    return
  }
  search.value = ''
  folderDialog.value = false
}

function canChangeEntry(entry: Entry): entry is EditableEntry {
  return canEditDirectory.value && !!entry.editableKind
}

function openEntryMutation(action: EntryAction, entry: Entry) {
  if (!canChangeEntry(entry)) return
  renameName.value = entry.name
  entryError.value = ''
  entryMutation.value = { action, entry }
}

function commitEntryMutation() {
  const mutation = entryMutation.value
  if (!mutation || !canEditDirectory.value) return
  const { action, entry } = mutation
  if (!directoryEntries.value.some(item => item.id === entry.id && item.editableKind === entry.editableKind)) {
    entryError.value = '当前目录已找不到此项目'
    return
  }

  const kind = entry.editableKind
  const spaceId = currentSpace.value?.id
  let changed: boolean
  switch (action.id) {
    case 'rename': {
      const name = renameName.value.trim()
      changed = spaceId
        ? shared.renameEntry(spaceId, kind, entry.id, name)
        : platform.renameWorkspaceEntry(kind, entry.id, name)
      if (!changed) entryError.value = '名称无效或当前目录已有同名项目'
      break
    }
    case 'delete':
      changed = spaceId ? shared.deleteEntry(spaceId, kind, entry.id) : platform.deleteWorkspaceEntry(kind, entry.id)
      if (!changed) entryError.value = '暂时无法删除该项目，请刷新后重试'
      break
  }
  if (changed) {
    entryMutation.value = undefined
    ElMessage.success('已' + action.label)
  }
}

function getType(file: File): WorkspaceFile['type'] {
  if (/\.dxf$/i.test(file.name)) return 'document'
  if (file.type.startsWith('image/')) return 'image'
  if (/\.pdf$/i.test(file.name)) return 'pdf'
  if (/\.(csv|tsv|xlsx?|ods)$/i.test(file.name)) return 'sheet'
  if (isWorkspaceTextFileName(file.name) || file.type.startsWith('text/')) return 'text'
  return 'document'
}

function readDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('文件读取失败'))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

async function upload(event: Event) {
  const input = event.target as HTMLInputElement
  const selected = Array.from(input.files ?? [])
  input.value = ''
  if (!canEditDirectory.value) return
  const userId = platform.currentUser.id
  const spaceId = currentSpace.value?.id
  const folderId = currentFolderId.value
  let added = 0
  uploading.value = true
  try {
    for (const file of selected) {
      if (platform.currentUser.id !== userId) break
      if (file.size > 1024 * 1024 || (!spaceId && platform.files.reduce((total, item) => total + item.size, 0) + file.size > 2 * 1024 * 1024)) {
        ElMessage.warning(file.name + ' 超出原型本地存储限制')
        continue
      }
      const type = getType(file)
      const readable = type === 'text' || /\.(csv|tsv)$/i.test(file.name)
      try {
        const content = readable ? await file.text() : ''
        const dataUrl = readable ? undefined : await readDataUrl(file)
        if (platform.currentUser.id !== userId) break
        const data = {
          folderId,
          name: file.name,
          type,
          size: file.size,
          content,
          ...(dataUrl ? { dataUrl } : {}),
        }
        if (spaceId) {
          if (!shared.addFile(spaceId, data)) {
            ElMessage.warning('无法上传 ' + file.name + '，请检查权限、重名或存储空间')
            continue
          }
        } else {
          if (platform.workspaceDirectoryHasName(file.name, folderId) || (folderId && !platform.myFolders.some(folder => folder.id === folderId))) {
            ElMessage.warning('无法上传 ' + file.name + '，请检查重名或当前目录')
            continue
          }
          platform.files.push({ ...data, id: makeId('file'), userId, updatedAt: nowIso(), source: 'upload' })
        }
        added += 1
      } catch {
        ElMessage.error('无法读取 ' + file.name)
      }
    }
  } finally {
    uploading.value = false
  }
  if (added) ElMessage.success('已上传 ' + added + ' 个文件')
}

function showFile(file: WorkspaceFile | SharedWorkspaceFile) {
  if (isEtSpaceOpen.value) {
    if (file.id === 'V1' || file.id === 'V2') return openSharedDrawing(file.id)
    if (etReview.confirmed.some(item => item.id === file.id)) {
      checklistId.value = file.id
      return
    }
  }
  previewId.value = file.id
  previewOpen.value = true
}

function clearPreviewLocation() {
  if (platform.currentUser.id === workspaceUserId && route.path === workspacePath && route.query.file === previewId.value) {
    void router.replace({ path: route.path, query: { ...route.query, file: undefined } })
  }
}

function download(file: WorkspaceFile | SharedWorkspaceFile) {
  const url = file.dataUrl ?? URL.createObjectURL(new Blob([file.content], { type: 'text/plain;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = file.name
  anchor.click()
  if (!file.dataUrl) setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function displaySize(bytes: number) {
  if (bytes < 1024) return bytes + ' B'
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 }).format(bytes / 1024) + ' KB'
}

const paging = useListPaging({
  directory: 'Workspace', total: () => filteredCards.value.length,
  filters: () => [activeSharedGroup.value, sharedSearch.value[activeSharedGroup.value]],
})
</script>

<template>
  <section class="page-surface page-with-control-inset list-page workspace-page" aria-labelledby="workspace-title">
    <header class="page-controls workspace-toolbar" :class="{ 'is-searching': compactSearchOpen }">
      <div class="page-title-row">
        <h1 id="workspace-title">{{ workspaceName }}</h1>
      </div>
      <div class="page-tab-toolbar workspace-directory-toolbar">
        <nav class="page-segments" :aria-label="`${workspaceName}页签`">
          <RouterLink :to="sharedScope ? workspacePath : route.fullPath" custom v-slot="{ href, navigate }">
            <a class="page-segment" :href="href" :aria-current="!sharedScope ? 'page' : undefined" @click="navigate">
              {{ personalFilesName }}
            </a>
          </RouterLink>
          <RouterLink :to="sharedScope ? route.fullPath : sharedLocation" custom v-slot="{ href, navigate }">
            <a class="page-segment" :href="href" :aria-current="sharedScope ? 'page' : undefined" @click="navigate">
              {{ sharedSpacesName }}
            </a>
          </RouterLink>
        </nav>
        <el-select v-if="isSharedList" class="shared-scope-filter filter-field" :model-value="activeSharedGroup" aria-label="空间范围"
          :clearable="activeSharedGroup !== 'all'" @update:model-value="selectSharedGroup">
          <el-option v-for="group in sharedGroups" :key="group.id" :value="group.id" :label="group.name" />
        </el-select>
        <el-input ref="searchInput" class="directory-search filter-field" v-model="search" :prefix-icon="Search"
          :placeholder="isSharedList ? '搜索共享空间' : '搜索当前目录'"
          :aria-label="isSharedList ? '搜索共享空间' : '搜索当前目录'"
          clearable @keydown.esc="compactSearchOpen && toggleCompactSearch()" />
        <button ref="searchToggle" type="button" class="icon-button compact-search-toggle"
          :class="{ 'has-filter': searchKeyword }"
          :aria-label="compactSearchOpen ? '关闭搜索' : searchKeyword ? '打开搜索（已筛选）' : '打开搜索'"
          :title="compactSearchOpen ? '关闭搜索' : searchKeyword ? '打开搜索（已筛选）' : '打开搜索'"
          :aria-expanded="compactSearchOpen" @click="toggleCompactSearch">
          <component :is="compactSearchOpen ? X : Search" :size="16" aria-hidden="true" />
        </button>
        <span v-if="isSharedList" class="muted shared-total">{{ filteredCards.length }} 个空间</span>
        <div class="page-toolbar-controls workspace-actions">
          <el-button v-if="isSharedList" :icon="FolderPlus" @click="newSpace">{{ spaceActionTitles.create }}</el-button>
          <template v-else-if="canEditDirectory || (currentSpace && !unavailableSpace)">
            <el-button v-if="currentSpace" :icon="UsersRound" aria-haspopup="dialog" @click="openSpaceAction('members', currentSpace.id)">
              {{ shared.canManage(currentSpace.id) ? '管理成员' : '查看成员' }}
            </el-button>
            <ElTooltip :disabled="canEditDirectory" :trigger="['hover', 'focus']" placement="top" content="新建文件夹需要编辑权限">
              <el-button :icon="FolderPlus" :aria-disabled="!canEditDirectory || undefined" @click="newFolder">新建文件夹</el-button>
            </ElTooltip>
            <ElTooltip :disabled="canEditDirectory" :trigger="['hover', 'focus']" placement="top" content="上传文件需要编辑权限">
              <el-button :icon="Upload" :loading="uploading" :aria-disabled="!canEditDirectory || undefined"
                @click="canEditDirectory && fileInput?.click()">上传文件</el-button>
            </ElTooltip>
            <input v-if="canEditDirectory" ref="fileInput" type="file" multiple hidden
              :accept="`image/*,.xlsx,.xls,.ods,.pdf,.doc,.docx,.ppt,.pptx,.dxf,${workspaceTextFileAccept}`" @change="upload" />
          </template>
        </div>
      </div>
    </header>

    <nav v-if="sharedScope ? !isSharedList : currentFolder" class="folder-address" aria-label="当前文件目录">
      <div ref="address" class="directory-path">
        <template v-if="sharedScope">
          <RouterLink :to="sharedLocation" class="directory-path-item">{{ sharedSpacesName }}</RouterLink>
          <template v-if="currentSpace">
            <ChevronRight class="directory-path-separator" :size="13" aria-hidden="true" />
            <span class="directory-space">
              <button v-if="currentFolder" type="button" class="directory-path-item" :title="currentSpace.name" @click="openFolder()">{{ currentSpace.name }}</button>
              <span v-else class="directory-path-item directory-path-current" :title="currentSpace.name" aria-current="location">{{ currentSpace.name }}</span>
              <span class="workspace-permission-badge" title="我的权限">{{ currentSpacePermission }}</span>
            </span>
          </template>
        </template>
        <button v-else type="button" class="directory-path-item" @click="openFolder()">{{ personalFilesName }}</button>
        <template v-for="(folder, index) in breadcrumbs" :key="folder.id">
          <ChevronRight class="directory-path-separator" :size="13" aria-hidden="true" />
          <span v-if="index === breadcrumbs.length - 1" class="directory-path-item directory-path-current" :title="folder.name" aria-current="location">{{ folder.name }}</span>
          <button v-else type="button" class="directory-path-item" :title="folder.name" @click="openFolder(folder.id)">{{ folder.name }}</button>
        </template>
      </div>
    </nav>

    <SharedWorkspaceCards v-if="isSharedList && filteredCards.length" :ref="paging.bind" class="list-scroll" :cards="paging.slice(filteredCards)" @action="openSpaceAction" />
    <div v-else-if="!isSharedList && filteredEntries.length" class="workspace-directory list-scroll" :aria-label="sharedScope ? '共享目录' : '个人文件'">
      <div class="file-table">
        <div class="file-row file-head list-head">
          <input v-if="selectable.length" type="checkbox" aria-label="全选当前目录项目" :checked="allSelected"
            :indeterminate="selection.length > 0 && !allSelected" @change="selected = allSelected ? [] : selectable.map(entryKey)" />
          <span v-else></span>
          <div v-if="selection.length" class="batch-actions">
            <span>已选 {{ selection.length }} 项</span>
            <el-button text type="primary" :icon="Copy" @click="startTransfer('copy', selection)">复制到</el-button>
            <el-button v-if="canEditDirectory" text type="primary" :icon="FolderInput" @click="startTransfer('move', selection)">移动到</el-button>
            <button type="button" class="icon-button" aria-label="取消选择" @click="selected = []"><X :size="15" /></button>
          </div>
          <template v-else>
            <span>名称</span><span class="file-date">修改日期</span><span class="file-size">大小</span><span class="file-actions">操作</span>
          </template>
        </div>
        <article v-for="entry in filteredEntries" :key="entry.icon + '-' + entry.id" class="file-row" :class="{ 'is-selected': selected.includes(entryKey(entry)) }">
          <input v-if="entry.editableKind" v-model="selected" type="checkbox" :value="entryKey(entry)" :aria-label="'选择 ' + entry.name" />
          <span v-else></span>
          <button type="button" class="file-name" :title="entry.name"
            :aria-label="entry.icon === 'folder' ? entry.name + ' 文件夹' : entry.name" @click="entry.open()">
            <span class="file-icon" :class="'type-' + entry.icon" aria-hidden="true"><component :is="fileIcons[entry.icon]" /></span>
            <span class="file-name-text">
              <span class="file-label">{{ entry.name }}</span>
              <span v-if="entry.subtitle" class="file-subtitle">{{ entry.subtitle }}</span>
            </span>
          </button>
          <time v-if="entry.date" class="file-date" :datetime="entry.date">{{ modifiedDate.format(new Date(entry.date)) }}</time>
          <span v-else class="file-date">—</span>
          <span class="file-size">{{ entry.size !== undefined ? displaySize(entry.size) : '—' }}</span>
          <div class="file-actions">
            <button v-if="entry.action" type="button" class="icon-button file-action" :title="entry.action.label"
              :aria-label="entry.action.label + ' ' + entry.name" @click="entry.open()">
              <component :is="entry.action.icon" :size="16" aria-hidden="true" />
            </button>
            <el-dropdown v-if="entry.editableKind" trigger="click" placement="bottom-end" :show-arrow="false">
              <button type="button" class="icon-button file-action" :aria-label="'更多操作：' + entry.name" title="更多操作">
                <Ellipsis :size="17" />
              </button>
              <template #dropdown>
                <el-dropdown-menu>
                  <template v-if="entry.editableKind === 'file'">
                    <el-dropdown-item :icon="Eye" @click="entry.open()">预览</el-dropdown-item>
                    <el-dropdown-item :icon="DownloadIcon" @click="downloadEntry(entry)">下载</el-dropdown-item>
                  </template>
                  <el-dropdown-item v-if="canEditDirectory" :icon="Pencil" @click="openEntryMutation(renameAction, entry)">重命名</el-dropdown-item>
                  <el-dropdown-item :icon="Copy" @click="startTransfer('copy', [entry])">复制到</el-dropdown-item>
                  <el-dropdown-item v-if="canEditDirectory" :icon="FolderInput" @click="startTransfer('move', [entry])">移动到</el-dropdown-item>
                  <el-dropdown-item v-if="canEditDirectory" :icon="Trash2" divided @click="openEntryMutation(deleteAction, entry)">删除</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>
        </article>
      </div>
    </div>
    <div v-else class="empty">
      <span class="empty-icon"><FolderOpen :size="24" aria-hidden="true" /></span>
      <p>{{ emptyMessage }}</p>
    </div>

    <ListPagination v-if="isSharedList" :paging="paging" />
    <p class="workspace-status" role="status">
      {{ searchKeyword ? visibleCount + ' / ' + totalCount : totalCount }} {{ isSharedList ? '个空间' : '项' }}
    </p>

    <SharedWorkspaceMembersDialog v-if="spaceAction?.kind === 'members'" v-model="spaceDialogOpen"
      :space-id="spaceAction.spaceId" :start-adding="spaceAction.startAdding" />
    <template v-else-if="isSharedList">
      <DeleteByNameDialog v-model="deletingSpace" kind="共享空间" :remove="shared.deleteWorkspace" />
      <WorkspaceDialog v-model="spaceDialogOpen" :title="spaceAction ? spaceActionTitles[spaceAction.kind] : ''">
        <el-form v-if="spaceAction" id="workspace-space-form" class="workspace-dialog-form" label-position="top" @submit.prevent="submitSpaceAction()">
          <template v-if="spaceAction.kind === 'create' || spaceAction.kind === 'edit'">
            <el-form-item label="空间名称">
              <el-input v-model="spaceName" placeholder="请输入空间名称" aria-label="空间名称" @input="spaceError = ''" />
            </el-form-item>
            <el-form-item label="空间描述（选填）">
              <el-input v-model="spaceDescription" type="textarea" :autosize="{ minRows: 2, maxRows: 4 }" resize="none"
                placeholder="简要说明空间用途或存放的资料" aria-label="空间描述" @input="spaceError = ''" />
            </el-form-item>
          </template>
          <template v-else>
            <p class="workspace-dialog-subject">退出「{{ actionSpace?.name ?? spaceName }}」？</p>
            <p class="workspace-dialog-note">再次访问需要创建者重新邀请。你上传的文件会留在空间内。</p>
          </template>
          <p v-if="spaceError" class="workspace-dialog-error" role="alert">{{ spaceError }}</p>
        </el-form>
        <template v-if="spaceAction" #footer>
          <el-button :class="{ 'create-space-cancel': spaceAction.kind === 'create' }" @click="spaceDialogOpen = false">取消</el-button>
          <el-button native-type="submit" form="workspace-space-form"
            :type="spaceAction.kind === 'create' ? 'default' : 'primary'"
            :disabled="spaceSubmitDisabled">
            {{ spaceSubmitLabels[spaceAction.kind] }}
          </el-button>
          <el-button v-if="spaceAction.kind === 'create'" type="primary" :disabled="spaceSubmitDisabled"
            @click="submitSpaceAction(true)">添加成员</el-button>
        </template>
      </WorkspaceDialog>
    </template>

    <WorkspaceTransferDialog v-if="transfer" :initial="transfer" @close="transfer = undefined; selected = []" />
    <WorkspaceDialog v-model="entryDialogOpen" :title="entryMutation ? entryMutation.action.label + entryKindLabel : ''" :context="directoryPath">
      <el-form v-if="entryMutation" id="workspace-entry-form" class="workspace-dialog-form" label-position="top" @submit.prevent="commitEntryMutation">
        <el-form-item v-if="entryMutation.action.id === 'rename'" :label="entryKindLabel + '名称'">
          <el-input v-model="renameName" :aria-label="entryKindLabel + '名称'" placeholder="输入新名称" @input="entryError = ''" />
        </el-form-item>
        <template v-else>
          <p class="workspace-dialog-subject">删除「{{ entryMutation.entry.name }}」？</p>
          <p v-if="entryMutation.entry.editableKind === 'folder'" class="workspace-dialog-warning">文件夹内的文件和子文件夹将一并删除。</p>
        </template>
        <p v-if="entryError" class="workspace-dialog-error" role="alert">{{ entryError }}</p>
      </el-form>
      <template v-if="entryMutation" #footer>
        <el-button @click="entryDialogOpen = false">取消</el-button>
        <el-button native-type="submit" form="workspace-entry-form" :type="entryMutation.action.id === 'delete' ? 'danger' : 'primary'"
          :disabled="entryMutation.action.id === 'rename' && (!renameName.trim() || renameName.trim() === entryMutation.entry.name)">
          {{ entryMutation.action.id === 'rename' ? '保存' : '删除' + entryKindLabel }}
        </el-button>
      </template>
    </WorkspaceDialog>

    <WorkspaceDialog v-if="canEditDirectory" v-model="folderDialog" title="新建文件夹" :context="directoryPath">
      <el-form id="workspace-folder-form" class="workspace-dialog-form" label-position="top" @submit.prevent="createFolder">
        <el-form-item label="文件夹名称">
          <el-input v-model="folderName" placeholder="请输入文件夹名称" aria-label="文件夹名称" @input="folderError = ''" />
        </el-form-item>
        <p v-if="folderError" class="workspace-dialog-error" role="alert">{{ folderError }}</p>
      </el-form>
      <template #footer>
        <el-button @click="folderDialog = false">取消</el-button>
        <el-button type="primary" native-type="submit" form="workspace-folder-form" :disabled="!folderName.trim()">创建</el-button>
      </template>
    </WorkspaceDialog>

    <WorkspaceDialog v-model="previewOpen" :title="preview?.name ?? '文件详情'" :context="previewContext" :width="previewDxf ? 940 : 586" @closed="clearPreviewLocation">
      <template v-if="preview">
        <EtSharedDrawingPreview v-if="previewDxf" :file="preview" />
        <img v-else-if="preview.type === 'image' && preview.dataUrl" class="preview-image" :src="preview.dataUrl" :alt="preview.name" />
        <ConversationMarkdown v-else-if="preview.content && /\.(?:md|markdown)$/i.test(preview.name)" class="preview-markdown" :text="preview.content" />
        <pre v-else-if="preview.content" class="preview-content">{{ preview.content }}</pre>
        <p v-else class="preview-content">可下载此文件后查看。</p>
      </template>
      <template #footer>
        <el-button @click="previewOpen = false">关闭</el-button>
        <el-button v-if="preview" type="primary" :icon="Download" @click="download(preview)">下载</el-button>
      </template>
    </WorkspaceDialog>

    <WorkspaceDialog v-if="sharedScope" v-model="sharedPreviewOpen"
      :title="previewDrawingFile?.name ?? currentSpace?.files.find(file => file.id === checklistId)?.name ?? '出图检查清单'"
      :parent="drawingPreview && checklistPreview
        ? { label: '出图检查清单', action: () => { drawingPreview = undefined } } : undefined"
      :context="sharedPreviewContext" :width="drawingPreview ? 940 : 586" destroy-on-close>
      <template v-if="previewDrawingFile && isEtSpaceOpen">
        <EtSharedDrawingPreview :file="previewDrawingFile" :indices="drawingPreview?.indices" />
      </template>
      <template v-else-if="checklistPreview">
        <EtReviewFindings :findings="checklistPreview.findings" locate-label="定位图纸" @locate="openSharedDrawing(checklistPreview.version, $event)" />
      </template>
      <template #footer>
        <el-button @click="sharedPreviewOpen = false">关闭</el-button>
        <el-button v-if="previewDrawingFile && isEtSpaceOpen" type="primary" :icon="Download" @click="download(previewDrawingFile)">下载 DXF</el-button>
      </template>
    </WorkspaceDialog>
  </section>
</template>

<style scoped>
.workspace-page {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
}
.empty-icon {
  display: grid; flex: none; place-items: center; width: 42px; height: 42px;
  border-radius: var(--radius-surface); color: var(--text-secondary); background: var(--surface-muted);
}
.workspace-toolbar {
  position: sticky; top: 0; z-index: 1;
}
.workspace-directory-toolbar {
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0;
}
.workspace-directory-toolbar > .page-segments { flex: 0 0 auto; }
.shared-scope-filter { flex: none; width: 110px; }
.folder-address {
  display: flex; align-items: center; min-width: 0; min-height: 32px;
  padding-inline: var(--page-control-inline);
}
.directory-space { display: flex; flex: none; align-items: center; gap: 4px; max-width: 100%; }
.directory-space .directory-path-item { flex: 0 1 auto; min-width: 0; }
.directory-search { flex: 0 1 clamp(132px, 19%, 240px); min-width: 0; }
.compact-search-toggle { display: none; }
.workspace-actions { flex: none; flex-wrap: nowrap; }
.workspace-actions:empty { display: none; }
.workspace-directory { margin-block-start: var(--page-body-start); padding-inline: var(--page-control-inline); }
.file-table {
  --file-actions-width: 44px;
  --file-columns: 16px minmax(0, 1fr) 126px 64px var(--file-actions-width);
}
.file-row input[type=checkbox] { width: 15px; height: 15px; margin: 0; accent-color: var(--accent); cursor: pointer; }
.file-table .file-row.is-selected { background: var(--soft); }
.batch-actions { grid-column: 2 / -1; display: flex; gap: 7px; align-items: center; flex-wrap: wrap; color: var(--text); }
.batch-actions .el-button { margin: 0; padding: 4px; font-size: 13px; }
.batch-actions .icon-button { margin-inline-start: auto; }
.file-table .file-row {
  display: grid; grid-template-columns: var(--file-columns); align-items: center; gap: 10px;
  min-height: 48px; padding-inline: 8px; border-bottom: 1px solid var(--line); font-size: 13px;
}
.file-table .file-head { min-height: 31px; color: var(--muted); background: var(--surface-muted); font-size: 12px; }
.file-table article:hover, .file-table article:focus-within { background: var(--surface-muted); }
.file-date, .file-size {
  min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted);
}
.file-date, .file-size { font-variant-numeric: tabular-nums; }
.file-name {
  display: flex; align-items: center; gap: 9px; min-width: 0; min-height: 40px;
  padding: 4px 0; border: 0; border-radius: 5px; background: transparent; color: var(--text); text-align: left; font: inherit;
}
.file-name:focus-visible { outline-offset: -1px; }
.file-icon {
  display: grid; flex: none; place-items: center; width: 28px; height: 28px;
  border-radius: var(--radius-surface); color: var(--text-secondary); background: var(--surface-muted);
}
.file-icon > svg { width: 17px; height: 17px; stroke-width: 1.7; }
.type-folder { color: #9a621a; background: #fff2d6; }
.type-folder > svg { fill: #ffd776; }
.type-sheet { color: #24744c; background: #e7f5ed; }
.type-pdf { color: #ac5144; background: #fdeee9; }
.type-image { color: #7254a3; background: #f0eafb; }
.type-drawing { color: #315cbd; background: #eaf0ff; }
.type-task { color: #317674; background: #e8f4f2; }
.file-name-text { display: grid; gap: 2px; min-width: 0; }
.file-subtitle { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; color: var(--muted); }
.file-table .file-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.file-actions { display: flex; align-items: center; gap: 2px; }
.file-head .file-actions { padding-inline-start: 8px; }
.file-action { flex: none; width: 32px; height: 32px; padding: 0; }
:is(.workspace-actions .el-button, .file-action)[aria-disabled='true'] {
  color: color-mix(in srgb, var(--muted) 75%, var(--surface));
  border-color: transparent;
  background: var(--surface-hover);
  cursor: not-allowed;
}
.shared-total { flex: none; font-size: 13px; }
.workspace-status {
  position: absolute; width: 1px; height: 1px; margin: 0;
  overflow: hidden; clip-path: inset(50%); white-space: nowrap;
}
.workspace-dialog-form { display: grid; gap: 13px; }
.workspace-dialog-actions .create-space-cancel { margin-inline-end: auto; }
#workspace-space-form :deep(.el-input__wrapper.is-focus .el-input__inner:focus-visible) { outline: none; }
.workspace-dialog-form :deep(.el-form-item) { margin-bottom: 0; }
.workspace-dialog-form :deep(.el-form-item__label) { color: var(--text); font-weight: 600; }
.workspace-dialog-subject, .workspace-dialog-warning, .workspace-dialog-error, .workspace-dialog-note { margin: 0; overflow-wrap: anywhere; }
.workspace-dialog-subject { font-weight: 600; }
.workspace-dialog-warning { padding: 11px 12px; border-radius: 7px; background: var(--el-color-danger-light-9); color: var(--el-color-danger-dark-2); }
.workspace-dialog-error { color: var(--el-color-danger-dark-2); }
.workspace-dialog-note { color: var(--muted); }
.preview-content { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; border-radius: var(--radius-surface); background: var(--surface-muted); padding: 15px; font: inherit; line-height: 1.65; }
.preview-markdown { border-radius: var(--radius-surface); background: var(--surface-muted); padding: 15px; }
.preview-image { display: block; max-width: 100%; max-height: 52vh; margin: 0 auto; object-fit: contain; }
.empty { display: grid; justify-items: center; padding: 45px 16px; color: var(--muted); }
.empty p { margin: 9px 0 0; }
@container (max-width: 620px) {
  .file-table { --file-columns: 16px minmax(0, 1fr) 64px var(--file-actions-width); }
  .file-date { display: none; }
}
@container (max-width: 540px) {
  .workspace-directory-toolbar { gap: 5px; }
  .directory-search { display: none; }
  .compact-search-toggle {
    display: grid; flex: 0 0 30px; width: 30px; height: 30px;
    border: 1px solid var(--line); border-radius: 6px; background: var(--surface);
  }
  .compact-search-toggle.has-filter { color: var(--accent); background: var(--soft); }
  .workspace-toolbar.is-searching .directory-search { display: inline-flex; flex: 1 0 132px; }
  .workspace-toolbar.is-searching :is(.shared-scope-filter, .workspace-actions) { display: none; }
}
@container (max-width: 420px) {
  .file-table { --file-columns: 16px minmax(0, 1fr) 32px; }
  .file-size, .batch-actions :deep(.el-icon) { display: none; }
  .batch-actions { gap: 3px; }
  .batch-actions :deep(.el-icon + span) { margin: 0; }
  .file-head .file-actions { padding-inline-start: 3px; }
  .workspace-actions { gap: 4px; }
  .workspace-actions > .el-button { padding-inline: 8px; font-size: 13px; }
  .workspace-actions :deep(.el-button > .el-icon:not(.is-loading)) { display: none; }
  .workspace-actions :deep(.el-button:not(.is-loading) > .el-icon + span) { margin-inline-start: 0; }
}
</style>
