<script setup lang="ts">
import { computed, h, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Archive, ArchiveRestore, ArchiveX, ArrowLeft, Bot, Check, ChevronDown, ChevronsUpDown, CircleAlert, Clock, Copy,
  Ellipsis, FolderClosed, FolderOpen, GitBranch, List, Mail, MailOpen, MessagesSquare, Pencil,
  Pin, PinOff, RotateCcw, Search, SlidersHorizontal, Trash2, X,
} from 'lucide-vue-next'
import { ElMessage, ElMessageBox } from 'element-plus'
import SidebarRecentSection from './SidebarRecentSection.vue'
import ConversationListOverlay, { type ListAction } from './ConversationListOverlay.vue'
import ConversationStatusDot from './ConversationStatusDot.vue'
import { useConversationList, timeLabel, type HistoryGroup, type HistoryRow } from './useConversationList'
import { moveInOrder, type InsertSide } from '@/conversationOrder'
import { usePersonalAutomationsStore } from '@/stores/personalAutomations'
import { usePlatformStore, type Conversation } from '@/stores/platform'
import { useConversationUi, conversationActivity } from '@/stores/conversationUi'
import { workspaceDirectoryLocation } from '@/workspaceDirectory'

const props = defineProps<{ compact: boolean }>()
const emit = defineEmits<{ navigate: [] }>()
const store = usePlatformStore()
const ui = useConversationUi()
const router = useRouter()
const route = useRoute()
const automations = usePersonalAutomationsStore()
const { prefs, term, query, currentId, orders, named, display, pin, place, sort, setExpanded, reveal,
  searching, truncated } = useConversationList()
