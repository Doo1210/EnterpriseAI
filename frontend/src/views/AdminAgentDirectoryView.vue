<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { Search } from 'lucide-vue-next'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { useAdminListQuery } from '@/adminListQuery'
import { useListPaging } from '@/useListPaging'
import { usePlatformStore } from '@/stores/platform'
import { capabilityExtensionIcons } from '@/resourceNavigation'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import PageHeader from '@/components/PageHeader.vue'
import ListPagination from '@/components/ListPagination.vue'
import AdminCapabilityMenu from '@/components/AdminCapabilityMenu.vue'
import AssistantCard from '@/components/AssistantCard.vue'
import AssetDetailPage from '@/components/asset-details/AssetDetailPage.vue'

const route = useRoute()
const admin = useOrganizationAdminStore()
const platform = usePlatformStore()
const directory = computed(() => admin.accessibleDirectories.find(item => item.extensionId === route.params.directoryId))
const permissionId = ref('')
const permissionOpen = ref(false)
function openPermissions(id: string) {
  permissionId.value = id
  permissionOpen.value = true
}
const search = useAdminListQuery().field('q', '')
function items(query: string) {
  const id = directory.value?.extensionId
  return id === 'ontology' || id === 'workflow' ? platform.extensionDirectoryItems(id, query).map(item => ({ ...item, resourceId: id + ':' + item.id })) : []
}
const results = computed(() => items(search.value))
const selected = computed(() => items('').find(item => item.id === route.params.id))
const paging = useListPaging({
  directory: () => 'AdminDirectory-' + route.params.directoryId, routePage: true,
  total: () => results.value.length, filters: () => [search.value],
})
</script>

<template>
  <template v-if="directory">
    <AssetDetailPage v-if="route.params.id" :key="route.fullPath" :title="selected?.name ?? '资源详情'"
      :parent="{ label: directory.name, to: { path: directory.path, query: route.query } }"
      :directory="directory.name" :description="selected?.description" :facts="[]" :references="[]" directory-entry
      :sections="selected ? [...selected.overview, ...selected.sections] : []" :unavailable="selected ? undefined : '当前资源不可查看'" />
    <section v-else class="page-surface page-with-control-inset list-page" :aria-label="directory.name">
      <PageHeader :title="directory.name">
        <div class="page-toolbar page-tab-toolbar admin-list-toolbar">
          <el-input v-model="search" class="filter-field admin-list-search" :prefix-icon="Search" clearable
            :aria-label="'搜索' + directory.name" :placeholder="'搜索' + directory.name" />
          <span class="admin-list-count" role="status">{{ results.length }} 项{{ directory.name }}</span>
        </div>
      </PageHeader>
      <div v-if="results.length" :ref="paging.bind" class="page-body list-scroll admin-resource-grid">
        <AssistantCard v-for="item in paging.slice(results)" :key="item.id" compact :name="item.name" :description="item.description"
          :icon-component="capabilityExtensionIcons.get(directory.extensionId)" :metadata="item.summary"
          :status="platform.agentResourceSuspended(item.resourceId) ? '已停用' : undefined"
          :authorized-count="platform.bundleAuthorizedMemberIds(item.resourceId).length"
          :detail="{ name: 'admin-agent-directory', params: { directoryId: directory.extensionId, id: item.id }, query: route.query }">
          <template #actions>
            <AssistantCardAction kind="grant" text="管理授权" :name="item.name" @click="openPermissions(item.resourceId)" />
          </template>
          <template v-if="admin.isAdmin" #more>
            <AdminCapabilityMenu :id="item.resourceId" :name="item.name" :manage="() => openPermissions(item.resourceId)" />
          </template>
        </AssistantCard>
      </div>
      <el-empty v-else :description="search ? '没有符合搜索条件的资源' : '暂无' + directory.name + '资源'" :image-size="80" />
      <ListPagination :paging="paging" />
    </section>
    <ResourcePermissionDialog v-if="permissionId" v-model:open="permissionOpen" :resource-id="permissionId" via="admin" />
  </template>
</template>
