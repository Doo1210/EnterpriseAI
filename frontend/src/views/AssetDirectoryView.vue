<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AssistantCard from '@/components/AssistantCard.vue'
import AssetCatalog from '@/components/AssetCatalog.vue'
import AssetDialog from '@/components/AssetDialog.vue'
import PortalEntrySwitch from '@/components/PortalEntrySwitch.vue'
import DetailBlock from '@/components/asset-details/DetailBlock.vue'
import { connectorToolSection } from '@/assetDetailContent'
import { assetDetailLocation, assetTypeIcons, isAssetDiscovery } from '@/resourceNavigation'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { usePlatformStore } from '@/stores/platform'

const props = defineProps<{ directory: 'workbench' | 'connector'; mcpOnly?: boolean }>()
const platform = usePlatformStore()
const access = useAssetAccessStore()
const route = useRoute()
const router = useRouter()
const isWorkbench = computed(() => props.directory === 'workbench')
const title = computed(() => isWorkbench.value ? '工作台' : props.mcpOnly ? 'MCP' : '连接器')
const discover = computed(() => !props.mcpOnly && isAssetDiscovery(route.query))
const search = computed({
  get: () => typeof route.query.q === 'string' ? route.query.q : '',
  set: (value: string) => { void router.replace({ query: { ...route.query, q: value || undefined } }) },
})
const matches = (name: string, description: string) => `${name} ${description}`.toLowerCase().includes(search.value.trim().toLowerCase())
const visibleWorkbenches = computed(() => platform.workbenchDirectoryItems.filter(item => matches(item.name, item.description))
  .map(item => ({ ...item, entryEnabled: platform.workbenchEntryEnabled(item.id) })))
const visibleConnectors = computed(() => access.connectors.flatMap(item => {
  if ((props.mcpOnly && item.type !== 'MCP') || !matches(item.name, item.description)) return []
  const rights = platform.connectorAccess(item.id)
  if (!rights.hasUsePermission) return []
  return [{ ...item, unavailableReason: rights.reason, tools: access.connectorTools(item.id) }]
}))
const connectorId = ref<string>()
const connector = computed(() => visibleConnectors.value.find(item => item.id === connectorId.value))
const tools = computed(() => connectorToolSection(connector.value?.tools ?? []))
watch([() => platform.currentUser.id, () => route.name], () => { connectorId.value = undefined })
watch(connector, current => { if (!current) connectorId.value = undefined })
</script>

<template>
  <AssetCatalog v-model:search="search" :type="title" :discover="discover" :search-label="`搜索${title}`" :count="isWorkbench ? visibleWorkbenches.length : visibleConnectors.length">
    <div v-if="isWorkbench && visibleWorkbenches.length" class="page-body asset-grid list-scroll">
      <AssistantCard v-for="item in visibleWorkbenches" :key="item.id" compact :name="item.name" :description="item.description"
        :detail="item.canOpen && item.entryEnabled ? { name: 'workbench', params: { id: item.id } } : undefined"
        :icon-component="assetTypeIcons.get('工作台')" :metadata="item.canOpen ? undefined : '审核中'">
        <template v-if="item.canOpen" #footer-action>
          <PortalEntrySwitch :enabled="item.entryEnabled" :label="`${item.name}入口`" @change="platform.setWorkbenchEntryEnabled(item.id, $event)" />
        </template>
      </AssistantCard>
    </div>
    <div v-else-if="!isWorkbench && visibleConnectors.length" class="page-body asset-grid list-scroll">
      <AssistantCard v-for="item in visibleConnectors" :key="item.id" :compact="!mcpOnly" :opens-dialog="!mcpOnly"
        :name="item.name" :description="item.description"
        :icon-component="assetTypeIcons.get(item.type === 'MCP' ? 'MCP' : '连接器')" :metadata="`共 ${item.tools.length} 个工具`"
        :unavailable-reason="item.unavailableReason" @open="connectorId = item.id" />
    </div>
    <el-empty v-else class="asset-empty" :description="search.trim() ? `没有符合搜索条件的${title}` : `暂无可用${title}`" :image-size="80">
      <el-button v-if="search.trim()" @click="search = ''">清除搜索</el-button>
    </el-empty>
  </AssetCatalog>
  <AssetDialog v-if="!isWorkbench && !mcpOnly" :model-value="!!connector" type="连接器" :title="connector?.name ?? '连接器'"
    :context="connector?.type" :description="connector?.description" @update:model-value="value => { if (!value) connectorId = undefined }">
    <el-alert v-if="connector?.unavailableReason" :title="connector.unavailableReason" type="warning" :closable="false" />
    <DetailBlock :section="tools" />
    <template #footer>
      <el-button @click="connectorId = undefined">关闭</el-button>
      <RouterLink v-if="connector" class="el-button" :to="assetDetailLocation({ kind: 'connector', id: connector.id }, route.query)">接入详情</RouterLink>
    </template>
  </AssetDialog>
</template>