const linkedTasks = computed(() => automations.tasks.filter(task => task.status === 'active' && task.target !== 'new_each' && task.sessionId))
const tasksFor = (chat: Conversation) => linkedTasks.value.filter(task => task.sessionId === chat.id)
const scheduledIds = computed(() => new Set(linkedTasks.value.map(task => task.sessionId)))
function markLabel({ chat, status, assistantIssue, directoryIssue }: HistoryRow) {
  return [chat.pinned && '已置顶', status.detail, scheduledIds.value.has(chat.id) && '有关联自动化任务',
    assistantIssue && '助理不可用', directoryIssue && '工作目录不可用'].filter(Boolean).join('，')
}
const directoryMode = computed(() => prefs.groupBy === 'directory')
const listExpanded = computed(() => props.compact || !prefs.listCollapsed)
const overlay = ref<InstanceType<typeof ConversationListOverlay>>()
const opened = ref('')
const now = ref(Date.now())
const searchOpen = ref(false)
const list = ref<HTMLElement>()
let scrollTop = 0
watch(term, (value, previous) => {
  if (value && !previous) scrollTop = list.value?.scrollTop ?? 0
  void nextTick(() => { if (list.value) list.value.scrollTop = value ? 0 : scrollTop })
})
const searchInput = ref<HTMLInputElement>()
const searchToggle = ref<HTMLButtonElement>()
const settings = computed(() => [
  { label: '分组方式', selected: prefs.groupBy, options: [
    { value: 'directory', label: '按工作目录', icon: FolderClosed },
    { value: 'assistant', label: '按助理', icon: Bot },
    { value: 'flat', label: '单列表', icon: List },
  ] },
  { label: '排序方式', selected: prefs.sortBy, options: [
    { value: 'manual', label: '手动排序', icon: ChevronsUpDown },
    { value: 'recent', label: '最近更新', icon: Clock },
  ] },
  { label: '筛选会话', selected: prefs.archiveFilter, options: [
    { value: 'hide', label: '隐藏已归档', icon: ArchiveX },
    { value: 'all', label: '全部会话（显示已归档）', icon: MessagesSquare },
    { value: 'archived', label: '仅显示已归档', icon: Archive },
  ] },
])
const removed = computed(() => named.value.filter(group => prefs.removed.includes(group.id)))
function toggleList() {
  overlay.value?.close()
  prefs.listCollapsed = !prefs.listCollapsed
}
function pickSetting(value: string) {
  if (value === 'manual' || value === 'recent') sort(value)
  if (value === 'directory' || value === 'assistant' || value === 'flat') prefs.groupBy = value
  if (value === 'hide' || value === 'archived' || value === 'all') prefs.archiveFilter = value
  if (value.startsWith('restore:')) {
    const id = value.slice(8)
    prefs.removed = prefs.removed.filter(item => item !== id)
    setExpanded(id, true)
  }
}
function resetSearch() {
  query.value = ''
  searchOpen.value = false
}
async function toggleSearch() {
  if (searchOpen.value) {
    resetSearch()
    await nextTick()
    searchToggle.value?.focus({ preventScroll: true })
  } else {
    searchOpen.value = true
    await nextTick()
    searchInput.value?.focus({ preventScroll: true })
  }
}
function onOutside(event: PointerEvent) {
  if (!term.value && searchOpen.value && event.target instanceof Element && !event.target.closest('.conversation-list-search')) resetSearch()
}
watch(() => props.compact, resetSearch)
watch(() => route.fullPath, () => { overlay.value?.close(); resetSearch() })
function openRow(event: MouseEvent, chat: Conversation, close: () => void) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  overlay.value?.close()
  const fromSearch = !!term.value
  if (!chat.archived) chat.unread = undefined
  resetSearch()
  close()
  emit('navigate')
  if (fromSearch) void reveal(chat.id)
}
function start(group: HistoryGroup) {
  const chat = group.members[0]!.chat
  setExpanded(group.id, true)
  if (prefs.archiveFilter === 'archived') prefs.archiveFilter = 'hide'
  const query = directoryMode.value
    ? { space: chat.directory?.spaceId, folder: chat.directory?.folderId, group: 'directory' }
    : { assistant: chat.assistantId, group: 'assistant' }
  overlay.value?.close()
  resetSearch()
  emit('navigate')
  void router.push({ path: '/work/chat', query }).then(() => reveal('draft'))
}
async function nameDialog(kind: string, initial: string) {
  const result = await ElMessageBox.prompt('', '重命名' + kind, {
    inputValue: initial, inputPlaceholder: '输入' + kind + '名称', inputValidator: value => value?.trim() ? true : '请输入有效名称',
    confirmButtonText: '保存', cancelButtonText: '取消',
  }).catch(() => undefined)
  return result?.value?.trim()
}
async function rename(chat: Conversation) {
  const title = await nameDialog('会话', chat.title)
  if (title && !store.renameConversation(chat.id, title)) ElMessage.warning('当前会话无法重命名')
}
async function renameGroup(group: HistoryGroup) {
  const name = await nameDialog('分组', group.label!)
  if (name) prefs.aliases[group.id] = name === group.original ? '' : name
}
async function removeGroup(group: HistoryGroup) {
  const yes = await ElMessageBox.confirm('会话将列在本视图的所有分组下方，保留原绑定。可在视图选项中恢复此分组。', '移除「' + group.label + '」分组？',
    { confirmButtonType: 'danger', confirmButtonText: '移除分组', cancelButtonText: '取消' }).catch(() => false)
  if (yes) prefs.removed.push(group.id)
}
let notice: ReturnType<typeof ElMessage> | undefined
function archiveNotice(text: string, chat?: Conversation) {
  notice?.close()
  const action = (label: string, run: () => void) => h('button', { type: 'button', class: 'history-feedback-action',
    onClick() { notice?.close(); run() } }, label)
  notice = ElMessage({ duration: 6000, type: 'success', message: h('span', { class: 'history-feedback' }, [
    text, chat && action('撤销', () => store.setConversationArchived(chat.id, false)),
    prefs.archiveFilter === 'hide' && action('筛选已归档会话', () => { prefs.archiveFilter = 'all' }),
  ]) })
}
function afterArchive(ids: string[]) {
  if (ids.includes(currentId.value || '')) void router.push('/work/chat')
}
async function archive(chat: Conversation) {
  if (chat.archived) {
    if (store.setConversationArchived(chat.id, false)) ElMessage.success('已取消归档')
    return
  }
  const status = conversationActivity(chat)
  const tasks = tasksFor(chat)
  const stop = !!(status.waiting || status.running)
  if (stop || tasks.length) {
    const details = [stop ? '将停止当前工作（' + status.detail + '），撤销归档不会恢复运行。' : '',
      tasks.length ? '关联任务「' + tasks.map(task => task.name).join('、') + '」保留原计划，归档期间无法向此会话投递。' : '']
    const yes = await ElMessageBox.confirm(details.join(''), stop ? '停止并归档此会话？' : '归档关联自动化的会话？',
      { confirmButtonText: stop ? '停止并归档' : '归档会话', cancelButtonText: '取消' }).catch(() => false)
    if (!yes) return
  }
  if (!store.setConversationArchived(chat.id, true, stop)) return ElMessage.warning('会话正在处理，请重试')
  afterArchive([chat.id])
  archiveNotice(stop ? '已停止并归档' : '会话已归档', chat)
}
function eligible(group: HistoryGroup) {
  return group.members.filter(row => !row.chat.archived && row.chat.messages.length)
}
function archiveAll(group: HistoryGroup) {
  const targets = eligible(group)
  const active = targets.filter(({ chat }) => {
    const status = conversationActivity(chat)
    return status.running || status.waiting
  })
  if (active.length) return ElMessage.warning('有 ' + active.length + ' 个会话正在运行或等待处理，请先处理后重试')
  const ids = targets.map(row => row.chat.id)
  const scheduled = targets.some(row => tasksFor(row.chat).length)
  for (const id of ids) store.setConversationArchived(id, true)
  afterArchive(ids)
  archiveNotice('已归档 ' + ids.length + ' 个会话' + (scheduled ? '，关联任务暂时无法投递' : ''))
}
function fork(chat: Conversation) {
  const id = store.forkConversation(chat.id)
  if (!id) return ElMessage.warning('请检查助理和工作目录是否可用，并确保会话有已完成的轮次')
  resetSearch()
  place(id, chat.id)
  if (prefs.archiveFilter === 'archived') prefs.archiveFilter = 'all'
  void reveal(id)
  ElMessage.success('已创建分叉会话')
}
async function copyId(chat: Conversation) {
  try {
    await navigator.clipboard.writeText(chat.id)
    ElMessage.success('会话 ID 已复制')
  } catch { ElMessage.warning('复制失败，请重试') }
}
function toggleRead(chat: Conversation) {
  if (!chat.archived) chat.unread = chat.unread ? undefined : 'manual'
}
function chatMenu(event: MouseEvent, row: HistoryRow) {
  const { chat } = row
  if (!chat.messages.length) return
  const items: ListAction[] = []
  if (!chat.archived) items.push({ title: chat.pinned ? '取消置顶' : '置顶会话', icon: chat.pinned ? PinOff : Pin, run: () => pin(chat) })
  items.push({ title: '重命名', icon: Pencil, run: () => rename(chat) })
  if (!chat.archived) items.push({ title: chat.unread ? '标为已读' : '标为未读', icon: chat.unread ? MailOpen : Mail,
    run: () => toggleRead(chat) })
  items.push({ title: '分叉会话', icon: GitBranch, run: () => fork(chat),
    disabled: !!(row.directoryIssue || row.assistantIssue) || !chat.messages.some(message => message.role === 'assistant') },
    { title: '复制会话 ID', icon: Copy, separate: true, run: () => copyId(chat) },
    { title: '打开工作目录', icon: FolderOpen, disabled: !!row.directoryIssue, run: () => router.push(workspaceDirectoryLocation(chat.directory ?? {})) },
    { title: chat.archived ? '取消归档' : '归档会话', icon: chat.archived ? ArchiveRestore : Archive, separate: true,
      run: () => archive(chat) })
  overlay.value?.menu(event, chat.id, items)
}
function groupMenu(event: MouseEvent, group: HistoryGroup) {
  const chat = group.members[0]!.chat
  const directory = directoryMode.value
  overlay.value?.menu(event, group.id, [
    { title: '重命名分组', icon: Pencil, run: () => renameGroup(group) },
    { title: directory ? '在工作空间中打开' : '查看助理', icon: directory ? FolderOpen : Bot, disabled: !!group.issue,
      run: () => router.push(directory ? workspaceDirectoryLocation(chat.directory ?? {}) : {
        name: 'personal-assistant-configuration', params: { id: store.resolveAssistantId(chat.assistantId) }, query: { view: '1' },
      }) },
    { title: '归档所有会话', icon: Archive, disabled: !eligible(group).length, run: () => archiveAll(group) },
    { title: '移除分组', icon: Trash2, danger: true, separate: true, run: () => removeGroup(group) },
  ])
}
function hoverGroup(event: MouseEvent, group: HistoryGroup) {
  if (dragged.value) return
  const row = group.members[0]!
  const assistant = !group.issue && store.visibleAssistants.find(item => item.id === store.resolveAssistantId(row.chat.assistantId))
  const owner = assistant && (assistant.scope === 'organization' ? '企业组织授权' : assistant.userId === store.currentUser.id ? '本人创建'
    : (store.users.find(user => user.id === assistant.userId)?.name || '成员') + ' 授权')
  overlay.value?.hover(event, { title: group.label!, copy: directoryMode.value ? row.path : group.original,
    lines: [group.label !== group.original ? group.original : '', ...(directoryMode.value ? [row.path] : assistant ? [owner || '', assistant.description] : []),
      group.issue, eligible(group).length + ' 个未归档会话'] })
}
function hoverChat(event: MouseEvent, row: HistoryRow) {
  if (dragged.value) return
  const chat = row.chat
  const time = timeLabel(chat, now.value)
  overlay.value?.hover(event, { chat, title: chat.title || '未命名', copy: chat.messages.length ? chat.title : undefined,
    lines: [row.assistant, row.path, chat.messages.length ? (/分钟|小时|天/.test(time) ? time + '前' : time) + '更新' : '',
      row.assistantIssue, row.directoryIssue], tasks: tasksFor(chat) })
}

