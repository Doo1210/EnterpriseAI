<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, ChevronRight, FileText, Folder, FolderOpen, Search } from 'lucide-vue-next'
import FilterTabs from './FilterTabs.vue'
import { usePlatformStore } from '@/stores/platform'
import { useSharedWorkspacesStore } from '@/stores/sharedWorkspaces'
import { personalFilesName, sharedSpacesName, workspaceDirectoryKey, type WorkspaceDirectory, type DirectoryFile, type DirectoryFolder } from '@/workspaceDirectory'
import { transferKey, type TransferItem } from '@/workspaceTransfer'

const props = defineProps<{
  source: boolean
  root?: WorkspaceDirectory
  moving: boolean
}>()
const items = defineModel<TransferItem[]>('items', { required: true })
const target = defineModel<WorkspaceDirectory>('target')
const platform = usePlatformStore()
const shared = useSharedWorkspacesStore()
const tabs = [{ label: personalFilesName, value: 'personal' }, { label: sharedSpacesName, value: 'shared' }] as const
const scope = ref<'personal' | 'shared'>(!props.source && (props.root ?? target.value)?.spaceId ? 'shared' : 'personal')
const search = ref('')
const expanded = ref(new Set<string>())
const selected = computed(() => new Set(items.value.map(transferKey)))
const chosenKey = computed(() => target.value && workspaceDirectoryKey(target.value))
const scopedDirectory = computed(() => props.root && platform.resolveConversationDirectory(props.root))
const drives = computed(() => {
  if (props.root) {
    const dir = scopedDirectory.value
    return dir ? [{ spaceId: dir.spaceId, folderId: dir.folderId, name: dir.path, folders: dir.folders, files: dir.files }] : []
  }
  if (scope.value === 'personal') return [{ spaceId: undefined, folderId: undefined, name: personalFilesName, folders: platform.myFolders, files: platform.myFiles }]
  return (props.source ? shared.workspaces : shared.editableWorkspaces).map(space => ({
    spaceId: space.id, folderId: undefined, name: space.name, folders: space.folders, files: space.files,
  }))
})
type Row = {
  key: string; name: string; path: string; depth: number; open: boolean; expandable: boolean
  dir: WorkspaceDirectory; file?: TransferItem; permission?: string; blocked: boolean; chosen?: boolean
}
const rows = computed(() => {
  const result: Row[] = []
  const term = search.value.trim().toLowerCase()
  for (const drive of drives.value) {
    const { spaceId, folderId, name } = drive
    const folders: DirectoryFolder[] = drive.folders
    const files: DirectoryFile[] = drive.files
    function visit(dir: WorkspaceDirectory, label: string, path: string, depth: number) {
      const key = workspaceDirectoryKey(dir)
      const children = folders.filter(folder => folder.parentId === dir.folderId).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
      const docs = props.source ? files.filter(file => file.folderId === dir.folderId) : []
      const open = !!term || expanded.value.has(key)
      const expandable = !!(children.length || docs.length)
      const permission = depth === 0 && spaceId ? shared.canManage(spaceId) ? '可管理' : shared.canEdit(spaceId) ? '可编辑' : '可查看' : ''
      const inside = !props.source && !!dir.folderId && selected.value.has(transferKey({ spaceId, kind: 'folder', id: dir.folderId }))
      const sameParent = props.moving && items.value.some(entry => workspaceDirectoryKey(entry) === key)
      const blocked = props.source ? !expandable : inside || sameParent
      if (!term || (!props.source && path.toLowerCase().includes(term))) {
        result.push({ key, dir, name: label, path, depth, open, permission, blocked, expandable: expandable && !inside,
          chosen: props.source ? undefined : !blocked && chosenKey.value === key })
      }
      if (!open || inside) return
      for (const folder of children) {
        visit({ spaceId, folderId: folder.id }, folder.name, path + ' / ' + folder.name, depth + 1)
      }
      for (const file of docs) {
        const filePath = path + ' / ' + file.name
        if (term && !filePath.toLowerCase().includes(term)) continue
        const entry: TransferItem = { ...dir, kind: 'file', id: file.id, name: file.name }
        const fileKey = transferKey(entry)
        result.push({ key: fileKey, dir, file: entry, name: file.name, path: filePath, depth: depth + 1,
          open: false, expandable: false, blocked: false, chosen: selected.value.has(fileKey) })
      }
    }
    visit({ spaceId, folderId }, name, name, 0)
  }
  return result
})
watch(scope, () => {
  search.value = ''
  if (!props.source) target.value = undefined
})
watch([drives, chosenKey], () => {
  for (const drive of drives.value) {
    const key = workspaceDirectoryKey(drive)
    if (!drive.spaceId || props.root || (!props.source && target.value?.spaceId === drive.spaceId)) expanded.value.add(key)
    if (props.source || !target.value || target.value.spaceId !== drive.spaceId) continue
    let folder = drive.folders.find(f => f.id === target.value?.folderId)
    while (folder) {
      expanded.value.add(workspaceDirectoryKey({ spaceId: drive.spaceId, folderId: folder.id }))
      const parent = folder.parentId
      folder = drive.folders.find(f => f.id === parent)
    }
  }
}, { immediate: true })

