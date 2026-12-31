<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'
import { ElTooltip, ElTree } from 'element-plus'
import { Check, Folder, FolderOpen, Info, Search } from 'lucide-vue-next'
import FilterTabs from './FilterTabs.vue'
import { usePlatformStore } from '@/stores/platform'
import { useSharedWorkspacesStore } from '@/stores/sharedWorkspaces'
import {
  conversationDirectoryDisplay, personalFilesName, sharedSpacesName, workspaceDirectoryKey,
  type DirectoryFolder, type WorkspaceDirectory, type WorkspaceDirectoryDisplay,
} from '@/workspaceDirectory'

type DirectoryNode = WorkspaceDirectory & WorkspaceDirectoryDisplay & { key: string; children: DirectoryNode[] }

const props = defineProps<{ display?: WorkspaceDirectoryDisplay; showPath?: boolean; canAttachFromWorkspace?: boolean }>()
const directory = defineModel<WorkspaceDirectory | undefined>({ required: true })
const platform = usePlatformStore()
const shared = useSharedWorkspacesStore()
const tabs = [
  { value: 'personal', label: personalFilesName },
  { value: 'shared', label: sharedSpacesName },
] as const
const scope = ref<(typeof tabs)[number]['value']>('personal')
const currentScope = computed(() => directory.value?.spaceId === undefined ? 'personal' : 'shared')
const selectedKey = computed(() => directory.value && workspaceDirectoryKey(directory.value))
const visible = ref(false)
const keyword = ref('')
const panel = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()
const tree = ref<InstanceType<typeof ElTree>>()
const nameOrder = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' })
const touchOnly = window.matchMedia('(hover: none)').matches
const viewOnlyHint = computed(() => '设为工作目录需要编辑权限。\n' + (props.canAttachFromWorkspace
  ? '如需添加本轮附件，请选择「＋ → 工作空间文件」。'
  : '可先将所需文件保存到「我的云盘」。'))

function makeTree(folders: DirectoryFolder[], spaceId?: string, name?: string) {
  const byId = new Map(folders.map(folder => [folder.id, folder]))
  function makeNode(folderId?: string): DirectoryNode {
    const location = { spaceId, folderId }
    return { ...location, key: workspaceDirectoryKey(location), ...conversationDirectoryDisplay(name, byId, folderId), children: [] }
  }
  const root = makeNode()
  const nodes = new Map(folders.map(folder => [folder.id, makeNode(folder.id)]))
  for (const folder of [...folders].sort((a, b) => nameOrder.compare(a.name, b.name))) {
    const parent = folder.parentId === undefined ? root : nodes.get(folder.parentId) ?? root
    parent.children.push(nodes.get(folder.id)!)
  }
  return root
}

const directories = computed(() => scope.value === 'personal' ? [makeTree(platform.myFolders)]
  : shared.editableWorkspaces.map(space => makeTree(space.folders, space.id, space.name)))
const currentKey = computed(() => scope.value === currentScope.value ? selectedKey.value : undefined)
const searchTerm = computed(() => keyword.value.trim().toLocaleLowerCase())
const emptyText = computed(() => searchTerm.value ? '没有匹配的目录' : '暂无共享空间')
// Keep view-only roots outside the selectable tree, including during path searches.
const viewOnlySpaces = computed(() => scope.value === 'shared' ? shared.workspaces.filter(space =>
  !shared.canEdit(space.id) && `${sharedSpacesName} / ${space.name}`.toLocaleLowerCase().includes(searchTerm.value),
) : [])

watch(visible, (open) => {
  if (!open) return
  scope.value = currentScope.value
  keyword.value = ''
})
watch([tree, currentKey, directories], ([instance, key]) => instance?.setCurrentKey(key ?? null), { flush: 'post' })
watch([tree, searchTerm, directories], ([instance, value]) => instance?.filter(value), { flush: 'post' })

function closePicker() {
  visible.value = false
  void nextTick(() => trigger.value?.focus({ preventScroll: true }))
}

function focusPicker() {
  panel.value?.querySelector<HTMLInputElement>('input:checked')?.focus({ preventScroll: true })
  const selected = panel.value?.querySelector('.el-tree-node.is-current > .el-tree-node__content')
  const scrollArea = panel.value?.querySelector('.directory-tree-scroll')
  if (!selected || !scrollArea) return
  const row = selected.getBoundingClientRect()
  const area = scrollArea.getBoundingClientRect()
  if (row.top < area.top) scrollArea.scrollTop += row.top - area.top
  else if (row.bottom > area.bottom) scrollArea.scrollTop += row.bottom - area.bottom
}

function selectDirectory(node: DirectoryNode) {
  if (node.spaceId !== undefined && !shared.canEdit(node.spaceId)) return
  directory.value = { spaceId: node.spaceId, folderId: node.folderId }
  closePicker()
}
</script>