let clock: ReturnType<typeof setInterval>
onMounted(() => {
  clock = setInterval(() => { now.value = Date.now() }, 30_000)
  document.addEventListener('pointerdown', onOutside, true)
  document.addEventListener('dragend', endDrag)
})
onBeforeUnmount(() => {
  clearInterval(clock)
  notice?.close()
  document.removeEventListener('pointerdown', onOutside, true)
  document.removeEventListener('dragend', endDrag)
  endDrag()
})
const canReorder = (chat: Conversation) => !term.value && !chat.archived && chat.messages.length > 0
type DragOrder = { scope: string; complete: readonly string[]; visible: readonly string[] }
const dragged = ref<{ scope: string; id: string }>()
const dropTarget = ref<{ id: string; side: InsertSide }>()

const groupDragOrder = computed<DragOrder | undefined>(() => {
  const visible = display.value.filter(group => group.label).map(group => group.id)
  if (term.value || prefs.groupBy === 'flat' || visible.length < 2) return
  return { scope: 'groups', complete: named.value.map(group => group.id), visible }
})
function conversationDragOrder(group: HistoryGroup): DragOrder {
  const source = group.rows.find(row => row.chat.id === dragged.value?.id)
  return { scope: group.id, complete: orders.value[group.id] ?? [], visible: group.rows
    .filter(row => canReorder(row.chat) && !!row.chat.pinned === !!source?.chat.pinned).map(row => row.chat.id) }
}
function startDrag(event: DragEvent, scope: string | undefined, id: string) {
  if (!scope || !event.dataTransfer) return event.preventDefault()
  event.dataTransfer.clearData()
  overlay.value?.close()
  event.dataTransfer.setData('application/x-conversation-row', id)
  event.dataTransfer.effectAllowed = scope === 'groups' ? 'move' : 'copyMove'
  if (scope !== 'groups') ui.dragging = id
  dragged.value = { scope, id }
}

