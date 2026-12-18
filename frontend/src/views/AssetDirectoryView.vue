<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { portalAuthorizedCount, resourceCardStatus } from '@/resourceCard'
import { useRoute, useRouter } from 'vue-router'
import { Plus } from 'lucide-vue-next'
import AssistantCard from '@/components/AssistantCard.vue'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import AssetCatalog from '@/components/AssetCatalog.vue'
import McpImportDialog from '@/components/McpImportDialog.vue'
import { assetCatalogTab, assetDetailLocation, isAssetDiscovery, resourceLibraryLocation } from '@/resourceNavigation'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { usePlatformStore } from '@/stores/platform'

const props = defineProps<{ mcpOnly?: boolean }>()
const platform = usePlatformStore()
const access = useAssetAccessStore()
const management = useResourceManagementStore()
const route = useRoute()
const router = useRouter()
const title = computed(() => props.mcpOnly ? 'MCP' : '连接器')
const mcpTab = computed(() => props.mcpOnly ? assetCatalogTab('MCP', route.query) : '')
const importingMcp = ref(false)
const permissionId = ref('')
const permissionsOpen = ref(false)
const discover = computed(() => !props.mcpOnly && isAssetDiscovery(route.query))
const search = computed({
  get: () => typeof route.query.q === 'string' ? route.query.q : '',
  set: (value: string) => { void router.replace({ query: { ...route.query, q: value || undefined } }) },
})
const matches = (name: string, description: string) => `${name} ${description}`.toLowerCase().includes(search.value.trim().toLowerCase())
const visibleConnectors = computed(() => (props.mcpOnly ? access.mcpDirectory : access.connectorDirectory)
  .filter(item => matches(item.name, item.description)
    && (mcpTab.value !== 'mine' || item.owned) && (mcpTab.value !== 'shared' || !item.owned)))
watch([() => platform.currentUser.id, mcpTab], () => { permissionsOpen.value = false })

function shareMcp(id: string) {
  if (!platform.canShareInPortal(id)) return
  permissionId.value = id
  permissionsOpen.value = true
}

function showImportedMcp() {
  void router.replace(resourceLibraryLocation({ type: 'MCP', tab: 'mine' }, 'MCP'))
}
</script>

<template>
  <AssetCatalog v-model:search="search" :type="title" :discover="discover" :search-label="`搜索${title}`" :count="visibleConnectors.length">
    <template v-if="mcpOnly" #actions>
      <el-button type="primary" :icon="Plus" @click="importingMcp = true">导入 MCP 服务</el-button>
    </template>
    <template #default="{ paging }">
      <div v-if="visibleConnectors.length" :ref="paging.bind" class="page-body asset-grid list-scroll">
        <AssistantCard v-for="item in paging.slice(visibleConnectors)" :key="item.id" :compact="!mcpOnly"
          :name="item.name" :description="item.description"
          :detail="mcpOnly && !item.suspended ? assetDetailLocation({ kind: 'connector', id: item.id }, route.query) : undefined"
          :kind="mcpOnly ? 'MCP' : '连接器'"
          :status="item.suspended ? '已停用' : item.unavailableReason ? resourceCardStatus(access.connectorConnections(item.id)[0]?.status) : undefined"
          :current-version="mcpOnly ? undefined : management.portalCardVersion(item)"
          :metadata="mcpOnly ? `${item.tools.length} 个工具` : undefined"
          :grant="item.grant" :authorized-count="portalAuthorizedCount(item.authorizedCount)"
          :unavailable-reason="item.unavailableReason">
          <template v-if="!mcpOnly" #subtitle><small class="muted">{{ item.categoryLabel }}</small></template>
          <template v-if="mcpOnly && item.owned" #actions>
            <AssistantCardAction kind="configure" text="配置" label="配置 MCP 服务" :name="item.name"
              :to="assetDetailLocation({ kind: 'connector', id: item.id }, route.query)" />
            <AssistantCardAction kind="grant" :name="item.name" @click="shareMcp(item.id)" />
          </template>
        </AssistantCard>
      </div>
      <el-empty v-else class="asset-empty" :description="search.trim() ? `没有符合搜索条件的${title}` : `暂无可用${title}`" :image-size="80" />
    </template>
  </AssetCatalog>
  <McpImportDialog v-if="mcpOnly" v-model="importingMcp" scope="personal" @saved="showImportedMcp" />
  <ResourcePermissionDialog v-if="mcpOnly && permissionId" v-model:open="permissionsOpen" :resource-id="permissionId" via="portal" />
</template>
