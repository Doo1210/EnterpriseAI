<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AssetCard from '@/components/AssetCard.vue'
import AssetCatalog from '@/components/AssetCatalog.vue'
import { assetDetailLocation, isAssetDiscovery } from '@/resourceNavigation'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { usePlatformStore } from '@/stores/platform'

const props = defineProps<{ directory: 'workbench' | 'connector'; mcpOnly?: boolean }>()
const platform = usePlatformStore()
const access = useAssetAccessStore()
const route = useRoute()
const router = useRouter()
const isWorkbench = computed(() => props.directory === 'workbench')
const title = computed(() => isWorkbench.value ? '工作台' : props.mcpOnly ? 'MCP' : '连接器')
const discover = computed(() => isAssetDiscovery(route.query))
const search = computed({
  get: () => typeof route.query.q === 'string' ? route.query.q : '',
  set: (value: string) => { void router.replace({ query: { ...route.query, q: value || undefined } }) },
})
const matches = (name: string, description: string) => `${name} ${description}`.toLowerCase().includes(search.value.trim().toLowerCase())
const visibleWorkbenches = computed(() => platform.workbenchNavigationItems.filter(item => matches(item.name, item.description)))
const visibleConnectors = computed(() => access.connectors.filter(item => (!props.mcpOnly || item.type === 'MCP')
  && access.hasConnectorAccess(item.id) && matches(item.name, item.description)).map(item => {
    const rights = platform.connectorAccess(item.id)
    const memberIdentity = platform.organizationConnections.some(connection => connection.id === item.id && connection.credentialMode === 'member')
    const status = rights.canBind ? '可用' : rights.ready && memberIdentity && !rights.hasCredential ? '待绑定本人身份' : '暂不可用'
    return { ...item, status, notice: rights.reason || rights.sources.join(' · ') }
  }))
</script>

<template>
  <AssetCatalog v-model:search="search" :type="title" :discover="discover" :search-label="`搜索${title}`" :count="isWorkbench ? visibleWorkbenches.length : visibleConnectors.length">
    <div v-if="isWorkbench && visibleWorkbenches.length" class="page-body asset-grid list-scroll">
      <AssetCard v-for="item in visibleWorkbenches" :key="item.id" type="工作台" :name="item.name" :description="item.description"
        :status="item.canOpen ? '可用' : '审核中'" :detail="assetDetailLocation({ kind: 'workbench', id: item.id }, route.query)">
        <template v-if="item.canOpen" #action>
          <RouterLink class="asset-card-action" :to="{ name: 'workbench', params: { id: item.id } }" :aria-label="`打开工作台 ${item.name}`">打开工作台</RouterLink>
        </template>
      </AssetCard>
    </div>
    <div v-else-if="!isWorkbench && visibleConnectors.length" class="page-body asset-grid list-scroll">
      <AssetCard v-for="item in visibleConnectors" :key="item.id" :type="mcpOnly ? 'MCP' : '连接器'" :name="item.name" :description="item.description" :metadata="item.type"
        :status="item.status"
        :detail="assetDetailLocation({ kind: 'connector', id: item.id }, route.query)" link-label="查看接入方式">
        <template #notice><p class="connector-access">{{ item.notice }}</p></template>
      </AssetCard>
    </div>
    <el-empty v-else class="asset-empty" :description="search.trim() ? `没有符合搜索条件的${title}` : `暂无可用${title}`" :image-size="80">
      <el-button v-if="search.trim()" @click="search = ''">清除搜索</el-button>
    </el-empty>
  </AssetCatalog>
</template>

<style scoped>
.connector-access { margin: 0 0 12px; color: var(--text-secondary); font-size: 12px; line-height: 1.6; }
</style>
