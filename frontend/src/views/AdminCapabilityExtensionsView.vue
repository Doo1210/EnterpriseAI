<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Search } from 'lucide-vue-next'
import { adminEnabledStatus, adminEnabledStatusOptions } from '@/adminCatalogs'
import { useAdminListQuery } from '@/adminListQuery'
import { capabilityExtensionCatalog } from '@/assetAccess'
import AdminResourceCard from '@/components/AdminResourceCard.vue'
import FilterTabs from '@/components/FilterTabs.vue'
import PageHeader from '@/components/PageHeader.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import { capabilityExtensionIcons } from '@/resourceNavigation'
import { usePlatformStore } from '@/stores/platform'

const { field } = useAdminListQuery()
const status = field('status')
const query = field('q')
const platform = usePlatformStore()
const permissionId = ref('')
const permissionOpen = ref(false)
const extensions = capabilityExtensionCatalog.map(item => ({ ...item, status: adminEnabledStatus(item.defaultEnabled) }))
const filtered = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  return extensions.filter(item => `${item.name} ${item.description}`.toLowerCase().includes(keyword)
    && (!status.value || item.status === status.value))
})

function openPermissions(id: string) {
  if (!platform.canDistributeResource(id)) return
  permissionId.value = id
  permissionOpen.value = true
}

watch(() => platform.currentUser.id, () => { permissionOpen.value = false })
</script>

<template>
  <section class="page-surface page-with-control-inset list-page" aria-label="能力扩展">
    <PageHeader title="能力扩展">
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar">
        <FilterTabs v-model="status" label="默认启停状态" :options="adminEnabledStatusOptions" />
        <el-input v-model="query" class="filter-field admin-list-search" :prefix-icon="Search" aria-label="搜索能力扩展" placeholder="搜索能力扩展" clearable />
      </div>
    </PageHeader>
    <div class="page-body list-column">
      <div v-if="filtered.length" class="admin-resource-grid list-scroll" aria-label="能力扩展目录">
        <AdminResourceCard v-for="item in filtered" :key="item.id" :name="item.name" :status="item.defaultEnabled ? '默认启用' : '默认停用'"
          :description="item.description" :icon="capabilityExtensionIcons.get(item.id)">
          <template v-if="platform.canDistributeResource(item.id)" #actions>
            <el-button size="small" @click="openPermissions(item.id)">分配权限</el-button>
          </template>
        </AdminResourceCard>
      </div>
      <el-empty v-else class="list-scroll" description="暂无符合条件的能力扩展" :image-size="80" />
    </div>
    <ResourcePermissionDialog v-model:open="permissionOpen" :resource-id="permissionId" via="admin" />
  </section>
</template>