function dragPlacement(event: DragEvent, order: DragOrder, targetId: string) {
  const source = dragged.value
  if (!source || source.scope !== order.scope || !(event.currentTarget instanceof HTMLElement)) return
  const rect = event.currentTarget.getBoundingClientRect()
  const side: InsertSide = event.clientY >= rect.top + rect.height / 2 ? 'after' : 'before'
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
  ui.dragging = ''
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
  if (placement && source && canReorder(source)) {
    sort('manual')
    prefs.orders[group.id] = placement.next
  }
  endDrag()
}

function dropGroup(event: DragEvent, id: string) {
  const order = groupDragOrder.value
  if (!order || prefs.groupBy === 'flat' || dragged.value?.scope !== order.scope) return
  const placement = dragPlacement(event, order, id)
  if (placement) prefs.groupOrders[prefs.groupBy] = placement.next
  endDrag()
}

function marquee(event: MouseEvent, row: HistoryRow) {
  hoverChat(event, row)
  const text = (event.currentTarget as HTMLElement).querySelector<HTMLElement>('.history-title')
  if (text) text.style.setProperty('--overflow', Math.min(0, text.clientWidth - text.scrollWidth) + 'px')
}
</script>
<template>
  <SidebarRecentSection label="会话" :compact="compact" :class="{ 'is-collapsed': !listExpanded }">
    <template #icon><MessagesSquare :size="18" :stroke-width="1.8" aria-hidden="true" /></template>
    <template #heading="{ appendTo }">
      <div v-if="searchOpen" class="conversation-list-search" @keydown.esc.stop.prevent="toggleSearch">
        <button type="button" class="icon-button list-tool" aria-label="关闭会话搜索" title="关闭会话搜索" @click="toggleSearch">
          <ArrowLeft :size="15" aria-hidden="true" />
        </button>
        <input ref="searchInput" v-model="query" type="text" maxlength="500" aria-label="搜索会话" placeholder="搜索会话" />
        <button v-if="query" type="button" class="icon-button list-tool" aria-label="清除会话搜索词" title="清除会话搜索词"
          @click="query = ''; searchInput?.focus()">
          <X :size="14" aria-hidden="true" />
        </button>
      </div>
      <div v-else class="conversation-list-toolbar">
        <span v-if="compact" class="sidebar-label">会话</span>
        <button v-else type="button" class="sidebar-label sidebar-section-toggle"
          :aria-expanded="listExpanded" aria-controls="conversation-items" @click="toggleList">
          会话
          <ChevronDown :size="14" aria-hidden="true" />
        </button>
        <button v-if="listExpanded" ref="searchToggle" type="button" class="icon-button list-tool" aria-label="搜索会话" title="搜索会话"
          :aria-expanded="searchOpen" @click="toggleSearch">
          <Search :size="15" aria-hidden="true" />
        </button>
        <el-dropdown v-if="listExpanded" trigger="click" placement="bottom-end" :show-arrow="false" :append-to="appendTo" max-height="calc(100dvh - 24px)"
          popper-class="conversation-list-settings" @command="pickSetting">
          <button type="button" class="icon-button list-tool" aria-label="会话列表展示设置" title="视图选项">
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
              <li v-if="removed.length" class="list-setting-group" role="group" aria-label="恢复分组">
                <div class="list-setting-label">恢复分组</div>
                <ul role="presentation">
                  <el-dropdown-item v-for="group in removed" :key="group.id" :command="'restore:' + group.id">
                    <RotateCcw :size="14" />{{ group.label }}
                  </el-dropdown-item>
                </ul>
              </li>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </template>

    <template #default="{ close }">
      <nav v-show="listExpanded" id="conversation-items" ref="list" class="history-nav"
        :aria-label="term ? '会话搜索结果' : '会话'" @dragend="endDrag">
        <div v-for="group in display" :key="group.id" class="history-group" :class="{ 'has-heading': group.label }"
          :role="group.label ? 'group' : undefined" :aria-label="group.label"
          :data-drop-side="dropTarget?.id === group.id ? dropTarget.side : undefined"
          @dragover="dragOver($event, groupDragOrder, group.id)" @dragleave="leaveDrop($event, group.id)"
          @drop="dropGroup($event, group.id)">
          <div v-if="group.label" class="group-line" :class="{ 'menu-open': opened === group.id }"
            @mouseenter="hoverGroup($event, group)" @mouseleave="overlay?.leave()" @contextmenu.prevent="groupMenu($event, group)">
            <button type="button" class="history-group-label" :aria-expanded="group.expanded"
              :class="{ 'contains-active': group.rows.some(row => row.chat.id === currentId) }" :draggable="!!groupDragOrder"
              @dragstart="startDrag($event, groupDragOrder?.scope, group.id)" @click="setExpanded(group.id, !group.expanded)">
              <component :is="directoryMode ? group.expanded ? FolderOpen : FolderClosed : Bot" :size="16" class="history-group-icon" />
              <ChevronDown :size="15" class="history-disclosure" />
              <span>{{ group.label }}</span>
            </button>
            <div class="row-actions">
              <button class="list-tool" type="button" :aria-label="'分组操作：' + group.label" aria-haspopup="menu"
                :aria-expanded="opened === group.id" title="更多操作" @click="groupMenu($event, group)"><Ellipsis /></button>
              <button v-if="!group.issue" class="list-tool" type="button" :aria-label="'在「' + group.label + '」中新建会话'"
                title="新建会话" @click="close(); start(group)">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
                  <path vector-effect="non-scaling-stroke" d="M2.37 11.25A6.5 6.5 0 1 1 5.65 14.06C4.55 13.6 4 12.6 2.04 14.33M8 5v6M5 8h6" />
                </svg>
              </button>
            </div>
          </div>
          <div v-if="group.expanded" class="history-group-rows">
            <div v-for="row in group.shown" :key="row.chat.id" class="conversation-list-row" :data-history-id="row.chat.id"
              :class="{ 'is-archived': row.chat.archived, 'is-pinned': row.chat.pinned, 'is-search': term, 'menu-open': opened === row.chat.id,
                'is-active': row.chat.id === currentId, 'is-blank': !row.chat.messages.length }"
              :data-drop-side="dropTarget?.id === row.chat.id ? dropTarget.side : undefined"
              @mouseenter="marquee($event, row)" @mouseleave="overlay?.leave()" @contextmenu.prevent="chatMenu($event, row)"
              @dragover="dragOver($event, conversationDragOrder(group), row.chat.id)"
              @dragleave="leaveDrop($event, row.chat.id)" @drop="dropConversation($event, group, row.chat.id)">
              <RouterLink :to="row.chat.id === 'draft' ? route.fullPath : '/work/chat/' + row.chat.id"
                class="history-link" :draggable="canReorder(row.chat)" @click="openRow($event, row.chat, close)"
                @keydown.space.prevent="($event.currentTarget as HTMLElement).click()"
                @dragstart="startDrag($event, canReorder(row.chat) ? group.id : undefined, row.chat.id)">
                <span class="history-mark" role="img" :aria-label="markLabel(row)">
                  <ConversationStatusDot v-if="row.status.attention || (!term && !row.chat.archived && scheduledIds.has(row.chat.id))"
                    :state="row.status.state" />
                  <CircleAlert v-if="row.assistantIssue || row.directoryIssue" class="history-binding-status" :size="11" aria-hidden="true" />
                </span>
                <span class="conversation-list-text">
                  <span class="history-title" @dblclick="!term && row.chat.messages.length && rename(row.chat)"><span>{{ row.chat.title || '未命名' }}</span></span>
                  <template v-if="term">
                    <small>{{ [row.directory, row.assistant].filter(Boolean).join(' · ') }}</small>
                    <small v-if="row.snippet" class="history-snippet">{{ row.snippet }}</small>
                  </template>
                </span>
                <time v-if="!term && row.chat.messages.length" class="history-meta">{{ timeLabel(row.chat, now, true) }}</time>
              </RouterLink>
              <div v-if="row.chat.messages.length" class="row-actions">
                <Pin v-if="row.chat.pinned" class="pinned" :size="13" fill="currentColor" aria-hidden="true" />
                <button class="list-tool more" type="button" :aria-label="'更多操作：' + row.chat.title"
                  title="更多操作" aria-haspopup="menu" :aria-expanded="opened === row.chat.id" @click="chatMenu($event, row)"><Ellipsis /></button>
              </div>
            </div>
            <button v-if="group.label && group.canCollapse" class="history-more" type="button" @click="group.more()">
              {{ group.remaining ? '展开其余 ' + group.remaining + ' 个会话' : '收起' }}
            </button>
          </div>
        </div>
        <p v-if="searching" class="history-caption" role="status">正在搜索会话历史…</p>
        <p v-else-if="truncated" class="history-caption">仅显示前 20 条结果，请缩小搜索范围。</p>
        <div v-else-if="!display.length" class="history-empty" role="status">
          <component :is="term ? Search : prefs.archiveFilter === 'archived' ? Archive : MessagesSquare" :size="22" />
          {{ term ? '没有找到匹配的会话' : prefs.archiveFilter === 'archived' ? '暂无已归档会话' : '暂无会话' }}
        </div>
      </nav>
    </template>
  </SidebarRecentSection>
  <ConversationListOverlay ref="overlay" v-model="opened" />
