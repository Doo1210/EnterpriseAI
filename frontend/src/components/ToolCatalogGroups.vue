<script setup lang="ts">
import { computed, useId } from 'vue'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import type { ListPaging } from '@/useListPaging'
import { groupTools, memberToolCardInfo, toolSection, type CatalogTool } from '@/toolCatalog'
import ToolCatalogCard from './ToolCatalogCard.vue'

const props = defineProps<{ tools: CatalogTool[]; paging: ListPaging }>()
const management = useResourceManagementStore()
const headingId = useId()
const groups = computed(() => {
  let offset = 0
  return groupTools(props.tools, toolSection).flatMap(group => {
    const total = group.items.length
    const items = props.paging.slice(group.items, offset)
    offset += total
    return items.length ? [{ ...group, total, items }] : []
  })
})
</script>

<template>
  <div class="tool-catalog-groups">
    <section v-for="(group, index) in groups" :key="group.key" :aria-labelledby="headingId + index">
      <h2 :id="headingId + index" class="tool-catalog-heading">
        {{ group.title }}<span>{{ group.total }} 项</span>
        <span v-if="group.extension?.status">{{ group.extension.status }}</span>
        <span v-else-if="group.extension?.entryEnabled === false">个人入口已关闭</span>
      </h2>
      <div class="tool-catalog-grid">
        <ToolCatalogCard v-for="tool in group.items" :key="tool.id" :tool="tool"
          v-bind="memberToolCardInfo(tool, management.portalCardVersion)">
          <template v-if="'debugLabel' in tool && tool.debugLabel" #status><span class="preview-label">{{ tool.debugLabel }}</span></template>
        </ToolCatalogCard>
      </div>
    </section>
  </div>
</template>

<style scoped>
.tool-catalog-heading { margin: 0 0 10px; font-size: 15px; font-weight: 650; }
.tool-catalog-heading span { margin-inline-start: 6px; font-size: 12px; font-weight: 400; color: var(--muted); }
</style>
