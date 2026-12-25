<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useId, watch } from 'vue'
import { Box, Clock, Columns2, Compass, FileText, FolderOpen, Globe, Maximize2, MessagesSquare, Minimize2, PanelRightClose, Plus, Terminal, X } from 'lucide-vue-next'
import { usePlatformStore, type Conversation } from '@/stores/platform'
import { useConversationUi } from '@/stores/conversationUi'
import type { ResolvedWorkspaceDirectory } from '@/workspaceDirectory'
import { sidebarGuide, type SidebarDebugExtension, type SidebarLayout, type SidebarPane, type SidebarPaneId, type SidebarTab } from './conversationSidebarLayout'
import PluginDebugBadge from './PluginDebugBadge.vue'
import { ElMessage } from 'element-plus'
import { cadExtensionId } from '@/stores/sessionExtensionSample'
import ConversationSidebarPane from './ConversationSidebarPane.vue'

const props = defineProps<{
  layout: SidebarLayout
  conversation?: Conversation
  draftId?: string
  debugExtension?: SidebarDebugExtension
  directory?: ResolvedWorkspaceDirectory
  expanded: boolean
  overlay: boolean
  canSave: boolean
  canReference: boolean
  tasks: { id: string; name: string; status: string }[]
}>()
const emit = defineEmits<{
  'update:layout': [layout: SidebarLayout]
  close: []
  expand: []
  reference: [id: string]
  editArtifact: [id: string]
}>()
const platform = usePlatformStore()
const ui = useConversationUi()
const sideDrop = ref<SidebarPaneId>()
const panel = ref<HTMLElement>()
const ids = useId()
const panelWidth = ref(0)
type TabLocation = { pane: SidebarPaneId; tab: SidebarTab }
type SplitEdge = 'left' | 'right'
const dragged = ref<TabLocation>()
const dropTarget = ref<{ pane: SidebarPaneId; tab?: SidebarTab; edge?: SplitEdge }>()
const panes = computed((): { id: SidebarPaneId; state: SidebarPane }[] => [
  { id: 'primary', state: props.layout },
  ...(props.layout.secondary ? [{ id: 'secondary' as const, state: props.layout.secondary }] : []),
])
const focused = computed<SidebarPaneId>(() => props.layout.secondary && props.layout.focused === 'secondary' ? 'secondary' : 'primary')
const activeFileId = computed(() => {
  const active = pane(focused.value)?.active
  const fileTab = active?.startsWith('file:') ? active : panes.value.find(item => item.state.active.startsWith('file:'))?.state.active
  return fileTab?.slice(5)
})
const tabBodies = computed(() => panes.value.flatMap(({ id, state }) => state.tabs.map(tab => ({
  id, tab, active: tab === state.active, key: tab === 'guide' ? `guide-${id}` : tab,
}))).sort((left, right) => left.key.localeCompare(right.key)))
const minSplitWidth = 480
const splitIssue = computed(() => props.layout.secondary ? '最多可同时打开两个工具窗格'
  : panelWidth.value < minSplitWidth ? '空间不足，请加宽右侧栏或进入全屏' : '')
const canSplit = computed(() => !splitIssue.value)
const stacked = computed(() => !!props.layout.secondary && panelWidth.value < minSplitWidth)
const minRatio = computed(() => Math.max(.2, Math.min(.5, 180 / (panelWidth.value || minSplitWidth))))
const splitRatio = computed(() => clampRatio(props.layout.ratio ?? .5))
const tools = {
  guide: { label: '开始', icon: Compass },
  files: { label: '文件', icon: FolderOpen },
  terminal: { label: '终端', icon: Terminal },
  browser: { label: '浏览器', icon: Globe },
  tasks: { label: '关联自动化', icon: Clock },
} as const

let observer: ResizeObserver | undefined
onMounted(() => {
  if (!panel.value) return
  observer = new ResizeObserver(([entry]) => { if (entry) panelWidth.value = entry.contentRect.width })
  observer.observe(panel.value)
})
onUnmounted(() => observer?.disconnect())

