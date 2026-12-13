<script setup lang="ts">
import { demoStorage } from '@/demoStorage'
import { computed, nextTick, ref, useId, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  Archive, ArchiveRestore, ArchiveX, Bot, Check, ChevronDown, ChevronsUpDown, CircleAlert, Clock,
  Ellipsis, FolderOpen, List, MessagesSquare, Pencil, Search, SlidersHorizontal, X,
} from 'lucide-vue-next'
import { ElMessage, ElMessageBox } from 'element-plus'
import SidebarRecentSection from '@/components/SidebarRecentSection.vue'
import { moveInOrder, reconcileConversationOrder, withDraftFirst, type InsertSide } from '@/conversationOrder'
import { usePersonalAutomationsStore } from '@/stores/personalAutomations'
import { usePlatformStore, type Conversation } from '@/stores/platform'
import { workspaceDirectoryKey, type WorkspaceDirectoryDisplay } from '@/workspaceDirectory'

const props = defineProps<{ compact: boolean }>()
const emit = defineEmits<{ navigate: [] }>()
const store = usePlatformStore()
const route = useRoute()
const automations = usePersonalAutomationsStore()
const scheduledConversationIds = computed(() => new Set(automations.tasks.filter(task => task.status === 'active' && task.target !== 'new_each' && task.sessionId).map(task => task.sessionId)))

const groupOptions = [
  { value: 'directory', label: '工作目录', icon: FolderOpen },
  { value: 'assistant', label: '助理', icon: Bot },
  { value: 'flat', label: '单列表', icon: List },
] as const
const sortOptions = [
  { value: 'recent', label: '最近更新', icon: Clock },
  { value: 'manual', label: '手动排序', icon: ChevronsUpDown },
] as const
const archiveOptions = [
  { value: 'hide', label: '隐藏已归档', icon: ArchiveX },
  { value: 'all', label: '全部会话', icon: MessagesSquare },
  { value: 'archived', label: '仅显示已归档', icon: Archive },
] as const
type Preferences = {
  groupBy: (typeof groupOptions)[number]['value']
  sortBy: (typeof sortOptions)[number]['value']
  archiveFilter: (typeof archiveOptions)[number]['value']
  conversationOrders: Record<string, string[]>
  lastUserMessages?: Record<string, string>
  groupOrders: Partial<Record<GroupedView, string[]>>
  collapsedGroups: string[]
}
type GroupedView = Exclude<Preferences['groupBy'], 'flat'>
type Setting = Preferences['groupBy'] | Preferences['sortBy'] | Preferences['archiveFilter']
const ungroupedIds = { directory: 'directory:directory-unavailable', assistant: 'assistant:assistant-unavailable' }

const memberId = store.currentUser.id
const storageKey = `ai-worker-conversation-list:${memberId}`
const defaults: Preferences = {
  groupBy: 'directory', sortBy: 'recent', archiveFilter: 'hide', conversationOrders: {},
  groupOrders: {}, collapsedGroups: [],
}

function storedIds(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(id => typeof id === 'string') : []
}

function loadPreferences(): Preferences {
  try {
    const saved = JSON.parse(demoStorage.get(storageKey) ?? 'null') as (Partial<Preferences> & {
      manualOrders?: Record<string, string[]>
      manualOrder?: string[]
    }) | null
    const sortBy = sortOptions.find(option => option.value === saved?.sortBy)?.value ?? defaults.sortBy
    const previousOrders = saved?.conversationOrders ?? saved?.manualOrders
    const conversationOrders = Object.fromEntries(
      Object.entries(previousOrders ?? {})
        .filter(([, ids]) => Array.isArray(ids))
        .map(([key, ids]) => [key, storedIds(ids)] as const),
    )
    if (!previousOrders && Array.isArray(saved?.manualOrder)) {
      conversationOrders.legacy = storedIds(saved.manualOrder)
    }
    const lastUserMessages = saved?.lastUserMessages && typeof saved.lastUserMessages === 'object'
      ? Object.fromEntries(Object.entries(saved.lastUserMessages).filter(([, id]) => typeof id === 'string')) : undefined
    return {
      groupBy: groupOptions.find(option => option.value === saved?.groupBy)?.value ?? defaults.groupBy,
      sortBy,
      archiveFilter: archiveOptions.find(option => option.value === saved?.archiveFilter)?.value ?? defaults.archiveFilter,
      conversationOrders,
      lastUserMessages,
      groupOrders: { directory: storedIds(saved?.groupOrders?.directory), assistant: storedIds(saved?.groupOrders?.assistant) },
      collapsedGroups: storedIds(saved?.collapsedGroups),
    }
  } catch {
    return defaults
  }
}

