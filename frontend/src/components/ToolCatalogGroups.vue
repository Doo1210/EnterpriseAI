<script setup lang="ts">
import { computed, useId } from 'vue'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { organizationUseGrant } from '@/resourceCard'
import { useRoute } from 'vue-router'
import { assetDetailLocation } from '@/resourceNavigation'
import type { Resource } from '@/stores/platform'
import { toolCategories, toolPresentation } from '@/toolPresentation'
import ToolCatalogCard from './ToolCatalogCard.vue'

const props = defineProps<{ tools: Resource[] }>()
const management = useResourceManagementStore()
const route = useRoute()
const headingId = useId()
const groups = computed(() => {
  const cards = props.tools.map(tool => ({ tool, currentVersion: management.sourceBundleFor(tool.id)?.version, category: toolPresentation(tool).category }))
  return toolCategories.flatMap((category, index) => {
    const items = cards.filter(card => card.category === category)
    return items.length ? [{ category, items, id: `${headingId}-${index}` }] : []
  })
})
</script>

<template>
  <div class="tool-catalog-groups">
    <section v-for="group in groups" :key="group.category" :aria-labelledby="group.id">
      <h2 :id="group.id" class="tool-catalog-heading">{{ group.category }}</h2>
      <div class="tool-catalog-grid">
        <ToolCatalogCard v-for="{ tool, currentVersion } in group.items" :key="tool.id" :tool="tool"
          :current-version="currentVersion" :grant="organizationUseGrant"
          :detail="assetDetailLocation({ kind: 'resource', id: tool.id, type: '工具' }, route.query)" />
      </div>
    </section>
  </div>
</template>

<style scoped>
.tool-catalog-groups { display: grid; grid-column: 1 / -1; gap: 24px; min-width: 0; }
.tool-catalog-heading { margin: 0 0 10px; font-size: 15px; font-weight: 650; }
.tool-catalog-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
@container asset-catalog (min-width: 700px) {
  .tool-catalog-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container asset-catalog (min-width: 1060px) {
  .tool-catalog-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@container asset-catalog (min-width: 1420px) {
  .tool-catalog-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
</style>