</template>

<style scoped>
.conversation-list-toolbar, .conversation-list-search { display: flex; flex: none; align-items: center; gap: 3px; height: 30px; }
.conversation-list-toolbar { position: relative; justify-content: flex-end; padding-inline-end: 3px; }
.conversation-list-toolbar:has(> .sidebar-section-toggle) { padding-inline-end: 32px; }
.conversation-list-toolbar .sidebar-section-toggle { position: absolute; inset-inline: 0; }
.conversation-list-toolbar .sidebar-section-toggle ~ * { position: relative; }
.conversation-list-toolbar > span.sidebar-label { flex: 1; padding: 0 8px; }
.list-tool { width: 26px; height: 26px; padding: 0; border-radius: 6px; color: var(--muted); }
.conversation-list-search { border-radius: 6px; background: var(--surface); box-shadow: inset 0 0 0 1px var(--line); }
.conversation-list-search:has(:focus-visible) { box-shadow: inset 0 0 0 1px var(--accent); }
.conversation-list-search input { flex: 1; width: 0; border: 0; outline: 0; background: none; color: var(--text); font: inherit; font-size: 14px; }
.conversation-list-search .list-tool:hover { background: transparent; color: var(--text); }
.conversation-list-search .list-tool:focus-visible { outline-offset: -3px; }
.history-group[data-drop-side]::after, .conversation-list-row[data-drop-side]::after {
  position: absolute; inset-inline: 3px; height: 2px; border-radius: 2px; background: var(--accent); content: ''; pointer-events: none;
}
.history-group[data-drop-side="before"]::after, .conversation-list-row[data-drop-side="before"]::after { inset-block-start: 0; }
.history-group[data-drop-side="after"]::after, .conversation-list-row[data-drop-side="after"]::after { inset-block-end: 0; }
:global(.conversation-list-settings.el-popper) {
  border-radius: 12px; border-color: var(--line); overflow: hidden;
  box-shadow: 0 5px 22px #1627481a, 0 2px 5px #16274809;
}
.list-setting-group { padding: 2px 4px; }
.list-setting-group :deep(.el-dropdown-menu__item:is(:hover,:focus)) { background: var(--surface-hover); color: var(--text); }
.list-setting-group + .list-setting-group { border-top: 1px solid var(--line); margin-top: 3px; padding-top: 6px; }
.list-setting-group ul { margin: 0; padding: 0; list-style: none; }
.list-setting-label { padding: 3px 8px; color: var(--muted); font-size: 11px; font-weight: 500; }
.list-setting-group :deep(.el-dropdown-menu__item) { min-width: 174px; min-height: 32px; gap: 8px; padding: 3px 8px; border-radius: 6px; }
.setting-check { margin-inline-start: auto; color: var(--text); }

