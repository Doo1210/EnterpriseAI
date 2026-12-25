<script setup lang="ts">
import { computed, useId } from 'vue'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { memberToolCardInfo, memberToolGroups, type CatalogTool } from '@/toolCatalog'
import ToolCatalogCard from './ToolCatalogCard.vue'
import PluginDebugBadge from './PluginDebugBadge.vue'

const props = defineProps<{ tools: CatalogTool[] }>()
const management = useResourceManagementStore()
const headingId = useId()
const groups = computed(() => memberToolGroups(props.tools))
</script>

<template>
  <div class="tool-catalog-groups">
    <section v-for="(group, index) in groups" :key="group.key" :aria-labelledby="headingId + index">
      <h2 :id="headingId + index" class="tool-catalog-heading">
        {{ group.title }}<small>{{ group.items.length }} 项</small>
        <el-tag v-if="group.source === 'builtin'" size="small" round disable-transitions>内置</el-tag>
        <small v-else-if="group.extension?.status">{{ group.extension.status }}</small>
        <small v-else-if="group.extension?.entryEnabled === false">个人入口已关闭</small>
      </h2>
      <div class="tool-catalog-grid">
        <ToolCatalogCard v-for="tool in group.items" :key="tool.id" :tool="tool"
          v-bind="memberToolCardInfo(tool, management.portalCardVersion)">
          <template v-if="'debugVersion' in tool && tool.debugVersion" #status><PluginDebugBadge /></template>
        </ToolCatalogCard>
      </div>
    </section>
  </div>
</template>

<style scoped>
.tool-catalog-heading {
  display: flex; align-items: center; flex-wrap: wrap; gap: 6px;
  margin: 0 0 10px; font-size: 15px; font-weight: 650;
}
.tool-catalog-heading small { font-size: 12px; font-weight: 400; color: var(--muted); }
</style>