watch(() => [props.layout.open, props.layout.active, props.layout.secondary?.active], () => {
  if (!props.layout.open) return
  void nextTick(() => panel.value?.querySelectorAll('.sidebar-tab.selected').forEach(tab =>
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest' })))
})

function tabLabel(tab: SidebarTab) {
  if (tab === props.debugExtension?.tab) return props.debugExtension.label
  if (tab.startsWith('extension:')) return platform.activeSessionExtensions.find(item => item.id === tab.slice(10))?.name ?? '会话扩展'
  if (tab.startsWith('session:')) return platform.personalConversations.find(chat => chat.id === tab.slice(8))?.title || '会话'
  if (tab.startsWith('file:')) return props.directory?.files.find(file => file.id === tab.slice(5))?.name ?? '文件'
  if (tab.startsWith('artifact:')) {
    const id = tab.slice(9)
    return props.directory?.files.find(file => file.id === 'artifact-' + id)?.name
      ?? props.conversation?.messages.find(message => message.id === id)?.artifactName ?? '产物'
  }
  return tools[tab as keyof typeof tools]?.label ?? '工具'
}

function tabIcon(tab: SidebarTab) {
  if (tab.startsWith('extension:')) return Box
  if (tab.startsWith('session:')) return MessagesSquare
  return tools[tab as keyof typeof tools]?.icon ?? FileText
}

function pane(id: SidebarPaneId) {
  return id === 'primary' ? props.layout : props.layout.secondary
}

function savePanes(primary: SidebarPane, secondary?: SidebarPane, active: SidebarPaneId = 'primary') {
  emit('update:layout', { ...props.layout, tabs: primary.tabs, active: primary.active, secondary,
    focused: secondary ? active : 'primary', open: true })
}

function updatePane(id: SidebarPaneId, next: SidebarPane) {
  if (id === 'primary') savePanes(next, props.layout.secondary)
  else savePanes(props.layout, next, 'secondary')
}

function focusPane(id: SidebarPaneId) {
  if (focused.value !== id) emit('update:layout', { ...props.layout, focused: id })
}

function select(id: SidebarPaneId, tab: SidebarTab) {
  const target = pane(id)
  if (target && (target.active !== tab || focused.value !== id)) updatePane(id, { tabs: target.tabs, active: tab })
}

function tabId(id: SidebarPaneId, tab: SidebarTab) {
  return `${ids}-${id}-${encodeURIComponent(tab)}`
}

function focusTab(id = focused.value, tab = pane(id)?.active) {
  if (tab) document.getElementById(tabId(id, tab))?.focus({ preventScroll: true })
}

function onTabKey(event: KeyboardEvent, id: SidebarPaneId, tab: SidebarTab) {
  if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const tabs = pane(id)?.tabs
  if (!tabs) return
  const index = tabs.indexOf(tab)
  const offsets = { ArrowLeft: (index + tabs.length - 1) % tabs.length, ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1 }
  if (Object.hasOwn(offsets, event.key)) {
    event.preventDefault()
    focusTab(id, tabs[offsets[event.key as keyof typeof offsets]])
  } else if (event.key === 'Delete' && canClose(tab)) {
    event.preventDefault()
    closeTab(id, tab)
  }
}

function withoutTabs(source: SidebarPane, removed: readonly SidebarTab[]): SidebarPane {
  const tabs = source.tabs.filter(tab => !removed.includes(tab))
  const adjacent = Math.min(source.tabs.indexOf(source.active), tabs.length - 1)
  return { tabs, active: tabs.includes(source.active) ? source.active : tabs[adjacent] ?? 'guide' }
}

function openTab(tab: SidebarTab, id = focused.value, replaceGuide = false) {
  const target = pane(id)
  if (!target) return
  if (tab.startsWith('file:') && platform.activeSessionExtensions.some(item => item.id === cadExtensionId)) {
    const file = props.directory?.files.find(item => item.id === tab.slice(5))
    if (file && /\.dxf$/i.test(file.name)) {
      try { platform.openCadDrawing(props.conversation?.id ?? props.draftId, file) }
      catch (error) { ElMessage.warning((error as Error).message) }
      tab = `extension:${cadExtensionId}`
    }
  }
  const existing = tab === 'guide' ? undefined : panes.value.find(item => item.state.tabs.includes(tab))
  if (existing && existing.id !== id) {
    const remaining = replaceGuide ? withoutTabs(target, ['guide']) : target
    const selected = { tabs: existing.state.tabs, active: tab }
    if (!remaining.tabs.length) savePanes(selected)
    else if (existing.id === 'primary') savePanes(selected, remaining)
    else savePanes(remaining, selected, 'secondary')
    void nextTick(() => focusTab())
    return
  }
  const tabs = replaceGuide ? target.tabs.filter(item => item !== 'guide') : [...target.tabs]
  if (!tabs.includes(tab)) tabs.push(tab)
  updatePane(id, { tabs, active: tab })
  void nextTick(() => focusTab())
}

function canClose(tab: SidebarTab) {
  return tab !== 'guide' || !!props.layout.secondary || props.layout.tabs.length > 1
}

function closeTab(id: SidebarPaneId, tab: SidebarTab) {
  const target = pane(id)
  if (!target?.tabs.includes(tab) || !canClose(tab)) return
  const next = withoutTabs(target, [tab])
  if (next.tabs.length) updatePane(id, next)
  else if (id === 'secondary') savePanes(props.layout)
  else if (props.layout.secondary) savePanes(props.layout.secondary)
  else emit('update:layout', { ...props.layout, ...sidebarGuide, focused: 'primary', open: false })
  void nextTick(() => { if (props.layout.open) focusTab() })
}

function splitPane() {
  if (!canSplit.value) return
  savePanes(props.layout, sidebarGuide, 'secondary')
  void nextTick(() => focusTab())
}

function splitWithTab(tab: SidebarTab, edge: SplitEdge) {
  if (!canSplit.value || !props.layout.tabs.includes(tab)) return
  const rest = withoutTabs(props.layout, [tab])
  const remaining = rest.tabs.length ? rest : sidebarGuide
  const movedPane = { tabs: [tab], active: tab }
  if (edge === 'left') savePanes(movedPane, remaining)
  else savePanes(remaining, movedPane, 'secondary')
  void nextTick(() => focusTab())
}

function tabCommand(command: string, id: SidebarPaneId, tab: SidebarTab) {
  const target = pane(id)
  const index = target?.tabs.indexOf(tab) ?? -1
  if (!target || index < 0) return
  if (command === 'close') closeTab(id, tab)
  else if (command === 'move') {
    if (props.layout.secondary) moveTab({ pane: id, tab }, id === 'primary' ? 'secondary' : 'primary')
    else splitWithTab(tab, 'right')
  } else {
    const tabs = command === 'others' ? [tab] : target.tabs.slice(0, index + 1)
    updatePane(id, { tabs, active: tabs.includes(target.active) ? target.active : tab })
    void nextTick(() => focusTab())
  }
}

function openFile(id: string) {
  if (props.directory?.files.some(file => file.id === id)) openTab(`file:${id}`)
}

function openArtifact(id: string) {
  if (props.conversation?.messages.some(message => message.id === id && message.artifactName)) openTab(`artifact:${id}`)
}

function startDrag(event: DragEvent, id: SidebarPaneId, tab: SidebarTab) {
  if (!event.dataTransfer) return
  dragged.value = { pane: id, tab }
  event.dataTransfer.setData('text/plain', tab)
  event.dataTransfer.effectAllowed = 'move'
}

function endDrag() {
  dragged.value = undefined
  dropTarget.value = undefined
}

function onDragOver(event: DragEvent, id: SidebarPaneId, tab?: SidebarTab, edge?: SplitEdge) {
  if (!dragged.value) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  dropTarget.value = { pane: id, tab, edge }
}

function dropTab(event: DragEvent, id: SidebarPaneId, before?: SidebarTab, edge?: SplitEdge) {
  const moved = dragged.value
  endDrag()
  if (!moved) return
  event.preventDefault()
  if (edge) splitWithTab(moved.tab, edge)
  else moveTab(moved, id, before)
}

function moveTab(moved: TabLocation, id: SidebarPaneId, before?: SidebarTab) {
  const target = pane(id)
  const source = pane(moved.pane)
  if (!target || !source?.tabs.includes(moved.tab) || (moved.pane === id && before === moved.tab)) return
  const nextSource = withoutTabs(source, [moved.tab])
  const tabs = target.tabs.filter(tab => tab !== moved.tab)
  const insertion = before === undefined ? tabs.length : tabs.indexOf(before)
  tabs.splice(insertion < 0 ? tabs.length : insertion, 0, moved.tab)
  const nextTarget = { tabs, active: moved.tab }
  if (moved.pane === id) updatePane(id, nextTarget)
  else if (!nextSource.tabs.length) savePanes(nextTarget)
  else if (id === 'primary') savePanes(nextTarget, nextSource)
  else savePanes(nextSource, nextTarget, 'secondary')
  void nextTick(() => focusTab())
}

function resizeSidebar(width: number) {
  const bounded = Math.max(300, Math.min(960, window.innerWidth * .7, width))
  emit('update:layout', { ...props.layout, width: bounded })
}

function clampRatio(ratio: number) {
  return Math.max(minRatio.value, Math.min(1 - minRatio.value, ratio))
}

function resizeSplit(ratio: number) {
  emit('update:layout', { ...props.layout, ratio: clampRatio(ratio) })
}

function startResize(event: PointerEvent) {
  if (event.button !== 0) return
  event.preventDefault()
  const handle = event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
}

function dragSidebarWidth(event: PointerEvent) {
  if ((event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId)) resizeSidebar(window.innerWidth - event.clientX)
}

function dragSplitWidth(event: PointerEvent) {
  if (panel.value && panelWidth.value && (event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId)) {
    resizeSplit((event.clientX - panel.value.getBoundingClientRect().left) / panelWidth.value)
  }
}

function dropSession(id: SidebarPaneId) {
  const target = platform.personalConversations.find(chat => chat.id === ui.dragging)
  ui.dragging = ''
  sideDrop.value = undefined
  if (target && !target.archived && target.id !== props.conversation?.id) openTab(`session:${target.id}`, id, true)
}
const webLink = ref<{ url: string }>()
function openWeb(url: string) {
  webLink.value = { url }
  openTab('browser', focused.value, true)
}
defineExpose({ dropSession, openTab, openFile, openArtifact, focusTab, openWeb })
</script>

<template>
  <aside id="conversation-right-sidebar" ref="panel" class="right-sidebar" aria-label="会话右侧栏"
    :class="{ 'is-split': !!layout.secondary, 'is-stacked': stacked }" :style="{ '--split-ratio': splitRatio * 100 + '%' }" @dragend="endDrag">
    <div v-if="!overlay" class="sidebar-resize" role="separator" tabindex="0" aria-label="调整右侧栏宽度" aria-orientation="vertical"
      @pointerdown="startResize" @pointermove="dragSidebarWidth"
      @keydown.left.prevent="resizeSidebar(panelWidth + 24)" @keydown.right.prevent="resizeSidebar(panelWidth - 24)" />
    <template v-for="item in panes" :key="item.id">
      <header class="sidebar-toolbar" :style="{ gridArea: item.id + '-tabs' }" @focusin="focusPane(item.id)">
        <div class="sidebar-tabs" role="tablist" :aria-label="item.id === 'primary' ? '工具窗格一' : '工具窗格二'"
          @dragover="onDragOver($event, item.id)" @drop="dropTab($event, item.id)">
          <el-dropdown v-for="(tab, index) in item.state.tabs" :key="tab" trigger="contextmenu" placement="bottom-start" :show-arrow="false"
            :trigger-keys="[]" :tabindex="-1" :disabled="!canClose(tab)"
            :aria-label="'管理标签 ' + tabLabel(tab)" @command="tabCommand($event, item.id, tab)">
            <div class="sidebar-tab"
              :class="{ selected: item.state.active === tab, 'quiet-tab': !canClose(tab), 'drop-target': dropTarget?.pane === item.id && dropTarget.tab === tab }"
              draggable="true" @dragstart="startDrag($event, item.id, tab)"
              @dragover.stop="onDragOver($event, item.id, tab)" @drop.stop="dropTab($event, item.id, tab)">
              <button :id="tabId(item.id, tab)" type="button" role="tab" :aria-selected="item.state.active === tab"
                :aria-controls="tabId(item.id, tab) + '-panel'" :tabindex="item.state.active === tab ? 0 : -1" :title="tabLabel(tab)"
                @keydown="onTabKey($event, item.id, tab)" @click="select(item.id, tab)">
                <component :is="tabIcon(tab)" :size="14" aria-hidden="true" /><span>{{ tabLabel(tab) }}</span>
                <PluginDebugBadge v-if="tab === debugExtension?.tab" />
              </button>
              <button v-if="canClose(tab)" type="button" class="tab-close" :aria-label="'关闭标签 ' + tabLabel(tab)"
                :tabindex="item.state.active === tab ? 0 : -1" @click="closeTab(item.id, tab)">
                <X :size="12" aria-hidden="true" />
              </button>
            </div>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="close">关闭标签</el-dropdown-item>
                <el-dropdown-item v-if="item.state.tabs.length > 1" command="others">关闭其他标签</el-dropdown-item>
                <el-dropdown-item v-if="index < item.state.tabs.length - 1" command="right">关闭右侧标签</el-dropdown-item>
                <el-dropdown-item v-if="layout.secondary || canSplit" command="move" divided>
                  {{ layout.secondary ? '移到另一窗格' : '移到新窗格' }}
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
        <button v-if="!item.state.tabs.includes('guide')" type="button" class="toolbar-button" aria-label="新建标签" title="新建标签" @click="openTab('guide', item.id)">
          <Plus :size="16" />
        </button>
        <template v-if="item.id === (layout.secondary ? 'secondary' : 'primary')">
          <button v-if="!overlay || expanded" type="button" class="toolbar-button" aria-label="拆分工具窗格"
            :title="splitIssue || '拆分工具窗格'" :aria-description="splitIssue || undefined" :aria-disabled="!canSplit"
            @click="splitPane"><Columns2 :size="15" /></button>
          <button v-if="!overlay || expanded" type="button" class="toolbar-button" :aria-label="expanded ? '退出全屏' : '全屏右侧栏'"
            :title="expanded ? '退出全屏' : '全屏右侧栏'" @click="emit('expand')">
            <component :is="expanded ? Minimize2 : Maximize2" :size="15" />
          </button>
          <button type="button" class="toolbar-button"
            aria-label="收起右侧栏" title="收起右侧栏" aria-expanded="true" aria-controls="conversation-right-sidebar" @click="emit('close')">
            <PanelRightClose :size="18" aria-hidden="true" />
          </button>
        </template>
      </header>
    </template>
    <div v-for="body in tabBodies" v-show="body.active" :id="tabId(body.id, body.tab) + '-panel'" :key="body.key"
      class="sidebar-tab-content" role="tabpanel" :aria-labelledby="tabId(body.id, body.tab)"
      :style="{ gridArea: body.id + '-body' }" @focusin="focusPane(body.id)" @pointerdown="focusPane(body.id)">
      <slot v-if="body.tab.startsWith('session:')" name="session" :id="body.tab.slice(8)" :visible="body.active && layout.open" />
      <slot v-else-if="body.tab === 'extension:' + cadExtensionId" name="cad" />
      <slot v-else-if="body.tab === debugExtension?.tab" name="debug-extension" />
      <ConversationSidebarPane v-else :tab="body.tab" :debug-extension="debugExtension" :web-link="webLink" :active-file-id="activeFileId" :conversation="conversation" :directory="directory" :tasks="tasks" :can-save="canSave" :can-reference="canReference"
        @open-tab="(tab, replaceGuide) => openTab(tab, body.id, replaceGuide)" @reference="emit('reference', $event)" @edit-artifact="emit('editArtifact', $event)" />
    </div>
    <template v-if="ui.dragging && ui.dragging !== conversation?.id">
      <div v-for="item in panes" :key="item.id" class="sidebar-drop-zones" :style="{ gridArea: item.id + '-body' }">
        <div class="sidebar-drop-zone" :class="{ 'is-target': sideDrop === item.id }" @dragover.prevent="sideDrop = item.id"
          @dragleave="sideDrop = undefined" @drop.prevent.stop="dropSession(item.id)">在此窗格打开会话</div>
      </div>
    </template>
    <template v-if="dragged">
      <div v-for="item in panes" :key="item.id" class="sidebar-drop-zones" aria-hidden="true" :style="{ gridArea: item.id + '-body' }">
        <template v-if="canSplit">
          <div v-for="edge in (['left', 'right'] as const)" :key="edge" class="sidebar-drop-zone" :class="{ 'is-target': dropTarget?.edge === edge }"
            @dragenter="onDragOver($event, item.id, undefined, edge)" @dragover="onDragOver($event, item.id, undefined, edge)"
            @drop="dropTab($event, item.id, undefined, edge)">
            <Columns2 :size="18" />{{ edge === 'left' ? '分到左侧' : '分到右侧' }}
          </div>
        </template>
        <div v-else class="sidebar-drop-zone" :class="{ 'is-target': dropTarget?.pane === item.id && !dropTarget.tab }"
          @dragenter="onDragOver($event, item.id)" @dragover="onDragOver($event, item.id)" @drop="dropTab($event, item.id)">
          <PanelRightClose :size="18" />移到此窗格
        </div>
      </div>
    </template>
    <div v-if="layout.secondary && !stacked" class="sidebar-splitter" role="separator" tabindex="0" aria-label="调整工具窗格比例" aria-orientation="vertical"
      :aria-valuenow="Math.round(splitRatio * 100)" :aria-valuemin="Math.round(minRatio * 100)" :aria-valuemax="Math.round((1 - minRatio) * 100)"
      @pointerdown="startResize"
      @pointermove="dragSplitWidth"
      @keydown.left.prevent="resizeSplit(splitRatio - .05)" @keydown.right.prevent="resizeSplit(splitRatio + .05)" />
  </aside>
</template>

<style scoped>
@import '../conversationSidebar.css';

.right-sidebar { grid-template: 'primary-tabs' auto 'primary-body' minmax(0, 1fr) / minmax(0, 1fr); }
.right-sidebar.is-split { grid-template: 'primary-tabs secondary-tabs' auto 'primary-body secondary-body' minmax(0, 1fr) / minmax(0, var(--split-ratio)) minmax(0, 1fr); }
.right-sidebar.is-stacked { grid-template: 'primary-tabs' auto 'primary-body' minmax(0, 1fr) 'secondary-tabs' auto 'secondary-body' minmax(0, 1fr) / minmax(0, 1fr); }
.sidebar-tab-content { display: flex; min-width: 0; min-height: 0; }
.sidebar-toolbar { gap: 3px; padding: 5px 7px; }
.sidebar-tabs { scrollbar-width: none; }
.sidebar-tab { border-radius: 8px; }
.sidebar-tab.selected { background: var(--surface-hover); color: var(--text); }
.sidebar-tab.quiet-tab { background: transparent; color: var(--muted); }
.sidebar-tab.drop-target { box-shadow: inset 2px 0 var(--accent); }
.sidebar-tab button { cursor: grab; }
.sidebar-tab button svg { flex: none; }
.sidebar-tab .tab-close { margin-inline-end: 3px; padding-inline: 3px; min-height: 23px; border-radius: 5px; opacity: 0; cursor: pointer; }
.sidebar-tab:is(.selected, :hover, :focus-within) .tab-close { opacity: 1; }
.tab-close:hover { color: var(--text); background: var(--surface-hover); }
.toolbar-button[aria-disabled='true'] { opacity: .45; cursor: default; }
.toolbar-button[aria-disabled='true']:hover { background: transparent; color: var(--muted); }
.sidebar-splitter, .sidebar-resize { position: absolute; z-index: 2; inset-block: 0; width: 7px; cursor: col-resize; touch-action: none; }
.sidebar-splitter { inset-inline-start: calc(var(--split-ratio) - 3px); background: linear-gradient(var(--line), var(--line)) center / 1px 100% no-repeat; }
.sidebar-resize { inset-inline-start: 0; }
.sidebar-splitter:hover, .sidebar-resize:hover { background: var(--surface-hover); }
.is-stacked .sidebar-toolbar:last-of-type { border-top: 1px solid var(--line); }
.sidebar-drop-zones { z-index: 1; display: flex; gap: 6px; min-width: 0; min-height: 0; padding: 8px; background: color-mix(in srgb, var(--canvas) 82%, transparent); }
.sidebar-drop-zone {
  display: grid; flex: 1; place-content: center; justify-items: center; gap: 6px; min-width: 0; border: 1px dashed var(--line-strong);
  border-radius: 10px; color: var(--muted); font-size: 12px; text-align: center;
}
.sidebar-drop-zone.is-target { background: var(--soft); border-color: var(--accent); color: var(--accent); }
@media (pointer: coarse) { .sidebar-tab .tab-close { opacity: 1; } }
</style>
