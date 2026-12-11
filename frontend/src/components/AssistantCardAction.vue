<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { ElTooltip } from 'element-plus'
import { Eye, MessageSquare, Pencil, Settings, ShieldCheck } from 'lucide-vue-next'

const actions = {
  chat: {
    label: '对话', icon: MessageSquare,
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
    label: '授权', icon: ShieldCheck,
    filledPath: 'M12 2 3 6v6c0 5.11 3.84 9.88 9 11 5.16-1.12 9-5.89 9-11V6l-9-4Zm-1.5 15-4-4 1.41-1.41 2.59 2.58 5.59-5.59L17.5 10l-7 7Z',
  },
} as const
const props = defineProps<{ kind: keyof typeof actions; name: string; text?: string; label?: string; to?: RouteLocationRaw; secondary?: boolean }>()
const emit = defineEmits<{ click: [] }>()
const label = computed(() => props.label ?? actions[props.kind].label)
</script>

<template>
  <ElTooltip :content="label" :disabled="Boolean(text)" :persistent="false" :trigger="['hover', 'focus']"
    placement="top" :show-after="200" :enterable="false">
    <component :is="to ? RouterLink : 'button'" v-bind="to ? { to } : { type: 'button' }"
      class="assistant-card-action"
      :class="text
        ? ['el-button assistant-action-text', secondary ? 'assistant-action-secondary' : 'el-button--primary assistant-action-primary']
        : 'assistant-action-icon-only'"
      :aria-label="`${label}：${name}`" @click="emit('click')">
      <template v-if="text">
        <component :is="actions[kind].icon" :size="16" aria-hidden="true" />
        <span>{{ text }}</span>
      </template>
      <svg v-else width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path :d="actions[kind].filledPath" fill-rule="evenodd" />
      </svg>
    </component>
  </ElTooltip>
</template>

<style scoped>
.assistant-card-action { height: 36px; margin: 0; gap: 5px; font-size: 13px; }
.assistant-card-action svg { flex: none; }
.assistant-action-icon-only {
  display: inline-grid; flex: none; place-items: center; inline-size: 44px; padding: 0;
  border: 0; border-radius: 6px; background: transparent; color: var(--text); cursor: pointer;
}
.assistant-action-icon-only:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.assistant-action-text { min-inline-size: 0; padding-inline: 5px; }
.assistant-action-secondary { padding-inline: 8px; }
.assistant-action-primary { flex: 1; }
.assistant-card-action:only-child { flex: 1; }
</style>