const preferences = ref(loadPreferences())
const settings = computed(() => [
  { label: '分组方式', options: groupOptions, selected: preferences.value.groupBy },
  { label: '排序方式', options: sortOptions, selected: preferences.value.sortBy },
  { label: '筛选会话', options: archiveOptions, selected: preferences.value.archiveFilter },
])

function updatePreferences(changes: Partial<Preferences>) {
  preferences.value = { ...preferences.value, ...changes }
  try {
    demoStorage.set(storageKey, JSON.stringify(preferences.value))
  } catch {
    // Preferences remain available until the list is unmounted.
  }
}

function pickSetting(value: Setting) {
  const group = groupOptions.find(option => option.value === value)
  if (group) return updatePreferences({ groupBy: group.value })
  const sort = sortOptions.find(option => option.value === value)
  if (sort) return updatePreferences({ sortBy: sort.value })
  const filter = archiveOptions.find(option => option.value === value)
  if (filter) updatePreferences({ archiveFilter: filter.value })
}

const searchOpen = ref(false)
const searchInput = ref<HTMLInputElement>()
const searchToggle = ref<HTMLButtonElement>()
const query = ref('')
const groupIdPrefix = useId()
const collapsedGroups = computed(() => new Set(preferences.value.collapsedGroups))
const normalize = (text: string) => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase()
const searchTerm = computed(() => normalize(query.value))

function resetSearch() {
  searchOpen.value = false
  query.value = ''
}

function toggleSearch() {
  if (searchOpen.value) {
    resetSearch()
    void nextTick(() => searchToggle.value?.focus())
  } else {
    searchOpen.value = true
    void nextTick(() => searchInput.value?.focus())
  }
}

function groupContentId(group: HistoryGroup) {
  return `${groupIdPrefix}-${encodeURIComponent(group.id)}`
}

function toggleGroup(group: HistoryGroup) {
  const next = new Set(collapsedGroups.value)
  if (next.has(group.id)) next.delete(group.id)
  else next.add(group.id)
  updatePreferences({ collapsedGroups: [...next] })
}

watch(() => props.compact, resetSearch)

function findMatch(chat: Conversation, directory: WorkspaceDirectoryDisplay | undefined, assistant: string, term: string) {
  if (normalize(chat.title).includes(term) || normalize(chat.id).includes(term)) return ''
  if (directory && (normalize(directory.label).includes(term) || normalize(directory.path).includes(term))) return directory.label
  if (normalize(assistant).includes(term)) return assistant
  for (const message of chat.messages) {
    const text = message.text.trim().replace(/\s+/g, ' ')
    const start = text.toLocaleLowerCase().indexOf(term)
    if (start < 0) continue
    const from = Math.max(0, start - 16)
    const to = Math.min(text.length, start + term.length + 32)
    return `${from ? '…' : ''}${text.slice(from, to)}${to < text.length ? '…' : ''}`
  }
}

type HistoryRow = { chat: Conversation; bindingStatus: string; match?: string }
type HistoryGroup = { id: string; label?: string; path?: string; rows: HistoryRow[] }
type HistoryScope = { id: string; label?: string; path?: string; members: Conversation[] }

