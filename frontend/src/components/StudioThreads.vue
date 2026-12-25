<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import {
  Archive, ArchiveRestore, ArrowLeft, ChevronRight, Mail, MailOpen,
  Pencil, Pin, PinOff, Plus, Search, Trash2, X,
} from 'lucide-vue-next'
import { threadName, threadStatus, type Project, type Thread, type ThreadAction } from '@/stores/development'
import ConversationListRow from './ConversationListRow.vue'
import ConversationListOverlay, { type ListAction } from './ConversationListOverlay.vue'
import { timeLabel, useHistoryClock } from './useConversationList'

const { project, mode = 'history' } = defineProps<{ project: Project; mode?: 'sidebar' | 'compact' | 'history' }>()
const emit = defineEmits<{ switch: [id?: number]; action: [command: ThreadAction, id: number] }>()
const archive = ref(false)
const archiveCount = computed(() => project.threads.filter(t => t.archivedAt).length)
const query = ref('')
const searching = ref(false)
const input = ref<HTMLInputElement>()
const searchButton = ref<HTMLButtonElement>()
const history = ref<HTMLElement>()
const overlay = ref<InstanceType<typeof ConversationListOverlay>>()
const opened = ref('')
const now = useHistoryClock()
const term = computed(() => query.value.trim().toLowerCase())
function snippet(t: Thread) {
  if (!term.value) return ''
  const text = [t.input, t.running?.request ?? '', ...t.queue, ...t.messages.flatMap(m => [m.request, m.answer])]
    .find(text => text.toLowerCase().includes(term.value))
  if (!text) return ''
  const start = Math.max(0, text.toLowerCase().indexOf(term.value) - 10)
  return (start ? '…' : '') + text.slice(start)
}
const groups = computed(() => {
  const items = project.threads.map((t, id) => ({
    t, id, name: threadName(t), status: threadStatus(t), time: t.archivedAt ?? t.updated, snippet: snippet(t),
  })).filter(row => !!row.t.archivedAt === archive.value &&
    (!term.value || row.name.toLowerCase().includes(term.value) || row.snippet))
    .sort((a, b) => b.time - a.time)
  const today = new Date(now.value).setHours(0, 0, 0, 0)
  return [
    { label: '置顶', list: items.filter(row => row.t.pinned) },
    { label: '今天', list: items.filter(row => !row.t.pinned && row.time >= today) },
    { label: '更早', list: items.filter(row => !row.t.pinned && row.time < today) },
  ].filter(g => g.list.length)
})
function hover(event: MouseEvent, t: Thread) {
  const when = new Date(t.archivedAt ?? t.updated).toLocaleString()
  overlay.value?.hover(event, {
    title: threadName(t), copy: threadName(t), pinned: t.pinned, get status() { return threadStatus(t) },
    lines: [project.name, (t.archivedAt ? '归档于 ' : '更新于 ') + when],
  })
}
function menu(event: MouseEvent, id: number) {
  const t = project.threads[id]
  const action = (command: ThreadAction) => () => {
    const index = project.threads.indexOf(t)
    if (index >= 0) emit('action', command, index)
  }
  const items: ListAction[] = []
  if (!t.archivedAt) items.push({ title: t.pinned ? '取消置顶' : '置顶会话', icon: t.pinned ? PinOff : Pin, run: action('pin') })
  items.push({ title: '重命名', icon: Pencil, run: action('rename') })
  if (!t.archivedAt && t.messages.length) items.push({
    title: t.unread ? '标为已读' : '标为未读', icon: t.unread ? MailOpen : Mail, run: action('unread'),
  })
  items.push({
    title: t.archivedAt ? '取消归档' : '归档会话', icon: t.archivedAt ? ArchiveRestore : Archive,
    separate: true, run: action(t.archivedAt ? 'restore' : 'archive'),
  })
  items.push({ title: '删除会话', icon: Trash2, danger: true, run: action('delete') })
  overlay.value?.menu(event, t.id, items)
}
function focus() {
  if (mode !== 'history') searching.value = true
  void nextTick(() => input.value?.focus())
}
function exitSearch(event?: KeyboardEvent) {
  if (event?.isComposing) return
  if (mode === 'compact') event?.stopPropagation()
  query.value = ''
  searching.value = false
  void nextTick(() => searchButton.value?.focus())
}
function revealCurrent() {
  history.value?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' })
}
onMounted(() => { if (mode === 'compact') revealCurrent() })
function clear(showArchive = false) {
  overlay.value?.close()
  archive.value = showArchive
  query.value = ''
  searching.value = false
  void nextTick(() => {
    if (!history.value) return
    history.value.scrollTop = 0
    revealCurrent()
  })
}
function choose(id?: number) {
  overlay.value?.close()
  if (archive.value && id !== undefined) return emit('action', 'read', id)
  if (mode === 'sidebar') clear()
  emit('switch', id)
}
function chooseFirst(event: KeyboardEvent) {
  if (event.isComposing) return
  // 切换会话会把焦点交给对话输入框，避免同一次回车在草稿里插入换行。
  event.preventDefault()
  const first = groups.value[0]?.list[0]
  if (first) choose(first.id)
}
defineExpose({ focus, clear })
</script>

