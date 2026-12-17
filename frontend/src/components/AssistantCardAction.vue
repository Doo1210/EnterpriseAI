<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { ElTooltip } from 'element-plus'
import { Box, CircleArrowUp, Eye, MessageCircle, Pencil, Settings, UserPlus } from 'lucide-vue-next'

const actions = {
  chat: {
    label: '对话', icon: MessageCircle,
    filledPath: 'M20 3H4a2 2 0 0 0-2 2v17l4-4h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2Z',
  },
  configure: {
    label: '配置助理', icon: Settings,
    filledPath: 'M10 2h4l.5 2.6 1.6.9 2.5-.9 2 3.5-2 1.7v1.9l2 1.7-2 3.5-2.5-.9-1.6.9L14 20h-4l-.5-2.6-1.6-.9-2.5.9-2-3.5 2-1.7v-1.9l-2-1.7 2-3.5 2.5.9 1.6-.9L10 2Zm2 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  },
  edit: {
    label: '编辑技能', icon: Pencil,
    filledPath: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25Zm17.71-10.21a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83Z',
  },
  view: {
    label: '查看助理', icon: Eye,
    filledPath: 'M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5Zm0 12.5a5 5 0 1 1 0-10 5 5 0 0 1 0 10Zm0-2a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  },
  grant: {
    label: '管理授权', icon: UserPlus,
    filledPath: 'M9 2a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9ZM1 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2H1ZM18 6h2v3h3v2h-3v3h-2v-3h-3V9h3Z',
  },
  upgrade: {
    label: '升级授权版本', icon: CircleArrowUp,
    filledPath: 'M12 1a11 11 0 1 0 0 22 11 11 0 1 0 0-22ZM11 18v-8l-3 3-1.5-1.5 5.5-5.5 5.5 5.5L16 13l-3-3v8Z',
  },
  bundle: {
    label: '查看插件来源', icon: Box,
    filledPath: 'M12 1 2 6.4 12 12l10-5.6ZM1 8l10 5.5V23L1 17.6ZM23 8l-10 5.5V23l10-5.4Z',
  },
} as const
const props = defineProps<{ kind: keyof typeof actions; name: string; text?: string; label?: string; to?: RouteLocationRaw; secondary?: boolean; disabledReason?: string }>()
const emit = defineEmits<{ click: [] }>()
const label = computed(() => props.label ?? actions[props.kind].label)
</script>

<template>
  <ElTooltip :content="label" :disabled="Boolean(text)" :persistent="false" :trigger="['hover', 'focus']"
    placement="top" :show-after="200" :enterable="false">
    <component :is="to && !disabledReason ? RouterLink : 'button'"
      v-bind="to && !disabledReason ? { to } : { type: 'button', disabled: !!disabledReason, title: disabledReason, 'aria-description': disabledReason }"
      class="assistant-card-action"
      :class="text
        ? ['assistant-action-text', secondary ? 'assistant-action-secondary' : 'assistant-action-primary', { 'assistant-action-upgrade': kind === 'upgrade' }]
        : 'assistant-action-icon-only'"
      :aria-label="`${label}：${name}`" @click="emit('click')">
      <template v-if="text">
        <component :is="actions[kind].icon" :size="16" aria-hidden="true" />
        <span>{{ text }}</span>
      </template>
      <svg v-else width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path :d="actions[kind].filledPath" fill-rule="evenodd" />
      </svg>
    </component>
  </ElTooltip>
</template>

<style scoped>
.assistant-card-action {
  display: inline-flex; align-items: center; justify-content: center; flex: none;
  height: 34px; margin: 0; gap: 5px; padding: 0; border: 1px solid transparent;
  border-radius: 8px; font: inherit; font-size: 13px; font-weight: 550; white-space: nowrap;
  text-decoration: none; cursor: pointer;
}
.assistant-card-action svg { flex: none; }
.assistant-action-icon-only { width: 34px; background: white; border-color: #dfe3e9; color: #000; }
.assistant-action-icon-only:is(:hover,:focus-visible) { background: #f3f5fa; border-color: #bac0ca; }
.assistant-card-action:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.assistant-action-text { flex: 1 1 0; min-width: max-content; padding-inline: 9px; }
.assistant-action-primary { color: white; background: #36466a; }
.assistant-action-primary:is(:hover,:focus-visible) { background: #29395b; }
.assistant-action-secondary { background: #eaf0fa; color: #374d78; }
.assistant-action-secondary:is(:hover,:focus-visible) { background: #d6e0f2; }
.assistant-card-action:disabled { color: var(--text-secondary); background: var(--soft); cursor: not-allowed; }
.assistant-action-upgrade { flex-grow: 1.6; }
@container (max-width: 295px) {
  .assistant-action-text { padding-inline: 5px; }
}
@media (pointer: coarse) {
  .assistant-card-action { height: 44px; }
  .assistant-action-icon-only { width: 44px; }
}
</style>
