import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { demoStorage } from '@/demoStorage'
import { usePlatformStore, type Conversation } from '@/stores/platform'
import { useConversationUi, conversationActivity } from '@/stores/conversationUi'
import { activityTime, reconcileConversationOrder } from '@/conversationOrder'
import { workspaceDirectoryKey } from '@/workspaceDirectory'

type Grouping = 'directory' | 'assistant'
interface Preferences {
  listCollapsed: boolean
  groupBy: Grouping | 'flat'
  sortBy: 'recent' | 'manual'
  archiveFilter: 'hide' | 'all' | 'archived'
  groupOrders: Record<Grouping, string[]>
  orders: Record<string, string[]>
  aliases: Record<string, string>
  removed: string[]
  collapsed: string[]
}

export interface HistoryRow {
  chat: Conversation
  assistant?: string
  directory?: string
  path?: string
  directoryIssue: string
  assistantIssue: string
  status: ReturnType<typeof conversationActivity>
  snippet?: string
}
export interface HistoryGroup {
  id: string
  label?: string
  original?: string
  issue?: string
  rows: HistoryRow[]
  members: HistoryRow[]
}
const normalize = (text = '') => text.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ')
function rankName(name: string, term: string) {
  if (name.startsWith(term)) return 0
  if (name.includes(term)) return 1
  let n = 0
  for (const c of name) if (term[n] === c) n++
  return n === term.length ? 2 : Infinity
}

function searchRow(row: HistoryRow, terms: string[], body: boolean, aliases: string[]) {
  const names = [row.chat.title, row.directory, row.assistant, ...aliases].map(normalize)
  const literal = [row.path, row.chat.id].map(normalize)
  const scores = terms.map(term => Math.min(...names.map(name => rankName(name, term)),
    literal.some(value => value.includes(term)) ? 3 : Infinity))
  let snippet: string | undefined
  if (body) {
    for (const message of row.chat.messages) {
      const text = normalize(message.text)
      const hits = terms.map(term => text.indexOf(term))
      if (!hits.every((index, i) => index >= 0 || Number.isFinite(scores[i]))) continue
      const first = Math.min(...hits.filter(index => index >= 0))
      if (!Number.isFinite(first)) continue
      const from = Math.max(0, first - 16)
      const line = message.text.trim().replace(/\s+/g, ' ')
      snippet = (from ? '…' : '') + line.slice(from, first + 60) + (first + 60 < line.length ? '…' : '')
      break
    }
  }
  const rank = Math.max(...scores)
  if (Number.isFinite(rank) || snippet) return { row: { ...row, snippet }, rank: Number.isFinite(rank) ? rank : 4 }
}