<template>
  <div class="thread-picker" :class="{ sidebar: mode === 'sidebar', 'thread-popup': mode === 'compact' }">
    <header v-if="mode === 'compact' ? !searching : mode === 'sidebar' || archive" :class="mode === 'sidebar' ? 'studio-strip' : 'archive-heading'">
      <button v-if="archive" class="new-thread" aria-label="返回会话列表" title="返回会话列表" @click="clear()">
        <ArrowLeft :size="15" />已归档会话
      </button>
      <strong v-else-if="mode === 'compact'">会话列表</strong>
      <button v-else class="new-thread" aria-label="新建会话" title="新建会话" @click="choose()"><Plus :size="16" />新建会话</button>
      <button v-if="mode !== 'history'" ref="searchButton" class="icon-button find" :aria-label="archive ? '搜索已归档会话' : '搜索会话'" :aria-expanded="searching"
        :title="searching ? '收起搜索' : '搜索会话 · ⌘ / Ctrl + Alt + U'" @click="searching ? exitSearch() : focus()">
        <Search :size="15" />
      </button>
    </header>
    <div v-if="mode === 'history' || searching" class="search">
      <button v-if="mode === 'compact'" aria-label="关闭会话搜索" title="关闭会话搜索" @click="exitSearch()"><ArrowLeft :size="15" /></button>
      <Search v-else :size="15" />
      <input ref="input" v-model="query" aria-label="搜索开发会话" :placeholder="archive ? '搜索已归档会话' : mode === 'history' ? '搜索本项目的会话标题或内容' : '搜索会话'"
        @keydown.esc="exitSearch" @keydown.enter="chooseFirst">
      <button v-if="query" aria-label="清除搜索" @click="query = ''; input?.focus()"><X :size="14" /></button>
    </div>
    <div ref="history" class="history">
      <section v-for="group in groups" :key="group.label">
        <h4>{{ group.label }}</h4>
        <ConversationListRow v-for="{ t, id, name, status, time, snippet: match } in group.list" :key="t.id"
          :name="name" :archived="!!t.archivedAt" :pinned="t.pinned" :active="project.currentThread === id"
          :menu-open="opened === t.id" :status-label="status.detail" :dot="status.attention ? status.state : undefined"
          :time="t.messages.length || t.running || t.archivedAt ? timeLabel(time, now, true) : undefined"
          :search="!!term" :snippet="match" :subtitle="status.detail" @open="choose(id)" @menu="menu($event, id)"
          @hover="hover($event, t)" @mouseleave="overlay?.leave()" @rename="mode === 'sidebar' && !archive && emit('action', 'rename', id)" />
      </section>
      <p v-if="!groups.length">{{ query.trim() ? '没有匹配的会话' : '暂无归档会话' }}</p>
    </div>
    <footer v-if="!archive">
      <button aria-label="查看归档会话" @click="clear(true)">
        <Archive :size="15" />已归档会话<span>{{ archiveCount }}</span><ChevronRight :size="14" />
      </button>
    </footer>
    <ConversationListOverlay ref="overlay" v-model="opened" />
  </div>
</template>

<style scoped>
.thread-picker { color:var(--text-secondary); font-size:13px; }
button { display:flex; align-items:center; justify-content:center; background:none; border:0; color:inherit; border-radius:5px; }
.search { display:flex; gap:7px; align-items:center; padding:7px 8px; border:1px solid var(--line-strong); border-radius:6px; color:var(--muted); }
.thread-picker .search:focus-within { border-color:var(--accent); }
.search button { padding:1px; }
input { min-width:0; flex:1; color:var(--text); border:0; outline:0; background:transparent; font-size:13px; }
.history { overflow:auto; max-height:min(45vh,340px); }
h4,p { margin:12px 8px 4px; font-size:12px; color:var(--muted); font-weight:500; }
section { display:grid; gap:2px; min-width:0; }
.search button:hover { background:var(--surface-hover); }
.archive-heading { margin:0 0 8px; }
.thread-popup { display:flex; flex-direction:column; min-height:0; }
.thread-popup .archive-heading { display:flex; align-items:center; margin:0; height:28px; flex:none; }
.thread-popup strong { padding-left:6px; font-weight:600; color:var(--muted); }
.thread-popup .find { height:26px; width:26px; padding:0; color:var(--muted); }
.thread-popup .find:hover { color:var(--text); background:var(--surface-hover); }
.thread-popup .search { padding:0 3px; gap:4px; min-height:30px; border-color:var(--line); }
.thread-popup .search button { width:24px; height:24px; }
.thread-popup .history { max-height:none; }
.thread-popup h4 { margin:8px 8px 4px; }
footer { flex:none; border-top:1px solid var(--line); padding:6px 0 0; margin-top:8px; }
footer button { gap:8px; width:100%; height:33px; padding:0 8px; font-size:13px; }
footer button:hover { background:var(--surface-hover); color:var(--text); }
footer span { margin-left:auto; color:var(--muted); font-size:12px; }
.sidebar footer { margin-top:0; padding:6px 8px; }
.sidebar footer button { padding:0 10px; }

.sidebar { display:flex; flex-direction:column; flex:1; min-height:0; }
.new-thread { padding:0 6px; gap:5px; height:27px; font-size:13px; font-weight:550; white-space:nowrap; color:var(--text); }
.find { margin-left:auto; }
.new-thread:hover, .find[aria-expanded=true] { background:var(--soft); color:var(--accent); }
.sidebar .search { margin:10px 10px 0; background:var(--surface); border-color:var(--line); padding:6px 8px; }
.sidebar .search:focus-within { box-shadow:0 0 0 2px var(--soft); }
.sidebar .history { flex:1; min-height:0; max-height:none; padding:0 8px 12px; }
.sidebar h4 { margin:16px 10px 6px; font-size:12px; font-weight:500; color:var(--muted); }
.sidebar section + section h4 { margin-top:20px; }
p { text-align:center; margin:24px 0; }
</style>
