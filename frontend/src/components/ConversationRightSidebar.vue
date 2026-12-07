<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { Clock, Columns2, Compass, FileText, FolderOpen, Globe, Maximize2, Minimize2, PanelRightClose, Plus, Terminal, X } from 'lucide-vue-next'
import type { Conversation } from '@/stores/platform'
import type { ResolvedWorkspaceDirectory } from '@/workspaceDirectory'
import { sidebarGuide, type SidebarLayout, type SidebarPane, type SidebarPaneId, type SidebarTab } from './conversationSidebarLayout'
import ConversationSidebarPane from './ConversationSidebarPane.vue'

const props = defineProps<{
  layout: SidebarLayout
  conversation?: Conversation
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
const panel = ref<HTMLElement>()
const closeButton = ref<HTMLButtonElement>()
const panelWidth = ref(0)
const dragged = ref<{ pane: SidebarPaneId; tab: SidebarTab }>()
const dropTarget = ref<{ pane: SidebarPaneId; tab?: SidebarTab }>()
const panes = computed((): { id: SidebarPaneId; state: SidebarPane }[] => [
  { id: 'primary', state: props.layout },
  ...(props.layout.secondary ? [{ id: 'secondary' as const, state: props.layout.secondary }] : []),
])
const focused = computed<SidebarPaneId>(() => props.layout.secondary && props.layout.focused === 'secondary' ? 'secondary' : 'primary')
const canSplit = computed(() => !props.layout.secondary && panelWidth.value >= 500)
const tools = {
  guide: { label: '引导', icon: Compass },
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
  if (tab.startsWith('file:')) return props.directory?.files.find(file => file.id === tab.slice(5))?.name ?? '文件'
  if (tab.startsWith('artifact:')) {
    const id = tab.slice(9)
    return props.directory?.files.find(file => file.id === 'artifact-' + id)?.name
      ?? props.conversation?.messages.find(message => message.id === id)?.artifactName ?? '产物'
  }
  return tools[tab as keyof typeof tools]?.label ?? '工具'
}

function tabIcon(tab: SidebarTab) {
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
  if (target) updatePane(id, { tabs: target.tabs, active: tab })
}

function withoutTab(source: SidebarPane, tab: SidebarTab): SidebarPane {
  const index = source.tabs.indexOf(tab)
  const tabs = source.tabs.filter(item => item !== tab)
  return { tabs, active: source.active === tab ? tabs[Math.min(index, tabs.length - 1)] ?? 'guide' : source.active }
}

function openTab(tab: SidebarTab, id = focused.value, replaceGuide = false) {
  const target = pane(id)
  if (!target) return
  const existing = tab === 'guide' ? undefined : panes.value.find(item => item.state.tabs.includes(tab))
  if (existing && existing.id !== id) {
    const remaining = replaceGuide ? withoutTab(target, 'guide') : target
    const selected = { tabs: existing.state.tabs, active: tab }
    if (!remaining.tabs.length) savePanes(selected)
    else if (existing.id === 'primary') savePanes(selected, remaining)
    else savePanes(remaining, selected, 'secondary')
    return
  }
  const tabs = replaceGuide ? target.tabs.filter(item => item !== 'guide') : [...target.tabs]
  if (!tabs.includes(tab)) tabs.push(tab)
  updatePane(id, { tabs, active: tab })
}

function canClose(tab: SidebarTab) {
  return tab !== 'guide' || !!props.layout.secondary || props.layout.tabs.length > 1
}

function closeTab(id: SidebarPaneId, tab: SidebarTab) {
  const target = pane(id)
  if (!target || !canClose(tab)) return
  const next = withoutTab(target, tab)
  if (next.tabs.length) updatePane(id, next)
  else if (id === 'secondary') savePanes(props.layout)
  else if (props.layout.secondary) savePanes(props.layout.secondary)
  else emit('update:layout', { ...props.layout, ...sidebarGuide, focused: 'primary', open: false })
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

function onDragOver(event: DragEvent, id: SidebarPaneId, tab?: SidebarTab) {
  if (!dragged.value) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  dropTarget.value = { pane: id, tab }
}

function dropTab(event: DragEvent, id: SidebarPaneId, before?: SidebarTab) {
  const moved = dragged.value
  endDrag()
  const target = pane(id)
  const source = moved && pane(moved.pane)
  if (!moved || !target || !source || (moved.pane === id && before === moved.tab)) return
  event.preventDefault()
  const nextSource = withoutTab(source, moved.tab)
  const tabs = target.tabs.filter(tab => tab !== moved.tab)
  const insertion = before === undefined ? tabs.length : tabs.indexOf(before)
  tabs.splice(insertion < 0 ? tabs.length : insertion, 0, moved.tab)
  const nextTarget = { tabs, active: moved.tab }
  if (moved.pane === id) updatePane(id, nextTarget)
  else if (!nextSource.tabs.length) savePanes(nextTarget)
  else if (id === 'primary') savePanes(nextTarget, nextSource)
  else savePanes(nextSource, nextTarget, 'secondary')
}

function resizeSidebar(width: number) {
  const bounded = Math.max(300, Math.min(960, window.innerWidth * .7, width))
  emit('update:layout', { ...props.layout, width: bounded })
}

function resizeSplit(ratio: number) {
  emit('update:layout', { ...props.layout, ratio: Math.min(.7, Math.max(.3, ratio)) })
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

function focusClose() {
  closeButton.value?.focus({ preventScroll: true })
}

defineExpose({ openTab, openFile, openArtifact, focusClose })
</script>

<template>
  <aside id="conversation-right-sidebar" ref="panel" class="right-sidebar" aria-label="会话右侧栏"
    :class="{ 'is-split': !!layout.secondary }" :style="{ '--split-ratio': (layout.ratio ?? .5) * 100 + '%' }" @dragend="endDrag">
    <div v-if="!overlay" class="sidebar-resize" role="separator" tabindex="0" aria-label="调整右侧栏宽度" aria-orientation="vertical"
      @pointerdown="startResize" @pointermove="dragSidebarWidth"
      @keydown.left.prevent="resizeSidebar(panelWidth + 24)" @keydown.right.prevent="resizeSidebar(panelWidth - 24)" />
    <section v-for="item in panes" :key="item.id" class="sidebar-pane" :aria-label="item.id === 'primary' ? '工具窗格一' : '工具窗格二'"
      @focusin="focusPane(item.id)" @dragover="onDragOver($event, item.id)" @drop="dropTab($event, item.id)">
      <header class="sidebar-toolbar">
        <div class="sidebar-tabs" role="group" aria-label="右侧栏标签">
          <div v-for="tab in item.state.tabs" :key="tab" class="sidebar-tab"
            :class="{ selected: item.state.active === tab, 'drop-target': dropTarget?.pane === item.id && dropTarget.tab === tab }"
            draggable="true" @dragstart="startDrag($event, item.id, tab)"
            @dragover.stop="onDragOver($event, item.id, tab)" @drop.stop="dropTab($event, item.id, tab)">
            <button type="button" :aria-pressed="item.state.active === tab" :title="tabLabel(tab)" @click="select(item.id, tab)">
              <component :is="tabIcon(tab)" :size="14" aria-hidden="true" /><span>{{ tabLabel(tab) }}</span>
            </button>
            <button v-if="canClose(tab)" type="button" class="tab-close" :aria-label="'关闭标签 ' + tabLabel(tab)" @click="closeTab(item.id, tab)">
              <X :size="12" />
            </button>
          </div>
        </div>
        <button v-if="!item.state.tabs.includes('guide')" type="button" class="toolbar-button" aria-label="新建标签" title="新建标签" @click="openTab('guide', item.id)">
          <Plus :size="16" />
        </button>
        <template v-if="item.id === (layout.secondary ? 'secondary' : 'primary')">
          <button v-if="!overlay || expanded" type="button" class="toolbar-button" aria-label="拆分工具窗格" title="拆分工具窗格" :disabled="!canSplit"
            @click="savePanes(layout, sidebarGuide, 'secondary')"><Columns2 :size="15" /></button>
          <button v-if="!overlay || expanded" type="button" class="toolbar-button" :aria-label="expanded ? '退出全屏' : '全屏右侧栏'"
            :title="expanded ? '退出全屏' : '全屏右侧栏'" @click="emit('expand')">
            <component :is="expanded ? Minimize2 : Maximize2" :size="15" />
          </button>
          <button :ref="node => closeButton = (node ?? undefined) as HTMLButtonElement | undefined" type="button" class="toolbar-button"
            aria-label="收起右侧栏" title="收起右侧栏" aria-expanded="true" aria-controls="conversation-right-sidebar" @click="emit('close')">
            <PanelRightClose :size="18" aria-hidden="true" />
          </button>
        </template>
      </header>
      <ConversationSidebarPane :pane="item.state" :conversation="conversation" :directory="directory" :tasks="tasks" :can-save="canSave" :can-reference="canReference"
        @open-tab="(tab, replaceGuide) => openTab(tab, item.id, replaceGuide)" @reference="emit('reference', $event)" @edit-artifact="emit('editArtifact', $event)" />
    </section>
    <div v-if="layout.secondary" class="sidebar-divider" role="separator" tabindex="0" aria-label="调整工具窗格比例" aria-orientation="vertical"
      @pointerdown="startResize"
      @pointermove="dragSplitWidth"
      @keydown.left.prevent="resizeSplit((layout.ratio ?? .5) - .05)" @keydown.right.prevent="resizeSplit((layout.ratio ?? .5) + .05)" />
  </aside>
</template>

<style scoped>
.right-sidebar { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; min-height: 0; overflow: hidden; background: var(--canvas); container-type: inline-size; }
.right-sidebar.is-split { grid-template-columns: minmax(0, var(--split-ratio)) minmax(0, 1fr); }
.sidebar-pane { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.sidebar-pane + .sidebar-pane { border-inline-start: 1px solid var(--line); }
.sidebar-toolbar { display: flex; flex: none; align-items: center; gap: 4px; min-width: 0; padding: 6px; border-bottom: 1px solid var(--line); }
.sidebar-tabs { display: flex; flex: 1; align-items: center; gap: 3px; min-width: 0; overflow: auto; scrollbar-width: thin; }
.sidebar-tab { display: flex; align-items: center; flex: 0 0 auto; min-width: 0; border-radius: 6px; color: var(--muted); }
.sidebar-tab.selected { color: var(--accent); background: var(--soft); }
.sidebar-tab.drop-target { box-shadow: inset 2px 0 var(--accent); }
.sidebar-tab button, .toolbar-button { display: flex; align-items: center; border: 0; background: transparent; color: inherit; }
.sidebar-tab button { gap: 5px; min-height: 30px; padding: 5px 6px; font-size: 12px; cursor: grab; }
.sidebar-tab button span { max-width: 132px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sidebar-tab .tab-close { padding-inline: 3px 5px; cursor: pointer; }
.sidebar-tab button:focus-visible { outline-offset: -2px; }
.toolbar-button { flex: none; justify-content: center; width: 28px; height: 30px; border-radius: 6px; color: var(--muted); }
.toolbar-button:enabled:hover, .tab-close:hover { color: var(--accent); background: var(--soft); }
.toolbar-button:disabled { opacity: .4; }
.sidebar-divider, .sidebar-resize { position: absolute; z-index: 2; inset-block: 0; width: 7px; cursor: col-resize; touch-action: none; }
.sidebar-divider { inset-inline-start: calc(var(--split-ratio) - 3px); }
.sidebar-resize { inset-inline-start: 0; }
.sidebar-divider:hover, .sidebar-resize:hover { background: var(--soft); }
@container (max-width: 480px) {
  .right-sidebar.is-split > .sidebar-pane { grid-column: 1 / -1; }
  .sidebar-pane + .sidebar-pane { border-inline-start: 0; border-top: 1px solid var(--line); }
  .sidebar-divider { display: none; }
}
</style>