const directoryKey = (chat: Conversation) => 'directory:' + workspaceDirectoryKey(chat.directory ?? {})
const batchSize = 5
export function useConversationList() {
  const store = usePlatformStore()
  const assistantKey = (chat: Conversation) => 'assistant:' + store.resolveAssistantId(chat.assistantId)
  const ui = useConversationUi()
  const route = useRoute()
  const owner = store.currentUser.id
  const key = 'conversation-view:' + owner
  const prefs = reactive<Preferences>(JSON.parse(demoStorage.get(key) ?? 'null') ?? {
    listCollapsed: false, groupBy: 'directory', sortBy: 'recent', archiveFilter: 'hide', groupOrders: { directory: [], assistant: [] },
    aliases: {}, removed: [], collapsed: [], orders: {},
  })
  watch(prefs, () => demoStorage.set(key, JSON.stringify(prefs)), { flush: 'sync' })
  const query = ref('')
  const term = computed(() => normalize(query.value))
  const searched = ref('')
  watch(term, (text, _, cleanup) => {
    searched.value = ''
    if (!text) return
    const timer = setTimeout(() => { searched.value = text }, 250)
    cleanup(() => clearTimeout(timer))
  })
  const currentId = computed(() => route.path === '/work/chat' ? ui.blank?.id
    : route.path.startsWith('/work/chat/') ? String(route.params.id) : undefined)
  const catalog = computed(() => {
    const chats = [...store.personalConversations]
    if (ui.blank?.userId === owner) chats.unshift(ui.blank)
    const assistants = new Map(store.visibleAssistants.map(item => [item.id, item.name]))
    const pastNames = new Map<string, string>()
    const pastPaths = new Map<string, NonNullable<Conversation['directoryLabel']>>()
    for (const chat of chats) {
      const name = chat.assistantLabel || chat.assistantConfiguration?.assistantName
      if (name) pastNames.set(chat.assistantId, name)
      if (chat.directoryLabel) pastPaths.set(directoryKey(chat), chat.directoryLabel)
    }
    const rows: HistoryRow[] = []
    const scopes = new Map<string, HistoryGroup>()
    function add(id: string, row: HistoryRow, original?: string, issue?: string) {
      let group = scopes.get(id)
      if (!group) {
        group = { id, label: prefs.aliases[id] || original, original, issue, rows: [], members: [] }
        scopes.set(id, group)
      }
      group.members.push(row)
    }
    const directories = new Map<string, ReturnType<typeof store.resolveConversationDirectory>>()
    const issues = new Map<string, string>()
    for (const chat of chats) {
      if (!chat.messages.length && currentId.value !== chat.id) continue
      const dirKey = directoryKey(chat)
      if (!directories.has(dirKey)) directories.set(dirKey, store.resolveConversationDirectory(chat.directory))
      const dir = directories.get(dirKey)
      const directory = dir ?? chat.directoryLabel ?? pastPaths.get(dirKey)
      const assistant = assistants.get(store.resolveAssistantId(chat.assistantId)) ?? pastNames.get(chat.assistantId)
      if (!issues.has(chat.assistantId)) issues.set(chat.assistantId, store.conversationAssistantIssue(chat.assistantId))
      const row: HistoryRow = { chat, directory: directory?.label, path: directory?.path, assistant,
        assistantIssue: issues.get(chat.assistantId)!,
        directoryIssue: dir ? '' : store.conversationDirectoryIssue(chat.directory), status: conversationActivity(chat) }
      rows.push(row)
      add('flat', row)
      add(dirKey, row, row.directory, row.directoryIssue)
      add(assistantKey(chat), row, assistant, row.assistantIssue)
    }
    return { rows, scopes }
  })
  const orders = computed(() => {
    const result: Record<string, string[]> = {}
    for (const group of catalog.value.scopes.values()) {
      const chats = group.members.map(row => row.chat)
      result[group.id] = prefs.sortBy === 'manual' ? reconcileConversationOrder(chats, prefs.orders[group.id])
        : chats.map(chat => chat.id)
    }
    const flat = catalog.value.scopes.get('flat')
    if (flat) {
      for (const key of ['loose:directory', 'loose:assistant']) {
        result[key] = prefs.sortBy === 'manual'
          ? reconcileConversationOrder(flat.members.map(row => row.chat), prefs.orders[key]) : result.flat!
      }
    }
    return result
  })
  function sort(mode: Preferences['sortBy']) {
    if (prefs.sortBy === mode) return
    prefs.orders = mode === 'manual' ? orders.value : {}
    prefs.sortBy = mode
  }
  function place(chatId: string, before?: string) {
    if (prefs.sortBy !== 'manual') return
    const next = { ...orders.value }
    for (const [id, ids] of Object.entries(next)) {
      if (!ids.includes(chatId)) continue
      const others = ids.filter(item => item !== chatId)
      others.splice(before ? Math.max(0, others.indexOf(before)) : 0, 0, chatId)
      next[id] = others
    }
    prefs.orders = next
  }
  watch(() => store.personalConversations.map(chat => chat.id), (ids, previous) => {
    const current = currentId.value
    if (current && ids.includes(current) && !previous.includes(current)) place(current)
  })
  watch(currentId, id => {
    if (!id) return
    if (id !== 'draft' && catalog.value.rows.some(row => row.chat.id === id && !row.chat.messages.length)) place(id)
  }, { immediate: true })
  function pin(chat: Conversation) {
    if (chat.archived || !chat.messages.length) return
    chat.pinned = !chat.pinned
    if (chat.pinned) place(chat.id)
  }
  function visible({ chat }: HistoryRow) {
    return prefs.archiveFilter === 'all' || !!chat.archived === (prefs.archiveFilter === 'archived')
  }
  const search = computed(() => {
    if (!term.value) return []
    const terms = term.value.split(' ')
    return catalog.value.rows.flatMap(row => {
      if (!visible(row) || !row.chat.messages.length) return []
      const match = searchRow(row, terms, searched.value === term.value,
        [prefs.aliases[directoryKey(row.chat)], prefs.aliases[assistantKey(row.chat)]].filter(Boolean))
      return match ? [match] : []
    }).sort((a, b) => a.rank - b.rank).map(item => item.row)
  })
  const named = computed(() => {
    const mode = prefs.groupBy
    if (mode === 'flat') return []
    const saved = prefs.groupOrders[mode]
    const initial = mode === 'directory' ? 'directory:' + workspaceDirectoryKey({}) : 'assistant:' + store.preferredAssistantId
    const priority = (id: string) => saved.includes(id) ? saved.indexOf(id) : id === initial ? saved.length : Infinity
    return [...catalog.value.scopes.values()].filter(group => group.id.startsWith(mode + ':'))
      .sort((a, b) => priority(a.id) - priority(b.id) ||
        (a.members[0]?.path && mode === 'directory' ? a.members[0].path : a.label || '')
          .localeCompare(mode === 'directory' ? b.members[0]?.path ?? '' : b.label ?? '', 'zh-CN'))
  })
  function ordered(group: HistoryGroup) {
    const map = new Map(group.members.map(row => [row.chat.id, row]))
    const section = (row: HistoryRow) => !row.chat.messages.length ? 0 : row.chat.pinned ? 1 : 2
    return orders.value[group.id]!.map(id => map.get(id)!).filter(visible).sort((a, b) => section(a) - section(b))
  }
  const groups = computed<HistoryGroup[]>(() => {
    if (term.value) return search.value.length ? [{ id: 'search', rows: search.value.slice(0, 20), members: [] }] : []
    const flat = catalog.value.scopes.get('flat')
    if (!flat) return []
    if (prefs.groupBy === 'flat') {
      const rows = ordered(flat)
      return rows.length ? [{ ...flat, rows }] : []
    }
    const result: HistoryGroup[] = []
    const loose = new Set<string>()
    for (const group of named.value) {
      const rows = ordered(group)
      if (!rows.length) continue
      if (group.label && !prefs.removed.includes(group.id)) result.push({ ...group, rows })
      else rows.forEach(row => loose.add(row.chat.id))
    }
    if (loose.size) {
      const section = { ...flat, id: 'loose:' + prefs.groupBy }
      result.push({ ...section, rows: ordered(section).filter(row => loose.has(row.chat.id)) })
    }
    return result
  })
  const limits = reactive<Record<string, number>>({})
  function minimum(group: HistoryGroup) {
    let need = batchSize
    let index = 0
    for (const row of group.rows) {
      if (!row.chat.messages.length) continue
      if (++index > 50) break
      if (row.status.attention || row.chat.id === currentId.value) need = Math.max(need, index)
    }
    return need
  }
  function setExpanded(id: string, open: boolean) {
    if (open === !prefs.collapsed.includes(id)) return
    prefs.collapsed = prefs.collapsed.filter(key => key !== id)
    if (!open) {
      prefs.collapsed.push(id)
      delete limits[id]
    }
  }
  watch(groups, list => {
    for (const group of list) {
      if (!group.label || prefs.collapsed.includes(group.id)) continue
      limits[group.id] = Math.max(limits[group.id] ?? batchSize, minimum(group))
    }
  }, { immediate: true })
  const display = computed(() => groups.value.map(group => {
    const blank = group.rows[0]?.chat.messages.length === 0 ? 1 : 0
    const base = minimum(group)
    const limit = group.label ? Math.max(limits[group.id] ?? batchSize, base) : Infinity
    const remaining = Math.max(0, group.rows.length - blank - limit)
    return { ...group, shown: group.rows.slice(0, limit + blank), remaining, expanded: !prefs.collapsed.includes(group.id),
      canCollapse: group.rows.length > base + blank, more: () => {
        limits[group.id] = remaining ? limit + batchSize : base
      } }
  }))
  async function reveal(id: string) {
    await nextTick()
    const group = groups.value.find(group => group.rows.some(row => row.chat.id === id))
    if (!group) return
    if (group.label) {
      setExpanded(group.id, true)
      limits[group.id] = Math.max(limits[group.id] ?? batchSize, group.rows.findIndex(row => row.chat.id === id) + 1)
    }
    await nextTick()
    document.querySelector<HTMLElement>('[data-history-id="' + CSS.escape(id) + '"]')?.scrollIntoView({ block: 'nearest' })
  }
  // Reopen the active group on navigation and view changes, while still allowing a manual collapse.
  const currentScope = computed(() => {
    const row = catalog.value.rows.find(item => item.chat.id === currentId.value)
    if (!row || !visible(row)) return
    return prefs.groupBy === 'flat' ? 'flat' : prefs.groupBy === 'assistant' ? assistantKey(row.chat) : directoryKey(row.chat)
  })
  watch([currentId, currentScope], ([id, scope]) => {
    if (id && scope && !term.value) void reveal(id)
  }, { immediate: true })
  return { prefs, query, term, currentId, orders, named, display, pin, place, sort, setExpanded, reveal,
    searching: computed(() => term.value !== searched.value), truncated: computed(() => search.value.length > 20) }
}

export function useHistoryClock() {
  const now = ref(Date.now())
  let clock: ReturnType<typeof setInterval>
  onMounted(() => { clock = setInterval(() => { now.value = Date.now() }, 30_000) })
  onBeforeUnmount(() => clearInterval(clock))
  return now
}

export function timeLabel(chat: Conversation | number, now: number, compact = false) {
  const time = typeof chat === 'number' ? chat : activityTime(chat)
  const seconds = Math.max(0, Math.floor((now - time) / 1000))
  if (seconds < 60) return '刚刚'
  if (seconds < 3600) return Math.floor(seconds / 60) + (compact ? '分' : '分钟')
  if (seconds < 86400) return Math.floor(seconds / 3600) + (compact ? '时' : '小时')
  if (seconds < 86400 * 30) return Math.floor(seconds / 86400) + '天'
  const date = new Date(time)
  return compact ? (date.getMonth() + 1) + '/' + date.getDate() : date.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })
}
