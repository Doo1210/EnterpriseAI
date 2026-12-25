<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  ChevronDown, ChevronUp, ChevronRight, CircleCheck, CircleX, Globe, Maximize2,
  Minimize2, SquareTerminal, Trash2, Wrench,
} from 'lucide-vue-next'
import { tabs, type LogEntry, type LogTab, type PreviewSession } from '@/stores/bomPreview'

const { session } = defineProps<{ session: PreviewSession }>()
const types = {
  控制台: { icon: CircleCheck, label: '运行' }, 工具调用: { icon: Wrench, label: '工具' },
  接口请求: { icon: Globe, label: '请求' }, 异常: { icon: CircleX, label: '错误' },
}
const entries = computed(() => session.logs.filter(log => session.tab === '控制台' || session.tab === log.tab))
const list = ref<HTMLElement>()
const selected = ref<LogEntry>()
const collapsed = computed(() => session.panel === 'collapsed')
const full = computed(() => session.panel === 'full')
function openTab(tab: LogTab) {
  session.tab = tab
  if (collapsed.value) session.panel = 'open'
}
watch([() => entries.value.at(-1), list, () => session.panel], () => {
  if (list.value) list.value.scrollTop = list.value.scrollHeight
}, { flush: 'post' })
</script>

<template>
  <section class="debug" :class="session.panel" aria-label="插件调试面板">
    <header>
      <nav aria-label="调试记录">
        <button v-for="tab in tabs" :key="tab" class="page-tab" :aria-pressed="session.tab === tab"
          :aria-label="tab" @click="openTab(tab)">
          <SquareTerminal v-if="tab === '控制台'" :size="16" />{{ tab }}
          <span v-if="tab !== '控制台'" :class="{ error: tab === '异常' && session.logs.some(l => l.tab === tab) }">
            {{ session.logs.filter(l => l.tab === tab).length }}
          </span>
        </button>
      </nav>
      <slot />
      <div class="actions">
        <button v-if="!collapsed" class="icon-button" title="清空全部调试记录" aria-label="清空全部调试记录"
          @click="session.logs = []"><Trash2 :size="15" /></button>
        <button v-if="!collapsed" class="icon-button" :title="full ? '还原调试面板' : '最大化调试面板'"
          :aria-label="full ? '还原调试面板' : '最大化调试面板'" @click="session.panel = full ? 'open' : 'full'">
          <component :is="full ? Minimize2 : Maximize2" :size="15" />
        </button>
        <button class="icon-button" :title="collapsed ? '展开调试面板' : '收起调试面板'"
          :aria-label="collapsed ? '展开调试面板' : '收起调试面板'" @click="session.panel = collapsed ? 'open' : 'collapsed'">
          <component :is="collapsed ? ChevronUp : ChevronDown" :size="18" />
        </button>
      </div>
    </header>
    <div v-if="!collapsed" ref="list" class="log-list">
      <button v-for="(log, index) in entries" :key="index" :data-type="log.tab" class="log" @click="selected = log">
        <time>{{ log.time }}</time>
        <span class="kind"><component :is="types[log.tab].icon" :size="14" />{{ types[log.tab].label }}</span>
        <span class="message">{{ log.message }}</span>
        <span class="source">{{ log.source }}</span>
        <ChevronRight :size="14" />
      </button>
      <div v-if="!entries.length" class="empty">{{ session.tab === '异常' ? '未发现异常' : '暂无记录，操作插件后可在此查看。' }}</div>
    </div>
    <el-dialog :model-value="!!selected" :title="selected?.tab === '控制台' ? '运行详情' : selected?.tab + '详情'"
      width="min(560px, 94vw)" append-to-body @close="selected = undefined">
      <template v-if="selected">
        <strong>{{ selected.message }}</strong>
        <p>{{ selected.time }} · {{ selected.source }}</p>
        <pre>{{ JSON.stringify(selected.detail, null, 2) }}</pre>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
.debug {
  display: flex; flex-direction: column; min-height: 0; flex: 0 0 clamp(178px, 26vh, 310px);
  border-top: 1px solid var(--line-strong); background: var(--surface); font-size: 13px;
}
.debug.collapsed { flex-basis: auto; }
.debug.full { flex: 1; }
header, nav, .actions, .kind { display: flex; align-items: center; }
header { flex: none; justify-content: space-between; gap: 10px; border-bottom: 1px solid var(--line); padding-inline: var(--page-control-inline); }
nav { overflow: auto; gap: 22px; scrollbar-width: none; margin-right:auto; }
.page-tab { padding: 0; min-height: 43px; font-size: 13px; }
.page-tab span { font-size: 11px; line-height: 18px; min-width: 18px; background: var(--surface-muted); color: var(--muted); border-radius: 5px; }
.page-tab span.error { background: #ffefee; color: var(--palette-red); }
.actions { gap: 2px; }
.icon-button { width: 28px; height: 28px; }
.log-list { flex: 1; overflow: auto; padding-block: 5px; }
.log {
  width: 100%; padding: 6px var(--page-control-inline); min-height: 30px; gap: 14px;
  display: grid; align-items: center; grid-template-columns: 66px 53px minmax(0, 1fr) auto 14px;
  font-size: 13px; border: 0; background: transparent; text-align: left; color: var(--text-secondary);
  line-height: 1.5; outline-offset: -2px;
}
.log:hover { background: var(--surface-hover); }
time, .source { font: 12px ui-monospace, Menlo, monospace; color: var(--muted); }
.log > svg { color: var(--hint); }
.kind { gap: 5px; font-size: 12px; font-weight: 550; color: #118456; }
[data-type="工具调用"] .kind { color: #7950bb; }
[data-type="接口请求"] .kind { color: #2666c2; }
[data-type="异常"] :is(.kind, .message) { color: var(--palette-red); }
.message { overflow-wrap: anywhere; }
.empty { padding-block: 32px; text-align: center; color: var(--muted); }
pre { background: var(--surface-muted); border-radius: 6px; padding: 12px; max-height: 48vh; overflow: auto; line-height: 1.6; white-space: pre-wrap; word-break: break-word; }
@media (min-height: 680px) and (max-height: 815px) {
  .log { min-height: 27px; padding-block: 4px; }
  .log-list { padding-block: 2px; }
  .page-tab { min-height: 38px; }
}
@container (max-width: 680px) {
  .debug.open { flex-basis: clamp(146px, 27vh, 240px); }
  .source { display: none; }
  .log { gap: 7px; grid-template-columns: 57px 43px minmax(0, 1fr) 14px; font-size: 12px; }
  time { font-size: 11px; }
  .kind { gap: 3px; }
  nav { gap: 14px; }
  .page-tab { min-height: 38px; }
  .page-tab span { display: none; }
  .actions { gap: 0; }
  .icon-button { width: 26px; }
}
@container (max-width: 600px) {
  header { flex-wrap:wrap; row-gap:0; }
  nav { min-width:0; flex:1; }
}
@container (max-width: 360px) {
  header { gap: 4px; }
  .page-tab { font-size: 12px; }
  .page-tab svg { display: none; }
  nav { gap: 10px; }
}
</style>
