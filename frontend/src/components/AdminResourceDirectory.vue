<script setup lang="ts">
import { computed } from 'vue'
import { ElPagination } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import AdminResourceCard from '@/components/AdminResourceCard.vue'
import { adminCapabilityLink, adminCardStatus, resourceLifecycle } from '@/adminCatalogs'
import { resourceCardVersion } from '@/resourceCard'
import { resourceTypeItems } from '@/resourceNavigation'
import type { AdminCapability } from '@/stores/organizationAdmin'

const props = defineProps<{ resources: AdminCapability[] }>()
const icons = new Map<AdminCapability['type'], typeof resourceTypeItems[number]['icon']>(resourceTypeItems.map(item => [item.type, item.icon]))
const route = useRoute()
const router = useRouter()
const pageSize = 20
const page = computed(() => Math.min(Math.max(1, Math.trunc(Number(route.query.page)) || 1), Math.max(1, Math.ceil(props.resources.length / pageSize))))
const pageResources = computed(() => props.resources.slice((page.value - 1) * pageSize, page.value * pageSize))

function detail(resource: AdminCapability) {
  return { ...adminCapabilityLink(resource), query: { ...route.query, tab: undefined } }
}

function setPage(value: number) {
  void router.replace({ query: { ...route.query, page: value > 1 ? value : undefined } })
}
</script>

<template>
  <div class="resource-directory list-column">
    <div v-if="props.resources.length" class="admin-resource-grid list-scroll" aria-label="组织资源目录">
      <AdminResourceCard v-for="resource in pageResources" :key="resource.id" :name="resource.name" :icon="icons.get(resource.type)"
        :current-version="resourceCardVersion(resource)" :authorized-count="resource.memberIds.length"
        :status="adminCardStatus(resourceLifecycle(resource))" :description="resource.description" :detail="detail(resource)">
        <template #subtitle><small class="muted">{{ resource.type }}</small></template>
        <dl v-if="resource.availableVersions.length && !resource.ready" class="resource-card-facts">
          <div><dt>接入状态</dt><dd class="resource-issue">未就绪</dd></div>
        </dl>
        <template #actions>
          <RouterLink :to="detail(resource)" class="el-button el-button--primary is-link" :aria-label="`查看${resource.name}详情`">查看详情</RouterLink>
        </template>
      </AdminResourceCard>
    </div>
    <el-empty v-else description="没有符合条件的资源" :image-size="72" />
    <ElPagination v-if="props.resources.length > pageSize" class="admin-pagination" :current-page="page" :page-size="pageSize" :total="props.resources.length"
      layout="total, prev, pager, next" @update:current-page="setPage" />
  </div>
</template>

<style scoped>
.resource-directory { container-type: inline-size; }
.resource-issue { color: #805000; }
</style>