const history = computed(() => {
  const byDirectory = new Map<string, HistoryScope>()
  const byAssistant = new Map<string, HistoryScope>()
  const currentDirectories = new Map<string, WorkspaceDirectoryDisplay | undefined>()
  const currentAssistants = new Map(store.visibleAssistants.map(assistant => [assistant.id, assistant.name]))
  const historicalDirectories = new Map<string, WorkspaceDirectoryDisplay>()
  const historicalAssistants = new Map<string, string>()
  const unavailableAssistants = new Map<string, boolean>()
  const metadata = new Map<string, HistoryRow & { directory?: WorkspaceDirectoryDisplay; assistant?: string }>()
  const chats = store.personalConversations

  function add(scopes: Map<string, HistoryScope>, id: string, chat: Conversation, label?: string, path?: string) {
    let scope = scopes.get(id)
    if (!scope) {
      scope = { id, label, path, members: [] }
      scopes.set(id, scope)
    }
    scope.members.push(chat)
  }

  for (const chat of chats) {
    const directoryId = workspaceDirectoryKey(chat.directory ?? {})
    if (chat.directoryLabel?.label && !historicalDirectories.has(directoryId)) historicalDirectories.set(directoryId, chat.directoryLabel)
    const assistantName = chat.assistantLabel || chat.assistantConfiguration?.assistantName
    if (assistantName && !historicalAssistants.has(chat.assistantId)) historicalAssistants.set(chat.assistantId, assistantName)
  }

  for (const chat of chats) {
    const directoryId = workspaceDirectoryKey(chat.directory ?? {})
    if (!currentDirectories.has(directoryId)) {
      const resolved = store.resolveConversationDirectory(chat.directory)
      currentDirectories.set(directoryId, resolved && { label: resolved.label, path: resolved.path })
    }
    if (!unavailableAssistants.has(chat.assistantId)) {
      unavailableAssistants.set(chat.assistantId, !!store.conversationAssistantIssue(chat.assistantId))
    }
    const currentDirectory = currentDirectories.get(directoryId)
    const currentAssistant = currentAssistants.get(chat.assistantId)
    const directory = currentDirectory ?? historicalDirectories.get(directoryId)
    const assistant = currentAssistant ?? historicalAssistants.get(chat.assistantId)
    const bindingStatus = [!currentDirectory ? '工作目录不可用' : '',
      unavailableAssistants.get(chat.assistantId) ? '助理不可用' : ''].filter(Boolean).join('、')
    metadata.set(chat.id, {
      chat, bindingStatus,
      directory: currentDirectory ?? chat.directoryLabel ?? directory,
      assistant: currentAssistant || chat.assistantLabel || chat.assistantConfiguration?.assistantName || assistant,
    })
    add(byDirectory, directory ? `directory:${directoryId}` : ungroupedIds.directory, chat, directory?.label, directory?.path)
    add(byAssistant, assistant ? `assistant:${chat.assistantId}` : ungroupedIds.assistant, chat, assistant)
  }

  const sortGroups = (scopes: Map<string, HistoryScope>) => [...scopes.values()]
    .sort((a, b) => (a.path ?? a.label ?? '').localeCompare(b.path ?? b.label ?? '', 'zh-CN') || a.id.localeCompare(b.id))
  const scopes: Record<Preferences['groupBy'], HistoryScope[]> = {
    directory: sortGroups(byDirectory), assistant: sortGroups(byAssistant), flat: [{ id: 'flat', members: chats }],
  }
  return { metadata, scopes }
})

