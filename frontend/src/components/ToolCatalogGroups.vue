<script setup lang="ts">
import { computed, useId } from 'vue'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { organizationUseGrant } from '@/resourceCard'
import { groupTools, toolSection, type CatalogTool } from '@/toolCatalog'
import ToolCatalogCard from './ToolCatalogCard.vue'

const props = defineProps<{ tools: CatalogTool[]; sourceLabels?: Map<string, string | undefined> }>()
const management = useResourceManagementStore()
const headingId = useId()
const groups = computed(() => groupTools(props.tools, toolSection))
</script>

<template>
  <div class="tool-catalog-groups">
    <section v-for="(group, index) in groups" :key="group.key" :aria-labelledby="headingId + index">
      <h2 :id="headingId + index" class="tool-catalog-heading">
        {{ group.title }}
        <span v-if="group.extension?.status">{{ group.extension.status }}</span>
        <span v-else-if="group.extension?.entryEnabled === false">个人入口已关闭</span>
      </h2>
      <div class="tool-catalog-grid">
        <ToolCatalogCard v-for="tool in group.items" :key="tool.id" :tool="tool"
          :source-label="sourceLabels?.get(tool.id)" :current-version="management.portalCardVersion(tool.extension ?? tool)" :grant="organizationUseGrant" />
      </div>
    </section>
  </div>
</template>

<style scoped>
.tool-catalog-groups { container: tool-list / inline-size; display: grid; grid-column: 1 / -1; gap: 20px; min-width: 0; }
.tool-catalog-heading { margin: 0 0 10px; font-size: 15px; font-weight: 650; }
.tool-catalog-heading span { margin-inline-start: 6px; font-size: 12px; font-weight: 400; color: var(--muted); }
.tool-catalog-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
@container tool-list (min-width: 480px) {
  .tool-catalog-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container tool-list (min-width: 720px) {
  .tool-catalog-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@container tool-list (min-width: 960px) {
  .tool-catalog-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}

/* 只读工具卡片保留两行用途，底部无需预留操作按钮的高度。 */
.tool-catalog-grid .tool-catalog-card[data-resource-kind] {
  min-height: 118px;
  & :deep(.assistant-card-body) { padding: 8px 10px 3px; }
  & :deep(.assistant-card-main) { min-height: 36px; gap: 8px; }
  & :deep(.resource-card-icon) { width: 32px; height: 32px; border-radius: 9px; }
  & :deep(.resource-card-icon svg) { width: 19px; height: 19px; }
  & :deep(.assistant-title) { font-size: 15px; }
  & :deep(.resource-card-summary) { margin-top: 4px; line-height: 17px; }
  & :deep(.assistant-card-footer) { min-height: 28px; padding: 0 10px 8px; }
}
</style>
