<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, type Component } from 'vue'
import { Check, Clock, Copy } from 'lucide-vue-next'
import { ElMessage } from 'element-plus'
import { automationSummary, nextAutomationRun } from '@/automationSchedule'
import type { PersonalAutomation } from '@/stores/personalAutomations'
import type { Conversation } from '@/stores/platform'
import { conversationActivity } from '@/stores/conversationUi'
import ConversationStatusDot from './ConversationStatusDot.vue'

export interface ListAction {
  title: string
  icon: Component
  run: () => unknown
  disabled?: boolean
  separate?: boolean
  danger?: boolean
}
export interface HistoryHint {
  chat?: Conversation
  status?: Pick<ReturnType<typeof conversationActivity>, 'state' | 'detail'>
  pinned?: boolean
  title: string
  lines: (string | undefined)[]
  copy?: string
  tasks?: PersonalAutomation[]
}
const opened = defineModel<string>({ required: true })
const actions = shallowRef<ListAction[]>()
const hint = shallowRef<HistoryHint>()
const status = computed(() => hint.value?.chat ? conversationActivity(hint.value.chat) : hint.value?.status)
const panel = ref<HTMLElement>()
const position = ref({ left: '0px', top: '0px' })
const copied = ref(false)
let anchor: HTMLElement | undefined
let anchorTop = 0
let timer: ReturnType<typeof setTimeout>
function close() {
  clearTimeout(timer)
  actions.value = hint.value = undefined
  opened.value = ''
  copied.value = false
}
function locate(x: number, y: number, right?: number) {
  void nextTick(() => {
    if (!panel.value) return
    const { offsetWidth: w, offsetHeight: h } = panel.value
    const left = x + w > innerWidth && right !== undefined && right > w ? right - w : x
    position.value = { left: Math.max(6, Math.min(left, innerWidth - w - 6)) + 'px',
      top: Math.max(6, Math.min(y, innerHeight - h - 6)) + 'px' }
    if (actions.value) panel.value.querySelector<HTMLElement>('button:enabled')?.focus({ preventScroll: true })
  })
}
function menu(event: MouseEvent, key: string, items: ListAction[]) {
  const target = event.currentTarget as HTMLElement
  const same = opened.value === key && event.type === 'click'
  close()
  if (same) return
  anchor = target
  opened.value = key
  actions.value = items
  const rect = target.getBoundingClientRect()
  anchorTop = rect.top
  if (event.type === 'contextmenu' && event.clientX) locate(event.clientX, event.clientY)
  else locate(rect.right - 16, rect.bottom + 4)
}
function hover(event: MouseEvent, content: HistoryHint) {
  if (actions.value || !matchMedia('(hover: hover)').matches) return
  clearTimeout(timer)
  const target = event.currentTarget as HTMLElement
  timer = setTimeout(() => {
    if (!target.isConnected || !target.matches(':hover')) return
    const rect = target.getBoundingClientRect()
    anchor = target
    anchorTop = rect.top
    hint.value = content
    copied.value = false
    locate(rect.right + 12, rect.top - 4, rect.left - 12)
  }, hint.value ? 0 : 800)
}
function keepOpen() { clearTimeout(timer) }
function leave() {
  clearTimeout(timer)
  if (hint.value) timer = setTimeout(close, 180)
}
function outside(event: Event) {
  if (event.type === 'scroll') {
    // Ignore pending scroll events from revealing a row or moving another pane.
    if (anchor && (actions.value || hint.value) && anchor.getBoundingClientRect().top !== anchorTop) close()
    return
  }
  if (event.target instanceof Node && !panel.value?.contains(event.target) &&
    !(event.type === 'pointerdown' && actions.value && anchor?.contains(event.target))) close()
}
function keydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && (actions.value || hint.value)) {
    event.stopPropagation()
    event.preventDefault()
    if (actions.value) anchor?.focus({ preventScroll: true })
    close()
  }
  if (!actions.value || !panel.value) return
  if (event.key === 'Tab') { close(); return }
  const buttons = [...panel.value.querySelectorAll<HTMLButtonElement>('button:enabled')]
  const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
  const next = { ArrowDown: current + 1, ArrowUp: current - 1, Home: 0, End: buttons.length - 1 }[event.key]
  if (next !== undefined) {
    event.preventDefault()
    buttons[(next + buttons.length) % buttons.length]?.focus()
  }
}
onMounted(() => {
  document.addEventListener('pointerdown', outside, true)
  document.addEventListener('keydown', keydown, true)
  document.addEventListener('scroll', outside, true)
  window.addEventListener('resize', close)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  document.removeEventListener('pointerdown', outside, true)
  document.removeEventListener('keydown', keydown, true)
  document.removeEventListener('scroll', outside, true)
  window.removeEventListener('resize', close)
})
async function copy() {
  if (!hint.value?.copy) return
  try {
    await navigator.clipboard.writeText(hint.value.copy)
    copied.value = true
  } catch { ElMessage.error('复制失败，请重试') }
}
const schedules = computed(() => hint.value?.tasks?.slice(0, 2).map(task => {
  const next = nextAutomationRun(task)
  return { id: task.id, name: task.name, timing: automationSummary(task),
    next: next?.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) }
}))
defineExpose({ close, menu, hover, leave })
</script>