const groupOrder = computed(() => {
  const { groupBy, groupOrders } = preferences.value
  if (groupBy === 'flat' || searchTerm.value) return
  const scopes = new Map(history.value.scopes[groupBy].map(scope => [scope.id, scope]))
  const ungroupedId = ungroupedIds[groupBy]
  const ungrouped = scopes.get(ungroupedId)
  scopes.delete(ungroupedId)
  const saved = (groupOrders[groupBy] ?? []).filter(id => id !== ungroupedId)
  const complete = [...new Set([...saved, ...scopes.keys()])]
  const orderedScopes = complete.flatMap(id => scopes.get(id) ?? [])
  if (ungrouped) orderedScopes.push(ungrouped)
  return { view: groupBy, complete, scopes: orderedScopes }
})

const currentDraftId = computed(() => {
  const id = route.params.id
  if (typeof id === 'string' && route.path.startsWith('/work/chat/') && history.value.metadata.get(id)?.chat.messages.length === 0) return id
})

const orders = computed<Record<string, string[]>>(() => {
  const { conversationOrders } = preferences.value
  return Object.fromEntries(Object.values(history.value.scopes).flat().map(scope => {
    const saved = conversationOrders[scope.id] ?? conversationOrders.legacy
    const ids = saved ? reconcileConversationOrder(scope.members, saved) : scope.members.map(chat => chat.id)
    return [scope.id, withDraftFirst(ids, currentDraftId.value)] as const
  }))
})

watch(currentDraftId, id => {
  if (!id || store.currentUser.id !== memberId) return
  // Keep the selected draft at the top after its first message lands.
  updatePreferences({ conversationOrders: { ...preferences.value.conversationOrders, ...orders.value } })
}, { flush: 'sync', immediate: true })

const latestUserMessages = computed(() => Object.fromEntries(store.personalConversations.flatMap(chat => {
  for (let index = chat.messages.length - 1; index >= 0; index--) {
    const message = chat.messages[index]!
    if (message.role === 'user') return [[chat.id, message.id] as const]
  }
  return []
})))

watch(latestUserMessages, messages => {
  if (store.currentUser.id !== memberId) return
  const { conversationOrders, lastUserMessages, sortBy } = preferences.value
  const messageIds = Object.keys(messages)
  const changedIds = messageIds.filter(id => lastUserMessages?.[id] !== messages[id])
  if (lastUserMessages && !changedIds.length && Object.keys(lastUserMessages).length === messageIds.length) return

  const nextOrders = { ...conversationOrders, ...orders.value }
  if (lastUserMessages && sortBy === 'recent' && changedIds.length) {
    const updated = new Set(changedIds)
    for (const scope of Object.values(history.value.scopes).flat()) {
      const promoted = scope.members.filter(chat => updated.has(chat.id) && !chat.archived).map(chat => chat.id)
      if (!promoted.length) continue
      const promotedIds = new Set(promoted)
      nextOrders[scope.id] = [...promoted, ...nextOrders[scope.id]!.filter(id => !promotedIds.has(id))]
    }
  }
  updatePreferences({ conversationOrders: nextOrders, lastUserMessages: messages })
}, { flush: 'sync', immediate: true })

const groups = computed<HistoryGroup[]>(() => {
  const { archiveFilter } = preferences.value
  const term = searchTerm.value
  const { metadata, scopes } = history.value
  const result: HistoryGroup[] = []
  for (const scope of groupOrder.value?.scopes ?? scopes.flat) {
    const ids = term ? scope.members.map(chat => chat.id) : orders.value[scope.id] ?? []
    const rows: HistoryGroup['rows'] = []
    for (const id of ids) {
      const entry = metadata.get(id)
      if (!entry) continue
      const { chat, assistant, directory, bindingStatus } = entry
      if (!chat.messages.length && (term || chat.id !== currentDraftId.value)) continue
      if (archiveFilter !== 'all' && !!chat.archived !== (archiveFilter === 'archived')) continue
      const match = term ? findMatch(chat, directory, assistant ?? '', term) : undefined
      if (term && match === undefined) continue
      rows.push({ chat, match, bindingStatus })
    }
    if (rows.length) result.push({ id: scope.id, label: scope.label, path: scope.path, rows })
  }
  return result
})
const emptyMessage = computed(() => searchTerm.value ? '没有找到匹配的会话'
  : preferences.value.archiveFilter === 'archived' ? '暂无已归档会话' : '暂无会话')
