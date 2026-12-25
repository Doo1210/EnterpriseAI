<script setup lang="ts">
import { computed } from 'vue'
import { type Project } from '@/stores/development'
import { debugLink, pluginTypes } from '@/pluginProjects'
import { record } from '@/studioRuntime'
import { debugLabel } from '@/useDevelopmentPlugins'
import AssistantCard from './AssistantCard.vue'
import PortalEntrySwitch from './PortalEntrySwitch.vue'

const { project: p } = defineProps<{ project: Project }>()
const kind = computed(() => ({ workbench: '工作台', resource:'能力扩展', session:'会话扩展', connector:'连接器', tool:'工具', draft:'工具' } as const)[p.debugType])
function toggle(enabled: boolean) {
  p.runtime.enabled = enabled
  record(p,'控制台',enabled ? '已启用调试入口' : '已关闭调试入口')
}
</script>

<template>
  <AssistantCard compact :name="p.name" :description="p.description || pluginTypes[p.debugType].hint"
    :kind="kind" :detail="p.runtime.enabled ? debugLink(p.id) : undefined" :current-version="p.debug.version.replace(/^v/,'')">
    <template #subtitle><small class="muted">{{ pluginTypes[p.debugType].name }} · 仅本人可见</small></template>
    <template #status><span class="preview-label">{{ debugLabel(p) }}</span></template>
    <template #switch><PortalEntrySwitch :enabled="p.runtime.enabled" :label="p.name + '调试入口'" @change="toggle" /></template>
  </AssistantCard>
</template>
