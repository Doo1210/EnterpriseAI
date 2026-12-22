<script setup lang="ts">
import { useListPaging } from '@/useListPaging'
import ListPagination from '@/components/ListPagination.vue'
import { computed, ref, watch } from 'vue'
import { useMcpDialog } from '@/useMcpDialog'
import { mcpImportLabel } from '@/mcpConnection'
import McpServiceDialog from '@/components/McpServiceDialog.vue'
import { Plus, Search } from 'lucide-vue-next'
import AdminCapabilityMenu from '@/components/AdminCapabilityMenu.vue'
import AssistantCard from '@/components/AssistantCard.vue'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import PageHeader from '@/components/PageHeader.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import { adminCardStatus } from '@/adminCatalogs'
import { useAdminListQuery } from '@/adminListQuery'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'

const platform = usePlatformStore()
const access = useAssetAccessStore()
const admin = useOrganizationAdminStore()
const canConfigure = computed(() => admin.canVisitAdmin('admin-mcp'))
const { field } = useAdminListQuery()
const query = field('q')
const permissionId = ref<string>()
const permissionOpen = ref(false)
const creating = ref(false)
const instances = computed(() => platform.portalConnectors.filter(item => item.type === 'MCP' && !item.personal).map(item => {
  const connection = platform.organizationConnections.find(connection => connection.id === item.id)
  return {
    ...item,
    status: connection?.status,
    importLabel: mcpImportLabel(connection),
    reason: connection?.status === '异常' ? connection.lastError : undefined,
    tools: access.connectorTools(item.id, 'admin'),
  }
}))
const visible = computed(() => {
  const term = query.value.trim().toLocaleLowerCase()
  return instances.value.filter(item => [item.name, item.description, item.importLabel].some(value => value.toLocaleLowerCase().includes(term)))
})
const { selected, editing, open, close } = useMcpDialog(instances, 'admin')

watch(() => platform.currentUser.id, () => {
  permissionOpen.value = false
  permissionId.value = undefined
})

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
  <section class="page-surface page-with-control-inset list-page" aria-label="MCP">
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
        <AssistantCard v-for="item in paging.slice(visible)" :key="item.id" compact opens-dialog @open="open(item.id)" :name="item.name" :description="item.description"
          kind="MCP" :status="adminCardStatus(item.status)"
          :unavailable-reason="item.reason"
          :metadata="access.mcpToolLabel(item.id, item.tools.length)" :authorized-count="platform.capabilityMemberIds(item.id).length">
          <template v-if="admin.isAdmin" #more>
            <AdminCapabilityMenu :id="item.id" :name="item.name" :manage="() => openPermissions(item.id)" />
          </template>
          <template #actions>
            <AssistantCardAction v-if="platform.canManageMcpServiceGrants(item.id)" kind="grant" text="管理授权"
              :name="item.name" @click="openPermissions(item.id)" />
            <AssistantCardAction v-if="canConfigure && item.status" kind="edit" text="编辑" label="编辑 MCP 服务"
              :name="item.name" secondary @click="open(item.id, true)" />
          </template>
        </AssistantCard>
      </div>
      <el-empty v-else description="没有符合条件的 MCP 实例" :image-size="80" />
      <ListPagination :paging="paging" />
    </div>
  </section>
  <McpServiceDialog v-if="selected && canConfigure" :key="[selected.id, editing].join(':')" :scope="editing ? 'organization' : 'readonly'"
    :service="selected" @close="close" />
  <McpServiceDialog v-if="creating && admin.isAdmin" scope="organization" @close="creating = false"
    @imported="name => query = name.replace(/（演示）$/, '')" />
  <ResourcePermissionDialog v-if="permissionId" v-model:open="permissionOpen" :resource-id="permissionId" via="admin-mcp" />
</template>