.history-nav { min-height: 0; flex: 1; overflow-y: auto; overscroll-behavior: contain; align-content: start; gap: 4px; padding-bottom: 8px; }
.history-group, .history-group-rows { position: relative; display: grid; gap: 2px; min-width: 0; }
.history-group.has-heading + .history-group:not(.has-heading) { padding-top: 6px; border-top: 1px solid var(--line); }
.group-line, .conversation-list-row { position: relative; display: flex; align-items: center; min-height: 32px; min-width: 0; border-radius: 8px; }
.group-line, .conversation-list-row, .history-group-label { color: var(--text); }
.history-group-label, .conversation-list-row > .history-link {
  flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; height: 100%; border: none; border-radius: inherit;
  background: transparent; color: inherit; text-align: start; font-size: 14px; padding: 4px 8px;
}
.history-group-label > svg, .history-link > svg { flex: none; color: var(--muted); }
.history-group-label span, .conversation-list-text small { text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
.history-disclosure { display: none; }
.history-group-label[aria-expanded="false"] .history-disclosure { transform: rotate(-90deg); }
.history-group-label.contains-active svg { color: var(--accent); }
.group-line:has(:focus-visible), .conversation-list-row:has(:focus-visible), .menu-open { background: var(--surface-hover); }
.conversation-list-row.is-active { background: var(--soft); color: var(--accent); font-weight: 600; }
.history-link:focus-visible, .history-group-label:focus-visible, .list-tool:focus-visible { outline-offset: -2px; }
.conversation-list-row > .history-link { font-size: 13px; gap: 5px; }
.conversation-list-row:not(.is-search) { height: 32px; }
.history-link .history-mark {
  flex: none; display: inline-flex; align-items: center; justify-content: center; gap: 3px;
  min-width: 16px; height: 18px; overflow: visible; color: var(--muted);
}
.row-actions .pinned { transform: rotate(40deg); color: #757b86; }
.conversation-list-text { flex: 1; min-width: 0; display: grid; gap: 3px; }
.history-link .history-title { display: block; }
.history-title > span { display: inline; }
.history-meta { flex: none; min-width: 22px; text-align: end; color: var(--muted); font-size: 11px; white-space: nowrap; }
.history-mark .history-binding-status { color: #c07b23; }
.is-archived { color: var(--muted); }
.is-search .history-link { padding-block: 7px; align-items: baseline; }
.is-search small, .history-caption { font-size: 12px; color: var(--muted); }
.is-search .history-snippet { color: var(--text-secondary); white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
.history-more { width: fit-content; font-size: 12px; line-height: 24px; border: none; background: none; color: var(--muted); padding: 1px 4px; margin-left: 26px; }
.history-more:hover { color: var(--link); }
.history-empty { display: grid; justify-items: center; gap: 7px; padding: 26px 0; }
.row-actions { display: flex; flex: none; align-items: center; gap: 2px; padding-right: 4px; }
.row-actions .list-tool { display: grid; place-items: center; border: none; background: none; }
.list-tool svg { width: 14px; height: 14px; }
.list-tool:is(:hover, [aria-expanded=true]) { background: #23395e10; color: var(--text); }
.row-actions .list-tool.more { background: transparent; }
@media (hover: hover) {
  .group-line:hover, .conversation-list-row:not(.is-active):hover { background: var(--surface-hover); }
  .group-line:hover .history-group-icon { display: none; }
  .group-line:hover .history-disclosure { display: block; }
  .conversation-list-row .row-actions { width: 26px; padding-right: 0; justify-content: center; }
  .conversation-list-row:is(.is-pinned,:hover,:has(:focus-visible),.menu-open) .history-link { padding-right: 0; }
  .is-pinned .history-meta { min-width: 0; }
  :is(.group-line,.conversation-list-row:not(.is-pinned)):not(:hover,:has(:focus-visible),.menu-open) .row-actions,
  .is-pinned:not(:hover,:has(:focus-visible),.menu-open) .more,
  .conversation-list-row:is(:hover,:has(:focus-visible),.menu-open) :is(.pinned,.history-meta) { display: none; }
  .conversation-list-row:hover .history-title { text-overflow: clip; }
  .conversation-list-row:hover .history-title span { display: block; width: max-content; animation: history-title-slide 2.6s .35s ease-in-out both; }
  @keyframes history-title-slide { to { transform: translateX(var(--overflow, 0)); } }
}
@media (hover: none) {
  .group-line:has([aria-expanded="false"].history-group-label) .row-actions { display: none; }
  .conversation-list-row > .history-link { padding-right: 0; gap: 4px; }
  .conversation-list-row .row-actions { padding-right: 0; }
  .conversation-list-search input { font-size: 16px; }
}
@media (prefers-reduced-motion: reduce) {
  .conversation-list-row:hover .history-title span { animation: none; }
}
</style>
