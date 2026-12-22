<script setup lang="ts">
import { computed } from 'vue'
import { ShieldAlert } from 'lucide-vue-next'
import type { CatalogTool } from '@/toolCatalog'
import { activeCapabilityVersion } from '@/stores/organizationAdminData'
import type { ResourceCardInfo } from '@/resourceCard'
import { toolIdentifier } from '@/toolPresentation'
import { resourceUnavailableReason } from '@/resourceAvailability'
import AssistantCard from './AssistantCard.vue'
import ResourceCardField from './ResourceCardField.vue'
import ResourceCardStatus from './ResourceCardStatus.vue'

const props = defineProps<ResourceCardInfo & { tool: CatalogTool; unavailableReason?: string; status?: string }>()
const info = computed(() => {
  const { tool, bundle, currentVersion, metadata, grant, authorizedCount } = props
  if ('purpose' in tool) return { status: tool.condition }
  return {
    status: props.status || (tool.status === '停用' ? '已停用' : undefined),
    unavailableReason: props.unavailableReason || resourceUnavailableReason(tool),
    currentVersion: bundle ? undefined : currentVersion ?? activeCapabilityVersion(tool),
    bundle, metadata, grant, authorizedCount,
  }
})
const identifier = computed(() => toolIdentifier(props.tool))
</script>

<template>
  <AssistantCard kind="工具" class="tool-catalog-card" :data-builtin="tool.builtInTool || undefined" :name="tool.name"
    :description="tool.description || '暂无用途说明'" v-bind="info">
    <template #subtitle>
      <ResourceCardField class="tool-identifier" identifier :text="identifier" />
    </template>
    <template v-if="$slots.status || tool.risk === '高敏'" #status>
      <slot name="status" />
      <ResourceCardStatus v-if="tool.risk === '高敏'" status="高敏"><ShieldAlert :size="12" aria-hidden="true" /></ResourceCardStatus>
    </template>
    <template v-if="!tool.builtInTool && $slots.more" #more><slot name="more" /></template>
    <template v-if="!tool.builtInTool && $slots.actions" #actions><slot name="actions" /></template>
  </AssistantCard>
</template>

<style scoped>
.tool-catalog-card[data-resource-kind] {
  min-height: 0;
  & :deep(.assistant-card-body) { padding: 8px 10px 3px; }
  & :deep(.assistant-card-body:last-child) { padding-bottom: 8px; }
  & :deep(.assistant-card-main) { min-height: 36px; gap: 8px; }
  & :deep(.resource-card-icon) { width: 32px; height: 32px; border-radius: 9px; }
  & :deep(.resource-card-icon svg) { width: 19px; height: 19px; }
  & :deep(.assistant-title) { font-size: 15px; }
  & :deep(.resource-card-summary) { margin-top: 4px; line-height: 17px; }
  & :deep(.assistant-card-footer) { min-height: 28px; padding: 0 10px 8px; }
}
@container (max-width: 274px) {
  .tool-catalog-card[data-resource-kind] {
    & :deep(.assistant-card-main) { gap: 6px; }
    & :deep(.assistant-title) { font-size: 14px; }
    & :deep(.assistant-card-title-row), & :deep(.assistant-card-status) { gap: 4px; }
    & :deep(.card-state) { padding-inline: 4px; }
    & :deep(.assistant-more-menu) { margin-inline: -4px; }
  }
}
</style>