<template>
  <Teleport to="body">
    <div v-if="actions" ref="panel" class="history-floating history-menu" role="menu" :style="position">
      <template v-for="action in actions" :key="action.title">
        <hr v-if="action.separate" />
        <button type="button" role="menuitem" :class="{ danger: action.danger }" :disabled="action.disabled"
          @click="close(); action.run()">
          <component :is="action.icon" :size="15" />{{ action.title }}
        </button>
      </template>
    </div>
    <div v-else-if="hint" ref="panel" class="history-floating history-hint" :style="position"
      @mouseenter="keepOpen" @mouseleave="leave">
      <button v-if="hint.copy" type="button" class="icon-button" :aria-label="copied ? '已复制' : '复制'" @click="copy">
        <component :is="copied ? Check : Copy" :size="14" />
      </button>
      <strong>{{ hint.title }}</strong>
      <p v-for="(line, index) in hint.lines.filter(Boolean)" :key="index">{{ line }}</p>
      <div v-for="task in schedules" :key="task.id" class="hint-task">
        <Clock :size="13" /> {{ task.name }}
        <p>{{ task.timing }}<template v-if="task.next"> · 下次 {{ task.next }}</template></p>
      </div>
      <p v-if="hint.tasks && hint.tasks.length > 2">另有 {{ hint.tasks.length - 2 }} 个任务</p>
      <p v-if="status" class="hint-status">
        <ConversationStatusDot :state="status.state" />
        {{ status.detail }}<template v-if="hint.chat?.pinned || hint.pinned"> · 已置顶</template>
      </p>
    </div>
  </Teleport>
</template>

<style scoped>
.history-floating { position: fixed; z-index: 2900; max-height: calc(100dvh - 12px); overflow: auto; background: var(--surface);
  border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 5px 22px #1627481a, 0 2px 5px #16274809; }
.history-menu { min-width: 152px; padding: 5px; }
.history-menu button { width: 100%; min-height: 31px; display: flex; align-items: center; padding: 5px 9px; gap: 9px;
  border: 0; border-radius: 6px; background: none; font-size: 13px; text-align: start; color: var(--text); }
.history-menu button:enabled:is(:hover, :focus-visible) { background: var(--surface-hover); outline: none; }
.history-menu button.danger { color: var(--palette-red); }
.history-menu button:disabled { opacity: .45; }
.history-menu hr { border: 0; border-top: 1px solid var(--line); margin: 4px; }
.history-hint { width: min(270px, calc(100vw - 16px)); padding: 12px 14px; overflow-wrap: anywhere; font-size: 13px; line-height: 1.55; }
.history-hint button { float: right; height: 22px; width: 22px; margin-left: 5px; }
.history-hint p { margin: 4px 0 0; font-size: 12px; color: var(--muted); }
.hint-status { display: flex; align-items: center; gap: 8px; padding-inline-start: 2px; }
.hint-task { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line); }
.hint-task svg { vertical-align: -2px; }
</style>
