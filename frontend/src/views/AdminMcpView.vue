<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElDialog } from 'element-plus'
import { Plug, Plus, Search } from 'lucide-vue-next'
import McpImportDialog from '@/components/McpImportDialog.vue'
import AssistantCard from '@/components/AssistantCard.vue'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import PageHeader from '@/components/PageHeader.vue'
import DetailBlock from '@/components/asset-details/DetailBlock.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import { adminConnectionLocation } from '@/adminCatalogs'
import { useAdminListQuery } from '@/adminListQuery'
import { connectorToolSection } from '@/assetDetailContent'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'

const platform = usePlatformStore()
const access = useAssetAccessStore()
const admin = useOrganizationAdminStore()
const { field } = useAdminListQuery()
const query = field('q')
const selectedId = ref<string>()
const permissionId = ref<string>()
const permissionOpen = ref(false)
const creating = ref(false)
const instances = computed(() => platform.portalConnectors.filter(item => item.type === 'MCP' && !item.personal).map(item => ({ ...item,
  status: platform.organizationConnections.find(connection => connection.id === item.id)?.status,
  tools: access.connectorTools(item.id, 'admin'),
})))
const visible = computed(() => {
  const term = query.value.trim().toLocaleLowerCase()
  return instances.value.filter(item => [item.name, item.description].some(value => value.toLocaleLowerCase().includes(term)))
})
const selected = computed(() => instances.value.find(item => item.id === selectedId.value))

watch(() => platform.currentUser.id, () => {
  selectedId.value = undefined
  permissionOpen.value = false
  permissionId.value = undefined
})

function openPermissions(id: string) {
  if (!platform.canDistributeResource(id)) return
  permissionId.value = id
  permissionOpen.value = true
}
</script>

<template>
  <section class="page-surface page-with-control-inset list-page" aria-label="MCP">
    <PageHeader title="MCP">
      <template v-if="admin.canManagePlatform" #actions>
        <el-button type="primary" :icon="Plus" @click="creating = true">导入 MCP 服务</el-button>
      </template>
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar">
        <el-input v-model="query" :prefix-icon="Search" class="filter-field admin-list-search" aria-label="搜索 MCP" placeholder="搜索 MCP" clearable />
      </div>
    </PageHeader>
    <div class="page-body list-column">
      <div v-if="visible.length" class="admin-resource-grid list-scroll" aria-label="MCP 实例">
        <AssistantCard v-for="item in visible" :key="item.id" compact opens-dialog :name="item.name" :description="item.description"
          :icon-component="Plug" :metadata="`${item.tools.length} 个工具`" authorization-on-right :authorized-count="platform.capabilityMemberIds(item.id).length"
          @open="selectedId = item.id">
          <template v-if="item.status && item.status !== '正常'" #subtitle><small class="muted">{{ item.status }}</small></template>
          <template #actions>
            <AssistantCardAction kind="view" text="查看" label="查看 MCP" :name="item.name" @click="selectedId = item.id" />
            <AssistantCardAction v-if="platform.canDistributeResource(item.id)" kind="grant" text="授权" :name="item.name" @click="openPermissions(item.id)" />
          </template>
        </AssistantCard>
      </div>
      <el-empty v-else description="没有符合条件的 MCP 实例" :image-size="80" />
    </div>
    <McpImportDialog v-if="admin.canManagePlatform" v-model="creating" scope="organization" @saved="name => query = name.replace(/（演示）$/, '')" />
    <ResourcePermissionDialog v-if="permissionId" v-model:open="permissionOpen" :resource-id="permissionId" via="admin" />
    <el-dialog :model-value="!!selected" :title="selected?.name ?? 'MCP'" width="min(620px, calc(100vw - 24px))"
      align-center append-to-body class="organization-dialog" @update:model-value="value => { if (!value) selectedId = undefined }">
      <template v-if="selected">
        <p v-if="selected.description" class="muted">{{ selected.description }}</p>
        <DetailBlock :section="connectorToolSection(selected.tools)" />
      </template>
      <template v-if="selected" #footer>
        <RouterLink :to="adminConnectionLocation(selected)" class="el-button el-button--primary" @click="selectedId = undefined">查看连接器</RouterLink>
      </template>
    </el-dialog>
  </section>
</template>
