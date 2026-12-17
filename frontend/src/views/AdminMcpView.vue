<script setup lang="ts">
import { useListPaging } from '@/useListPaging'
import ListPagination from '@/components/ListPagination.vue'
import { computed, ref, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { packageOrigin, packageSource } from '@/assetImportDetail'
import { connectionCredentialLabel } from '@/adminDependencies'
import { mcpTransportLabels } from '@/mcpConnection'
import { Plus, Search } from 'lucide-vue-next'
import AdminConnectorDialog from '@/components/AdminConnectorDialog.vue'
import McpImportDialog from '@/components/McpImportDialog.vue'
import AdminCapabilityMenu from '@/components/AdminCapabilityMenu.vue'
import AssistantCard from '@/components/AssistantCard.vue'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import PageHeader from '@/components/PageHeader.vue'
import AssetDetailPage from '@/components/asset-details/AssetDetailPage.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import { adminCardStatus, adminConnectionLocation } from '@/adminCatalogs'
import { useAdminListQuery } from '@/adminListQuery'
import { connectorDetailSections, connectorIdentityFacts } from '@/assetDetailContent'
import { mcpDescription, useAssetAccessStore } from '@/stores/assetAccess'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'

const platform = usePlatformStore()
const access = useAssetAccessStore()
const admin = useOrganizationAdminStore()
const canConfigure = computed(() => admin.canVisitAdmin('admin-mcp'))
const { field } = useAdminListQuery()
const query = field('q')
const route = useRoute()
const router = useRouter()
const permissionId = ref<string>()
const permissionOpen = ref(false)
const creating = ref(false)
const editorOpen = ref(false)
const editingId = ref<string>()
const editing = computed(() => platform.organizationConnections.find(item => item.type === 'MCP' && item.id === editingId.value))
const instances = computed(() => platform.portalConnectors.filter(item => item.type === 'MCP' && !item.personal).map(item => {
  const connection = platform.organizationConnections.find(connection => connection.id === item.id)
  return {
    ...item, connection, description: mcpDescription(item),
    status: connection?.status,
    reason: connection?.status === '异常' ? connection.lastError : undefined,
    tools: access.connectorTools(item.id, 'admin'),
  }
}))
const visible = computed(() => {
  const term = query.value.trim().toLocaleLowerCase()
  return instances.value.filter(item => [item.name, item.description].some(value => value.toLocaleLowerCase().includes(term)))
})
const selected = computed(() => instances.value.find(item => item.id === route.query.inspect))
const parent = computed(() => {
  const origin = admin.isAdmin && packageOrigin(router, route.query.returnTo, platform.businessAssetImports, 'mcps', selected.value?.id)
  return origin || { label: 'MCP', to: { name: 'admin-mcp', query: { q: query.value || undefined } } }
})
const sections = computed(() => selected.value ? connectorDetailSections({
  category: 'MCP', connection: selected.value.connection, tools: selected.value.tools,
}) : [])
const facts = computed(() => {
  const connection = selected.value?.connection
  if (!connection) return []
  return [
    ...connectorIdentityFacts(connection),
    { label: '连接方式', value: mcpTransportLabels[connection.mcpConfig?.transport ?? 'http'] },
    { label: '连接状态', value: connection.status },
    { label: '凭据', value: connectionCredentialLabel(connection) },
    { label: '已授权人数', value: platform.capabilityMemberIds(connection.id).length + ' 人' },
  ]
})

function detailLocation(id: string) {
  return { name: 'admin-mcp', query: { inspect: id, q: query.value || undefined } }
}

watch(() => platform.currentUser.id, () => {
  editorOpen.value = false
  permissionOpen.value = false
  permissionId.value = undefined
})

watch(() => route.query.configure, async id => {
  if (typeof id !== 'string' || !canConfigure.value) return
  editingId.value = id
  await nextTick()
  if (editing.value) editorOpen.value = true
}, { immediate: true })

function returnToPackage(id?: string) {
  if (!admin.isAdmin || !id) return
  const source = packageSource(route.query.returnTo, platform.businessAssetImports, 'mcps', id)
  if (source) void router.replace(source.path)
}

function openPermissions(id: string) {
  if (!platform.canManageMcpServiceGrants(id)) return
  permissionId.value = id
  permissionOpen.value = true
}

const paging = useListPaging({
  directory: 'AdminMcp', total: () => visible.value.length,
  filters: () => [query.value],
})
</script>

<template>
  <AssetDetailPage v-if="selected" :key="selected.id" :title="selected.name" :parent="parent" directory="MCP"
    :description="selected.description" :sections="sections" :facts="facts" :notice="selected.reason"
    :references="admin.organizationAssistantReferences(selected.id, true)">
    <template #actions>
      <el-button v-if="canConfigure" type="primary" @click="editingId = selected.id; editorOpen = true">配置 MCP 服务</el-button>
      <RouterLink v-if="admin.canVisitAdmin('admin-connectors')" :to="adminConnectionLocation(selected)" class="el-button">查看连接器</RouterLink>
    </template>
  </AssetDetailPage>
  <section v-else class="page-surface page-with-control-inset list-page" aria-label="MCP">
    <PageHeader title="MCP">
      <template v-if="admin.isAdmin" #actions>
        <el-button type="primary" :icon="Plus" @click="creating = true">导入 MCP 服务</el-button>
      </template>
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar admin-resource-toolbar">
        <el-input v-model="query" :prefix-icon="Search" class="filter-field admin-list-search" aria-label="搜索 MCP" placeholder="搜索 MCP" clearable />
        <span class="admin-list-count" role="status">{{ visible.length }} 项 MCP</span>
      </div>
    </PageHeader>
    <div class="page-body list-column">
      <div v-if="visible.length" :ref="paging.bind" class="admin-resource-grid list-scroll" aria-label="MCP 实例">
        <AssistantCard v-for="item in paging.slice(visible)" :key="item.id" compact :detail="detailLocation(item.id)" :name="item.name" :description="item.description"
          kind="MCP" :status="adminCardStatus(item.status)"
          :unavailable-reason="item.reason"
          :metadata="`${item.tools.length} 个工具`" :authorized-count="platform.capabilityMemberIds(item.id).length">
          <template v-if="admin.isAdmin" #more>
            <AdminCapabilityMenu :id="item.id" :name="item.name" :manage="() => openPermissions(item.id)" />
          </template>
          <template #actions>
            <AssistantCardAction v-if="platform.canManageMcpServiceGrants(item.id)" kind="grant" text="管理授权"
              :name="item.name" @click="openPermissions(item.id)" />
            <AssistantCardAction v-if="canConfigure && item.status" kind="configure" text="配置" label="配置 MCP"
              :name="item.name" secondary :to="detailLocation(item.id)" />
          </template>
        </AssistantCard>
      </div>
      <el-empty v-else description="没有符合条件的 MCP 实例" :image-size="80" />
      <ListPagination :paging="paging" />
    </div>
  </section>
  <AdminConnectorDialog v-if="canConfigure" v-model="editorOpen" :connection="editing"
    @update:model-value="value => { if (!value && route.query.configure) returnToPackage(editingId) }" />
  <McpImportDialog v-if="admin.isAdmin" v-model="creating" scope="organization" @saved="name => query = name.replace(/（演示）$/, '')" />
  <ResourcePermissionDialog v-if="permissionId" v-model:open="permissionOpen" :resource-id="permissionId" via="admin-mcp" />
</template>