<template>
  <ElTooltip v-model:visible="visible" trigger="click" :placement="showPath ? 'bottom-end' : 'bottom-start'" role="dialog" effect="light"
    aria-label="选择工作目录" popper-class="conversation-directory-popover" :persistent="false" :offset="6"
    @show="focusPicker">
    <button ref="trigger" type="button" class="directory-trigger" aria-label="选择工作目录" :title="display?.path">
      <FolderOpen v-if="!showPath" :size="15" aria-hidden="true" />
      <span>{{ (showPath ? display?.path : display?.label) ?? (directory ? '原目录不可用，请重新选择' : '选择工作目录') }}</span>
      <ArrowDown class="directory-trigger-chevron" aria-hidden="true" />
    </button>
    <template #content>
      <div ref="panel" class="directory-picker" @keydown.esc.stop.prevent="closePicker">
        <FilterTabs v-model="scope" class="directory-scope-tabs" label="工作目录范围" :options="tabs" />
        <el-input v-model="keyword" :prefix-icon="Search" size="small" clearable aria-label="搜索目录" placeholder="搜索目录" />
        <div class="directory-tree-scroll" :class="{ 'has-view-only': viewOnlySpaces.length }">
          <el-tree :key="scope" ref="tree" :data="directories" node-key="key" :indent="15" :current-node-key="currentKey"
            :default-expanded-keys="scope === 'personal' ? [directories[0]!.key] : []" :expand-on-click-node="false"
            :filter-node-method="(value, node) => node.label.toLocaleLowerCase().includes(value) || node.path.toLocaleLowerCase().includes(value)"
            :empty-text="emptyText" :aria-label="scope === 'personal' ? personalFilesName : sharedSpacesName"
            highlight-current @node-click="selectDirectory">
            <template #default="{ data, node }">
              <span class="directory-tree-label" :title="data.path">
                <component :is="node.expanded ? FolderOpen : Folder" :size="15" aria-hidden="true" />
                <span>{{ data.label }}</span>
                <Check v-if="data.key === currentKey" :size="14" class="directory-selected-mark" aria-hidden="true" />
                <small v-if="data.spaceId && !data.folderId">{{ shared.canManage(data.spaceId) ? '可管理' : '可编辑' }}</small>
              </span>
            </template>
          </el-tree>
          <ElTooltip v-for="space in viewOnlySpaces" :key="space.id" :content="viewOnlyHint" placement="right"
            :fallback-placements="['left', 'top', 'bottom']"
            :trigger="touchOnly ? 'click' : ['hover', 'focus']" :show-after="touchOnly ? 0 : 180" :hide-after="80"
            :persistent="false" popper-class="directory-permission-tip">
            <button type="button" class="directory-tree-label directory-view-only" aria-disabled="true" @click.stop>
              <Folder :size="15" aria-hidden="true" />
              <span>{{ space.name }}</span>
              <small>可查看<Info :size="13" aria-hidden="true" /></small>
            </button>
          </ElTooltip>
        </div>
      </div>
    </template>
  </ElTooltip>
</template>

<style scoped>
.directory-trigger {
  display: flex; flex: 0 1 220px; align-items: center; min-width: 0; padding-block: 0; border: 0;
  color: var(--el-text-color-regular); font: inherit; line-height: 24px; text-align: start;
}
.directory-trigger svg { flex: none; color: var(--el-text-color-placeholder); }
.directory-trigger span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.directory-trigger-chevron { width: 14px; height: 14px; transition: transform var(--el-transition-duration); }
.directory-trigger[aria-expanded='true'] .directory-trigger-chevron { transform: rotate(180deg); }
:global(.el-popper.conversation-directory-popover) { box-sizing: border-box; width: min(312px, calc(100vw - 24px)); padding: 8px; }
.directory-picker { display: grid; gap: 7px; min-width: 0; }
.directory-picker .directory-scope-tabs { width: 100%; }
.directory-scope-tabs :deep(.page-segment) { flex: 1; }
.directory-tree-scroll { max-height: min(291px, 44dvh); overflow: auto; }
.directory-tree-scroll.has-view-only :deep(.el-tree__empty-block) { display: none; }
.directory-tree-scroll :deep(.el-tree-node__content) { height: 29px; border-radius: 5px; }
.directory-tree-scroll :deep(.el-tree-node.is-current > .el-tree-node__content) { background: var(--soft); color: var(--accent); }
.directory-tree-scroll :deep(.el-tree-node:focus-visible > .el-tree-node__content) { outline: 1px solid var(--accent); outline-offset: -1px; }
.directory-tree-label { display: flex; align-items: center; gap: 6px; flex: 1; min-width: 0; padding-inline-end: 6px; font-size: 13px; }
.directory-tree-label > svg { flex: none; }
.directory-tree-label > span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.directory-tree-label small { display: inline-flex; align-items: center; gap: 4px; flex: none; color: var(--muted); font-size: 12px; }
.directory-view-only {
  width: 100%; min-height: 29px; padding-inline-start: 24px; border: 0; border-radius: 5px;
  color: color-mix(in srgb, var(--muted) 88%, var(--surface)); background: transparent; text-align: start; cursor: not-allowed;
}
.directory-view-only small { color: inherit; }
.directory-view-only:is(:hover, :focus-visible) { background: var(--surface-muted); outline-offset: -2px; }
:global(.el-popper.directory-permission-tip) {
  box-sizing: border-box; max-width: min(280px, calc(100vw - 24px)); line-height: 1.6; white-space: pre-line; overflow-wrap: anywhere;
}
@media (pointer: coarse) {
  .directory-tree-scroll :deep(.el-tree-node__content), .directory-view-only { min-height: 44px; }
}
.directory-selected-mark { color: var(--accent); }
</style>