const activeGroup = computed(() => groups.value.find(group => group.label && group.rows.some(
  ({ chat }) => route.path === `/work/chat/${chat.id}`,
)))

const canReorder = (chat: Conversation) => !searchTerm.value && !chat.archived && chat.messages.length > 0
type DragOrder = { scope: string; complete: readonly string[]; visible: readonly string[] }
const dragged = ref<{ scope: string; id: string }>()
const dropTarget = ref<{ id: string; side: InsertSide }>()

const groupDragOrder = computed<DragOrder | undefined>(() => {
  const order = groupOrder.value
  const namedGroups = groups.value.filter(group => group.label)
  if (order && namedGroups.length > 1) {
    return { scope: order.view, complete: order.complete, visible: namedGroups.map(group => group.id) }
  }
})

function conversationDragOrder(group: HistoryGroup): DragOrder {
  return { scope: group.id, complete: orders.value[group.id] ?? [], visible: group.rows.map(row => row.chat.id) }
}

function saveConversationOrder(groupId: string, next: string[]) {
  updatePreferences({ conversationOrders: { ...preferences.value.conversationOrders, ...orders.value, [groupId]: next } })
}

function startDrag(event: DragEvent, scope: string | undefined, id: string) {
  if (!scope || !event.dataTransfer) return event.preventDefault()
  event.dataTransfer.clearData()
  event.dataTransfer.setData('text/plain', id)
  event.dataTransfer.effectAllowed = 'move'
  dragged.value = { scope, id }
}

function dragPlacement(event: DragEvent, order: DragOrder, targetId: string) {
  const source = dragged.value
  if (!source || source.scope !== order.scope || !(event.currentTarget instanceof HTMLElement)) return
  const rect = event.currentTarget.getBoundingClientRect()
  const side: InsertSide = targetId === currentDraftId.value || event.clientY >= rect.top + rect.height / 2 ? 'after' : 'before'
  const next = moveInOrder(order.complete, order.visible, source.id, targetId, side)
  if (!next) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  return { side, next }
}

function dragOver(event: DragEvent, order: DragOrder | undefined, targetId: string) {
  if (!order || dragged.value?.scope !== order.scope) return
  const placement = dragPlacement(event, order, targetId)
  dropTarget.value = placement && { id: targetId, side: placement.side }
}

function endDrag() {
  dragged.value = undefined
  dropTarget.value = undefined
}

function leaveDrop(event: DragEvent, targetId: string) {
  const { currentTarget, relatedTarget } = event
  if (currentTarget instanceof Node && relatedTarget instanceof Node && currentTarget.contains(relatedTarget)) return
  if (dropTarget.value?.id === targetId) dropTarget.value = undefined
}

function dropConversation(event: DragEvent, group: HistoryGroup, chatId: string) {
  if (dragged.value?.scope !== group.id) return
  const placement = dragPlacement(event, conversationDragOrder(group), chatId)
  const source = group.rows.find(row => row.chat.id === dragged.value?.id)?.chat
  if (placement && source && canReorder(source)) saveConversationOrder(group.id, placement.next)
  endDrag()
}

function dropGroup(event: DragEvent, targetId: string) {
  const order = groupDragOrder.value
  const view = groupOrder.value?.view
  if (!order || !view || dragged.value?.scope !== order.scope) return
  const placement = dragPlacement(event, order, targetId)
  if (placement) updatePreferences({ groupOrders: { ...preferences.value.groupOrders, [view]: placement.next } })
  endDrag()
}

