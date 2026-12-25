<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { CircleAlert, Ellipsis, Pin } from 'lucide-vue-next'
import ConversationStatusDot from './ConversationStatusDot.vue'
import type { HistoryRow } from './useConversationList'

defineProps<{
  name: string
  to?: string
  active: boolean
  pinned?: boolean
  archived?: boolean
  blank?: boolean
  dragEnabled?: boolean
  menuOpen: boolean
  hideActions?: boolean
  statusLabel: string
  dot?: HistoryRow['status']['state']
  issue?: boolean
  time?: string
  search?: boolean
  subtitle?: string
  snippet?: string
}>()
const emit = defineEmits<{
  open: [event: MouseEvent]
  menu: [event: MouseEvent]
  hover: [event: MouseEvent]
  rename: []
  dragstart: [event: DragEvent]
}>()

function marquee(event: MouseEvent) {
  emit('hover', event)
  const text = (event.currentTarget as HTMLElement).querySelector<HTMLElement>('.history-title')
  if (text) text.style.setProperty('--overflow', Math.min(0, text.clientWidth - text.scrollWidth) + 'px')
}
</script>

<template>
  <div class="conversation-list-row" :class="{ 'is-archived': archived, 'is-pinned': pinned, 'is-search': search,
    'menu-open': menuOpen, 'is-active': active, 'is-blank': blank }"
    @mouseenter="marquee" @contextmenu.prevent="!hideActions && emit('menu', $event)">
    <component :is="to ? RouterLink : 'button'" :to="to" :type="to ? undefined : 'button'" class="history-link"
      :aria-label="to ? undefined : name" :aria-pressed="to ? undefined : active" :aria-description="to ? undefined : statusLabel"
      :draggable="dragEnabled" @click="emit('open', $event)" @dragstart="emit('dragstart', $event)"
      @keydown.space.prevent="($event.currentTarget as HTMLElement).click()">
      <span class="history-mark" role="img" :aria-label="statusLabel">
        <ConversationStatusDot v-if="dot" :state="dot" />
        <CircleAlert v-if="issue" class="history-binding-status" :size="11" aria-hidden="true" />
      </span>
      <span class="conversation-list-text">
        <span class="history-title" @dblclick="!search && !hideActions && emit('rename')"><span>{{ name }}</span></span>
        <small v-if="search && subtitle">{{ subtitle }}</small>
        <small v-if="search && snippet" class="history-snippet">{{ snippet }}</small>
      </span>
      <time v-if="!search && time" class="history-meta">{{ time }}</time>
    </component>
    <div v-if="!hideActions" class="row-actions">
      <Pin v-if="pinned" class="pinned" :size="13" fill="currentColor" aria-hidden="true" />
      <button class="list-tool more" type="button" :aria-label="'更多操作：' + name"
        title="更多操作" aria-haspopup="menu" :aria-expanded="menuOpen" @click="emit('menu', $event)"><Ellipsis /></button>
    </div>
  </div>
</template>

<style scoped>
.conversation-list-row { position: relative; display: flex; align-items: center; min-height: 32px; min-width: 0; border-radius: 8px; color: var(--text); }
.conversation-list-row > .history-link {
  flex: 1; min-width: 0; display: flex; align-items: center; gap: 5px; height: 100%; border: none; border-radius: inherit;
  background: transparent; color: inherit; text-align: start; font-size: 13px; padding: 4px 8px;
}
.conversation-list-row:has(:focus-visible), .menu-open { background: var(--surface-hover); }
.conversation-list-row.is-active { background: var(--soft); color: var(--accent); font-weight: 600; }
.history-link:focus-visible, .list-tool:focus-visible { outline-offset: -2px; }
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
.is-search small { text-overflow: ellipsis; overflow: hidden; white-space: nowrap; font-size: 12px; color: var(--muted); }
.is-search .history-snippet { color: var(--text-secondary); white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
.row-actions { display: flex; flex: none; align-items: center; gap: 2px; padding-right: 4px; }
.list-tool { display: grid; place-items: center; border: none; background: none; width: 26px; height: 26px; padding: 0; border-radius: 6px; color: var(--muted); }
.list-tool svg { width: 14px; height: 14px; }
.list-tool:is(:hover, [aria-expanded=true]) { color: var(--text); }
@media (hover: hover) {
  .conversation-list-row:not(.is-active):hover { background: var(--surface-hover); }
  .conversation-list-row .row-actions { width: 26px; padding-right: 0; justify-content: center; }
  .conversation-list-row:is(.is-pinned,:hover,:has(:focus-visible),.menu-open) .history-link { padding-right: 0; }
  .is-pinned .history-meta { min-width: 0; }
  .conversation-list-row:not(.is-pinned):not(:hover,:has(:focus-visible),.menu-open) .row-actions,
  .is-pinned:not(:hover,:has(:focus-visible),.menu-open) .more,
  .conversation-list-row:is(:hover,:has(:focus-visible),.menu-open) :is(.pinned,.history-meta) { display: none; }
  .conversation-list-row:hover .history-title { text-overflow: clip; }
  .conversation-list-row:hover .history-title span { display: block; width: max-content; animation: history-title-slide 2.6s .35s ease-in-out both; }
  @keyframes history-title-slide { to { transform: translateX(var(--overflow, 0)); } }
}
@media (hover: none) {
  .conversation-list-row > .history-link { padding-right: 0; gap: 4px; }
  .conversation-list-row .row-actions { padding-right: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .conversation-list-row:hover .history-title span { animation: none; }
}
</style>
