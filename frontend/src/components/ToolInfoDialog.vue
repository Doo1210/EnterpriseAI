<script setup lang="ts">
import { computed } from 'vue'
import { usePlatformStore } from '@/stores/platform'
import { toolUnavailableReason, toolUsage } from '@/toolPresentation'
import AssetDialog from './AssetDialog.vue'

const props = defineProps<{ id?: string }>()
const emit = defineEmits<{ close: [] }>()
const platform = usePlatformStore()
const tool = computed(() => platform.visibleResources.find(item => item.id === props.id && item.type === '工具'))
const reason = computed(() => tool.value ? toolUnavailableReason(tool.value) : '')
const facts = computed(() => tool.value ? [
  { label: '使用状态', value: reason.value ? '暂不可用' : '可用' },
  ...(!tool.value.builtInTool ? [{ label: '授权来源', value: platform.resourceAccess(tool.value.id).sources.join('、') || '组织授权' }] : []),
  ...(tool.value.toolIdentifier?.trim() ? [{ label: '调用名', value: tool.value.toolIdentifier.trim() }] : []),
] : [])
const usage = computed(() => tool.value && toolUsage(tool.value))
</script>

<template>
  <AssetDialog :model-value="!!id" type="工具" :title="tool?.name ?? '工具说明'" :context="tool ? '工具说明' : undefined"
    :description="tool?.description" :facts="facts" compact @update:model-value="value => { if (!value) emit('close') }">
    <template v-if="tool && usage">
      <el-alert v-if="reason" :title="reason" type="warning" :closable="false" />
      <div class="tool-info-line"><h3>操作范围</h3><p>{{ usage.scope }}</p></div>
      <div class="tool-info-line"><h3>使用限制</h3><p>{{ usage.limit }}</p></div>
    </template>
    <el-empty v-else description="当前工具不可查看" :image-size="72" />
    <template #footer><el-button @click="emit('close')">关闭</el-button></template>
  </AssetDialog>
</template>

<style scoped>
.tool-info-line { display: grid; gap: 2px; }
.tool-info-line h3 { margin: 0; font-size: 14px; }
.tool-info-line p { margin: 0; color: var(--text-secondary); line-height: 1.6; overflow-wrap: anywhere; }
</style>
