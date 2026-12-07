<script setup lang="ts">
import { computed } from 'vue'
import { adminEnabledStatus, adminEnabledStatusOptions } from '@/adminCatalogs'
import { useAdminListQuery } from '@/adminListQuery'
import { capabilityExtensionCatalog } from '@/assetAccess'
import AdminResourceCard from '@/components/AdminResourceCard.vue'
import FilterTabs from '@/components/FilterTabs.vue'
import PageHeader from '@/components/PageHeader.vue'
import { capabilityExtensionIcons } from '@/resourceNavigation'

const { field } = useAdminListQuery()
const status = field('status')
const extensions = capabilityExtensionCatalog.map(item => ({ ...item, status: adminEnabledStatus(item.defaultEnabled) }))
const filtered = computed(() => extensions.filter(item => !status.value || item.status === status.value))
</script>

<template>
  <section class="page-surface page-with-control-inset list-page" aria-label="能力扩展">
    <PageHeader title="能力扩展">
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar">
        <FilterTabs v-model="status" label="启用状态" :options="adminEnabledStatusOptions" />
      </div>
    </PageHeader>
    <div v-if="filtered.length" class="page-body admin-resource-grid list-scroll" aria-label="能力扩展目录">
      <AdminResourceCard v-for="item in filtered" :key="item.id" :name="item.name" :status="item.status"
        :description="item.description" :icon="capabilityExtensionIcons.get(item.id)" />
    </div>
    <el-empty v-else class="page-body list-scroll" description="暂无符合条件的能力扩展" :image-size="80" />
  </section>
</template>
