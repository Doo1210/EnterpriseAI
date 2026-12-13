<script setup lang="ts">
import { computed } from 'vue'
import { ElSwitch } from 'element-plus'
import ResourceCardStatus from '@/components/ResourceCardStatus.vue'
import { usePlatformStore, type Assistant } from '@/stores/platform'
import { toolCategories, toolPresentation } from '@/toolPresentation'

const props = defineProps<{ assistant: Assistant; enabledIds: string[]; readOnly?: boolean; showBoundToolNames?: boolean; memberId?: string }>()
const emit = defineEmits<{ toggle: [id: string, enabled: boolean] }>()
const platform = usePlatformStore()

const groups = computed(() => {
  const enabled = new Set(props.enabledIds)
  const visible = new Map(platform.visibleResources.filter(item => item.type === '工具').map(item => [item.id, item]))
  const tools = platform.resources.flatMap(item => {
    if (item.type !== '工具') return []
    const active = enabled.has(item.id)
    const resource = props.memberId && active ? item : visible.get(item.id)
    if (!active && (props.readOnly || resource?.status !== '可用')) return []
    return [{
      id: item.id, active, reason: active ? platform.runtimeBinding(item.id, props.memberId, undefined, props.assistant).reason : '',
      name: resource?.name ?? (props.showBoundToolNames ? item.name : '助理工具'),
      description: resource?.description, ...toolPresentation(resource ?? { id: '' }),
    }]
  })
  return toolCategories.flatMap(label => {
    const items = tools.filter(tool => tool.category === label)
    return items.length ? [{ label, items }] : []
  })
})
</script>

<template>
  <div class="assistant-tool-settings">
    <section v-for="group in groups" :key="group.label">
      <h3>{{ group.label }}</h3>
      <div class="assistant-tool-grid">
        <article v-for="tool in group.items" :key="tool.id" class="panel assistant-tool-card">
          <span class="assistant-tool-icon"><component :is="tool.icon" :size="16" aria-hidden="true" /></span>
          <div class="assistant-tool-text">
            <strong>{{ tool.name }}</strong>
            <small v-if="!readOnly && tool.reason" class="assistant-tool-warning">{{ tool.reason }}</small>
            <small v-else>{{ tool.description }}</small>
          </div>
          <ResourceCardStatus v-if="readOnly && tool.reason" status="暂不可用" :reason="tool.reason" />
          <el-switch v-if="!readOnly" :model-value="tool.active"
            :aria-label="`启用工具 ${tool.name}`" @change="emit('toggle', tool.id, Boolean($event))" />
        </article>
      </div>
    </section>
    <el-empty v-if="!groups.length" :description="readOnly ? '尚未启用工具' : '暂无可用工具'" :image-size="72" />
  </div>
</template>

<style scoped>
.assistant-tool-settings { display: grid; gap: 15px; }
.assistant-tool-settings h3 { margin: 0 0 8px; font-size: 14px; font-weight: 650; }
.assistant-tool-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr)); gap: 8px; }
.assistant-tool-card { display: flex; align-items: center; gap: 9px; min-width: 0; min-height: 63px; padding: 9px 10px; border-radius: var(--radius-surface); }
.assistant-tool-icon { display: grid; place-items: center; flex: 0 0 34px; height: 34px; border-radius: var(--radius-surface); color: var(--accent); background: var(--soft); }
.assistant-tool-text { display: grid; gap: 2px; flex: 1; min-width: 0; line-height: 1.35; overflow-wrap: anywhere; }
.assistant-tool-text strong { font-size: 13px; font-weight: 650; }
.assistant-tool-text small { color: var(--text-secondary); font-size: 12px; }
.assistant-tool-text .assistant-tool-warning { color: var(--el-color-warning-dark-2); }
.assistant-tool-card :deep(.el-switch) { flex: none; }
</style>