async function renameConversation(chat: Conversation) {
  const result = await ElMessageBox.prompt('', '重命名会话', {
    inputValue: chat.title,
    inputPlaceholder: '输入会话名称',
    inputValidator: value => value?.trim() ? true : '请输入会话名称',
    confirmButtonText: '保存',
    cancelButtonText: '取消',
  }).catch(() => undefined)
  const title = result?.value?.trim()
  if (!title || title === chat.title) return
  if (store.renameConversation(chat.id, title)) ElMessage.success('会话已重命名')
  else ElMessage.warning('当前会话无法重命名，请刷新后重试')
}

function rowAction(command: 'rename' | 'archive', chat: Conversation) {
  if (command === 'rename') return renameConversation(chat)
  const archived = !chat.archived
  if (!store.setConversationArchived(chat.id, archived)) {
    ElMessage.warning('会话正在回复，请稍后再试')
    return
  }
  ElMessage.success(archived ? '会话已归档' : '已取消归档')
}

function openConversation(event: MouseEvent, close: () => void) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  resetSearch()
  close()
  emit('navigate')
}
</script>

<template>
  <SidebarRecentSection label="会话" :compact="compact">
    <template #icon><MessagesSquare :size="18" :stroke-width="1.8" aria-hidden="true" /></template>
    <template #heading="{ appendTo }">
      <div v-if="searchOpen" class="conversation-list-search" @keydown.esc.stop.prevent="toggleSearch">
        <Search :size="14" aria-hidden="true" />
        <input ref="searchInput" v-model="query" type="text" aria-label="搜索会话" placeholder="搜索会话" />
        <button type="button" class="icon-button list-tool" aria-label="关闭会话搜索" title="关闭会话搜索" @click="toggleSearch">
          <X :size="14" aria-hidden="true" />
        </button>
      </div>
      <div v-else class="conversation-list-toolbar">
        <span class="sidebar-label">会话</span>
        <button ref="searchToggle" type="button" class="icon-button list-tool" aria-label="搜索会话" title="搜索会话"
          :aria-expanded="searchOpen" @click="toggleSearch">
          <Search :size="15" aria-hidden="true" />
        </button>
        <el-dropdown trigger="click" placement="bottom-end" :append-to="appendTo" max-height="calc(100dvh - 24px)"
          popper-class="conversation-list-settings" @command="pickSetting">
          <button type="button" class="icon-button list-tool" aria-label="会话列表展示设置" title="会话列表展示设置">
            <SlidersHorizontal :size="15" aria-hidden="true" />
          </button>
          <template #dropdown>
            <el-dropdown-menu>
              <li v-for="section in settings" :key="section.label" class="list-setting-group" role="group" :aria-label="section.label">
                <div class="list-setting-label" aria-hidden="true">{{ section.label }}</div>
                <ul role="presentation">
                  <el-dropdown-item v-for="option in section.options" :key="option.value" :command="option.value"
                    :aria-current="section.selected === option.value ? 'true' : undefined">
                    <component :is="option.icon" :size="15" aria-hidden="true" />{{ option.label }}
                    <Check v-if="section.selected === option.value" class="setting-check" :size="15" aria-hidden="true" />
                  </el-dropdown-item>
                </ul>
              </li>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </template>

    <template #default="{ close, appendTo }">
      <nav v-if="groups.length" class="history-nav" :aria-label="searchTerm ? '会话搜索结果' : '会话'" @dragend="endDrag">
        <div v-for="group in groups" :key="group.id" class="history-group" :class="{ 'has-heading': group.label }"
          :role="group.label ? 'group' : undefined" :aria-label="group.label"
          :data-drop-side="dropTarget?.id === group.id ? dropTarget.side : undefined"
          @dragover="dragOver($event, groupDragOrder, group.id)" @dragleave="leaveDrop($event, group.id)"
          @drop="dropGroup($event, group.id)">
          <button v-if="group.label" type="button" class="history-group-label" :title="group.path ?? group.label"
            :class="{ 'contains-active': activeGroup === group && collapsedGroups.has(group.id) }"
            :aria-expanded="!collapsedGroups.has(group.id)" :aria-controls="groupContentId(group)"
            :draggable="!!groupDragOrder" @dragstart="startDrag($event, groupDragOrder?.scope, group.id)" @click="toggleGroup(group)">
            <component :is="preferences.groupBy === 'directory' ? FolderOpen : Bot" class="history-group-icon" aria-hidden="true" />
            <span>{{ group.label }}</span>
            <ChevronDown :size="12" class="history-disclosure" aria-hidden="true" />
          </button>
          <div v-show="!group.label || !collapsedGroups.has(group.id)" :id="group.label ? groupContentId(group) : undefined"
            class="history-group-rows">
            <div v-for="{ chat, match, bindingStatus } in group.rows" :key="chat.id" class="conversation-list-row"
              :class="{ 'is-archived': chat.archived }"
              :data-drop-side="dropTarget?.id === chat.id ? dropTarget.side : undefined"
              @dragover="dragOver($event, conversationDragOrder(group), chat.id)"
              @dragleave="leaveDrop($event, chat.id)" @drop="dropConversation($event, group, chat.id)">
              <RouterLink :to="`/work/chat/${chat.id}`" exact-active-class="active" class="history-link" :draggable="canReorder(chat)"
                :title="bindingStatus ? `${chat.title}\n${bindingStatus}` : chat.title" :aria-description="bindingStatus || undefined" @click="openConversation($event, close)"
                @dragstart="startDrag($event, canReorder(chat) ? group.id : undefined, chat.id)">
                <span class="conversation-list-text">
                  <span>{{ chat.title }}</span>
                  <small v-if="match" :title="match">{{ match }}</small>
                </span>
                <CircleAlert v-if="bindingStatus" class="history-binding-status" :size="13" aria-hidden="true" />
                <Clock v-if="!chat.archived && scheduledConversationIds.has(chat.id)" :size="13" aria-label="有关联自动化任务" />
                <span v-if="chat.archived" class="archived-tag">已归档</span>
              </RouterLink>
              <el-dropdown v-if="chat.messages.length" class="conversation-row-menu" trigger="click" placement="bottom-end" :append-to="appendTo"
                @command="rowAction($event, chat)">
                <button type="button" class="icon-button list-tool" :aria-label="`更多操作：${chat.title}`" title="更多操作">
                  <Ellipsis :size="15" aria-hidden="true" />
                </button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item command="rename" :icon="Pencil">重命名</el-dropdown-item>
                    <el-dropdown-item command="archive" :icon="chat.archived ? ArchiveRestore : Archive">
                      {{ chat.archived ? '取消归档' : '归档' }}
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </div>
          </div>
        </div>
      </nav>
      <p v-else class="history-empty conversation-list-empty" role="status">{{ emptyMessage }}</p>
    </template>
  </SidebarRecentSection>