function toggle(row: Row) {
  if (expanded.value.has(row.key)) expanded.value.delete(row.key)
  else expanded.value.add(row.key)
}

function select(row: Row) {
  if (row.blocked) return
  if (!props.source) {
    target.value = row.dir
    return
  }
  if (!row.file) return toggle(row)
  items.value = row.chosen
    ? items.value.filter(entry => transferKey(entry) !== row.key)
    : [...items.value, row.file]
}
</script>

<template>
  <div class="transfer-browser">
    <div class="transfer-filters">
      <FilterTabs v-if="!root" v-model="scope" :options="tabs" :label="source ? '来源范围' : '目标范围'" />
      <el-input v-model="search" :prefix-icon="Search" clearable :placeholder="source ? '搜索文件名或路径' : '搜索目录'"
        :aria-label="source ? '搜索文件名或路径' : '搜索目录'" />
    </div>
    <div class="transfer-tree" role="group" :aria-label="source ? '来源文件' : '目标目录'">
      <div v-for="row in rows" :key="row.key" class="transfer-row" :class="{ chosen: row.chosen, source }"
        :style="{ '--indent': search.trim() ? '0px' : Math.min(row.depth, 6) * 14 + 'px' }">
        <template v-if="!source">
          <button v-if="row.expandable && !search.trim()" class="twisty" type="button" :aria-expanded="row.open"
            :aria-label="(row.open ? '收起 ' : '展开 ') + row.name" @click="toggle(row)"><ChevronRight :size="15" /></button>
          <span v-else class="spacer"></span>
        </template>
        <button type="button" class="tree-item" :title="row.path" :disabled="row.blocked"
          :aria-pressed="row.chosen" :aria-expanded="source && row.expandable ? row.open : undefined"
          :aria-label="source && row.expandable ? (row.open ? '收起 ' : '展开 ') + row.name : undefined"
          @click="select(row)">
          <ChevronRight v-if="source && row.expandable" :size="15" aria-hidden="true" />
          <component :is="row.file ? FileText : row.open && row.expandable ? FolderOpen : Folder" :size="16" aria-hidden="true" />
          <span>{{ search.trim() ? row.path : row.name }}</span>
          <small v-if="source && !row.file && !row.expandable">暂无文件</small>
          <small v-if="row.permission">{{ row.permission }}</small>
          <Check v-if="row.chosen" :size="16" aria-hidden="true" />
        </button>
      </div>
      <p v-if="!rows.length" class="muted">{{ search.trim() ? '没有匹配的项目' : source ? '暂无可用资料' : '暂无可编辑的目录' }}</p>
    </div>
  </div>
</template>

<style scoped>
.transfer-browser { min-width: 0; display: grid; gap: 10px; }
.transfer-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.transfer-filters .el-input { flex: 1 1 170px; }
.transfer-tree { height: clamp(144px, 32dvh, 290px); overflow: auto; border: 1px solid var(--line); padding: 5px; border-radius: 8px; }
.transfer-row { display: flex; align-items: center; border-radius: 6px; }
.transfer-row:hover { background: var(--surface-muted); }
.transfer-row.chosen { background: var(--soft); color: var(--accent); }
.transfer-row button { display: flex; align-items: center; min-height: 34px; color: inherit; background: none; border: 0; }
.transfer-row:not(.source) { padding-inline-start: var(--indent); }
.transfer-row.source .tree-item { padding-inline-start: calc(var(--indent) + 5px); border-radius: inherit; }
.transfer-row.source .tree-item:not([aria-expanded]) { padding-inline-start: calc(var(--indent) + 27px); }
.transfer-row.source .tree-item:focus-visible { outline-offset: -2px; }
@media (pointer: coarse) { .transfer-row.source .tree-item { min-height: 44px; } }
.twisty, .spacer { flex: 0 0 24px; padding: 0; justify-content: center; }
.transfer-row button[aria-expanded=true] > svg:first-child { transform: rotate(90deg); }
.tree-item { gap: 7px; padding: 4px 7px 4px 3px; flex: 1; min-width: 0; font: inherit; font-size: 13px; }
.tree-item:disabled { color: var(--muted); cursor: not-allowed; }
.transfer-row.source .tree-item:disabled { cursor: default; }
.tree-item svg, .tree-item small { flex: none; }
.tree-item span { flex: 1; text-align: left; overflow-wrap: anywhere; }
.tree-item small { color: var(--muted); font-size: 12px; }
.transfer-tree p { text-align: center; padding-block: 28px; }
</style>
