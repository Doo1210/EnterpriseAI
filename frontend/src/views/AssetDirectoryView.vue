<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { organizationUseGrant, portalAuthorizedCount, resourceCardStatus } from '@/resourceCard'
import { useRoute, useRouter } from 'vue-router'
import { Plus } from 'lucide-vue-next'
import AssistantCard from '@/components/AssistantCard.vue'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import AssetCatalog from '@/components/AssetCatalog.vue'
import AssetDialog from '@/components/AssetDialog.vue'
import PortalEntrySwitch from '@/components/PortalEntrySwitch.vue'
import DetailBlock from '@/components/asset-details/DetailBlock.vue'
import McpImportDialog from '@/components/McpImportDialog.vue'
import { connectorToolSection } from '@/assetDetailContent'
import { assetCatalogTab, assetDetailLocation, isAssetDiscovery, resourceLibraryLocation } from '@/resourceNavigation'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { usePlatformStore } from '@/stores/platform'

const props = defineProps<{ directory: 'workbench' | 'connector'; mcpOnly?: boolean }>()
const platform = usePlatformStore()
const access = useAssetAccessStore()
const management = useResourceManagementStore()
const route = useRoute()
const router = useRouter()
const isWorkbench = computed(() => props.directory === 'workbench')
const title = computed(() => isWorkbench.value ? '工作台' : props.mcpOnly ? 'MCP' : '连接器')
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
const visibleWorkbenches = computed(() => platform.workbenchDirectoryItems.filter(item => matches(item.name, item.description))
  .map(item => ({ ...item, entryEnabled: platform.workbenchEntryEnabled(item.id) })))
const visibleConnectors = computed(() => (props.mcpOnly ? access.mcpDirectory : access.connectorDirectory)
  .filter(item => matches(item.name, item.description)
    && (mcpTab.value !== 'mine' || item.owned) && (mcpTab.value !== 'shared' || !item.owned)))
const connectorId = ref<string>()
const connector = computed(() => visibleConnectors.value.find(item => item.id === connectorId.value))
const tools = computed(() => connectorToolSection(connector.value?.tools ?? []))
watch([() => platform.currentUser.id, () => route.name], () => { connectorId.value = undefined })
watch(connector, current => { if (!current) connectorId.value = undefined })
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
  <AssetCatalog v-model:search="search" :type="title" :discover="discover" :search-label="`搜索${title}`" :count="isWorkbench ? visibleWorkbenches.length : visibleConnectors.length">
    <template v-if="mcpOnly" #actions>
      <el-button type="primary" :icon="Plus" @click="importingMcp = true">导入 MCP 服务</el-button>
    </template>
    <template #default="{ paging }">
      <div v-if="isWorkbench && visibleWorkbenches.length" :ref="paging.bind" class="page-body asset-grid list-scroll">
        <AssistantCard v-for="item in paging.slice(visibleWorkbenches)" :key="item.id" compact :name="item.name" :description="item.description"
          :detail="item.canOpen && item.entryEnabled ? { name: 'workbench', params: { id: item.id } } : undefined"
          kind="工作台" :status="item.canOpen ? undefined : '审核中'"
          :current-version="management.portalCardVersion(item)" :grant="item.canOpen ? organizationUseGrant : undefined">
          <template v-if="item.canOpen" #switch>
            <PortalEntrySwitch :enabled="item.entryEnabled" :label="`${item.name}入口`" @change="platform.setWorkbenchEntryEnabled(item.id, $event)" />
          </template>
        </AssistantCard>
      </div>
      <div v-else-if="!isWorkbench && visibleConnectors.length" :ref="paging.bind" class="page-body asset-grid list-scroll">
        <AssistantCard v-for="item in paging.slice(visibleConnectors)" :key="item.id" :compact="!mcpOnly" :opens-dialog="!mcpOnly"
          :name="item.name" :description="item.description"
          :detail="mcpOnly ? assetDetailLocation({ kind: 'connector', id: item.id }, route.query) : undefined"
          :kind="mcpOnly ? 'MCP' : '连接器'"
          :status="item.unavailableReason ? resourceCardStatus(access.connectorConnections(item.id)[0]?.status) : undefined"
          :current-version="mcpOnly ? undefined : management.portalCardVersion(item)"
          :metadata="mcpOnly ? `${item.tools.length} 个工具` : undefined"
          :grant="item.grant" :authorized-count="portalAuthorizedCount(item.authorizedCount)"
          :unavailable-reason="item.unavailableReason" @open="connectorId = item.id">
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
  <AssetDialog v-if="!isWorkbench && !mcpOnly" :model-value="!!connector" type="连接器" :title="connector?.name ?? '连接器'"
    :context="connector?.categoryLabel" :description="connector?.description" @update:model-value="value => { if (!value) connectorId = undefined }">
    <el-alert v-if="connector?.unavailableReason" :title="connector.unavailableReason" type="warning" :closable="false" />
    <DetailBlock :section="tools" />
    <template #footer>
      <el-button @click="connectorId = undefined">关闭</el-button>
      <RouterLink v-if="connector" class="el-button" :to="assetDetailLocation({ kind: 'connector', id: connector.id }, route.query)">接入详情</RouterLink>
    </template>
  </AssetDialog>
</template>