</template>

<style scoped>
.conversation-list-toolbar, .conversation-list-search { display: flex; align-items: center; gap: 3px; margin: 0 3px 3px 0; }
.conversation-list-toolbar .sidebar-label { flex: 1; padding: 0 8px; }
.history-disclosure { flex: none; }
[aria-expanded="false"] > .history-disclosure { transform: rotate(-90deg); }
.list-tool { width: 26px; height: 26px; padding: 0; border-radius: 6px; color: var(--muted); }
.list-tool:is([aria-expanded="true"], :hover) { background: var(--soft); color: var(--accent); }
.conversation-list-search { padding-inline-start: 7px; border-radius: 6px; background: var(--surface); box-shadow: inset 0 0 0 1px var(--line); }
.conversation-list-search:focus-within { box-shadow: inset 0 0 0 1px var(--accent); }
.conversation-list-search > svg { flex: none; color: var(--muted); }
.conversation-list-search input { flex: 1; width: 0; border: 0; outline: 0; background: none; color: var(--text); font: inherit; font-size: 14px; }
.conversation-list-search .list-tool:hover { background: transparent; color: var(--text); }
.conversation-list-search .list-tool:focus-visible { outline-offset: -3px; }
.conversation-list-empty { margin-block: 8px; }
.history-group {
  --row-inset: 8px;
  --group-icon-size: 14px;
  --group-icon-gap: 6px;
  position: relative; display: grid; gap: 1px; min-width: 0;
}
.history-group + .history-group { margin-top: 4px; }
.history-group.has-heading + .history-group:not(.has-heading) { margin-top: 7px; padding-top: 5px; border-top: 1px solid var(--line); }
.history-group.has-heading { --title-inset: calc(var(--row-inset) + var(--group-icon-size) + var(--group-icon-gap)); }
.history-group-label {
  display: flex; align-items: center; min-width: 0; border: 0; border-radius: 6px; background: transparent; text-align: start;
  gap: var(--group-icon-gap); min-height: 24px; padding-block: 3px; padding-inline: var(--row-inset) 10px;
  color: var(--muted); font-size: 13px; font-weight: 650;
}
.history-group-label:hover { background: var(--surface-hover); color: var(--text); }
.history-group-label:focus-visible { outline-offset: -2px; }
.history-group-label.contains-active { color: var(--accent); }
.history-group-icon { flex: none; width: var(--group-icon-size); height: var(--group-icon-size); }
.history-group-label span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.history-group-rows { display: grid; gap: 1px; min-width: 0; }
.conversation-list-row { position: relative; min-width: 0; border-radius: var(--radius-surface); }
.conversation-list-row .history-link { gap: 4px; min-height: 28px; padding-block: 3px; padding-inline: var(--title-inset, var(--row-inset)) 32px; font-size: 14px; }
.history-group-label[draggable="true"], .conversation-list-row .history-link[draggable="true"] { cursor: grab; }
.conversation-list-text { display: grid; flex: 1; gap: 2px; }
.conversation-list-text small { overflow: hidden; text-overflow: ellipsis; color: var(--muted); font-size: 13px; }
.conversation-list-row.is-archived .history-link:not(.active) { color: var(--muted); }
.archived-tag { flex: none; font-size: 12px; color: var(--muted); }
.history-group[data-drop-side]::after, .conversation-list-row[data-drop-side]::after {
  position: absolute; inset-inline: 3px; height: 2px; border-radius: 2px; background: var(--accent); content: ''; pointer-events: none;
}
.history-group[data-drop-side="before"]::after, .conversation-list-row[data-drop-side="before"]::after { inset-block-start: 0; }
.history-group[data-drop-side="after"]::after, .conversation-list-row[data-drop-side="after"]::after { inset-block-end: 0; }
.conversation-row-menu { position: absolute; inset: 50% 3px auto auto; transform: translateY(-50%); }

.list-setting-group { padding: 3px 4px; }
.list-setting-group + .list-setting-group { border-top: 1px solid var(--line); margin-top: 3px; padding-top: 6px; }
.list-setting-group ul { margin: 0; padding: 0; list-style: none; }
.list-setting-label { padding: 3px 8px; color: var(--muted); font-size: 11px; font-weight: 650; }
.list-setting-group :deep(.el-dropdown-menu__item) { min-width: 174px; min-height: 32px; gap: 8px; padding: 3px 8px; border-radius: 6px; }
.setting-check { margin-inline-start: auto; color: var(--accent); }
@media (hover: hover) and (pointer: fine) {
  .conversation-row-menu { opacity: 0; }
  .conversation-list-row:is(:hover, :focus-within) .conversation-row-menu,
  .conversation-row-menu:has([aria-expanded="true"]) { opacity: 1; }
}
@media (pointer: coarse) {
  .conversation-list-search input { font-size: 16px; }
}
</style>
