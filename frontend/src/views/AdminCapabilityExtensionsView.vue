<script setup lang="ts">
import { useListPaging } from '@/useListPaging'
import ListPagination from '@/components/ListPagination.vue'
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { useRouter } from 'vue-router'
import { Search } from 'lucide-vue-next'
import { adminCardStatus } from '@/adminCatalogs'
import { useAdminListQuery } from '@/adminListQuery'
import AdminCapabilityMenu from '@/components/AdminCapabilityMenu.vue'
import AdminCapabilityCardActions from '@/components/AdminCapabilityCardActions.vue'
import AssistantCard from '@/components/AssistantCard.vue'
import PageHeader from '@/components/PageHeader.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'
import { useResourceManagementStore } from '@/stores/resourceManagement'

const props = defineProps<{ session?: boolean }>()
const title = computed(() => props.session ? '会话扩展' : '能力扩展')
const { field } = useAdminListQuery()
const query = field('q')
const authorization = field('authorization')
const legacyDetail = field('detail')
const router = useRouter()
const platform = usePlatformStore()
const organization = useOrganizationAdminStore()
const management = useResourceManagementStore()
const directoryPaths = computed(() => new Map(organization.accessibleDirectories.map(item => [item.extensionId, item.path])))
const items = computed(() => props.session ? platform.sessionExtensions : platform.installedExtensions)
const permissionId = ref('')
const permissionOpen = ref(false)
const filtered = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  return items.value.map(item => ({ ...item, bundle: management.sourceBundleFor(item.id) }))
    .filter(item => [item.name, item.description, item.bundle?.name, item.bundle?.id].some(value => value?.toLowerCase().includes(keyword)))
    .map(item => ({ ...item, authorization: item.bundle ? management.bundleAuthorization(item.id, item.bundle) : undefined }))
})

function openPermissions(id: string) {
  if (!platform.canDistributeResource(id) || !items.value.some(item => item.id === id)) return
  if (platform.needsAuthorizationUpgrade(id)) {
    ElMessage.warning('请先升级授权版本，再管理授权范围。')
    return
  }
  permissionId.value = id
  permissionOpen.value = true
}

function updatePermissionOpen(open: boolean) {
  permissionOpen.value = open
  if (!open && authorization.value) authorization.value = ''
}

watch(legacyDetail, id => {
  if (!id) return
  const item = items.value.find(extension => extension.id === id)
  void router.replace({ query: { q: item?.name || query.value || undefined } })
}, { immediate: true })
watch(() => platform.currentUser.id, () => { permissionOpen.value = false })
watch(authorization, id => {
  permissionOpen.value = false
  if (id) openPermissions(id)
}, { immediate: true })

const paging = useListPaging({
  directory: () => 'admin:' + title.value, total: () => filtered.value.length,
  filters: () => [query.value],
})
</script>

<template>
  <section class="page-surface page-with-control-inset list-page" :aria-label="title">
    <PageHeader :title="title">
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar admin-resource-toolbar">
        <el-input v-model="query" class="filter-field admin-list-search" :prefix-icon="Search" :aria-label="'搜索' + title" :placeholder="'搜索' + title" clearable />
        <span class="admin-list-count" role="status">{{ filtered.length }} 项{{ title }}</span>
      </div>
    </PageHeader>
    <div class="page-body list-column">
      <div v-if="filtered.length" :ref="paging.bind" class="admin-resource-grid list-scroll" :aria-label="title + '目录'">
        <AssistantCard v-for="item in paging.slice(filtered)" :key="item.id" compact :name="item.name" :description="item.description"
          :detail="directoryPaths.get(item.id)"
          :kind="title" :status="adminCardStatus('enabled' in item && !item.enabled ? '已停用' : undefined, item.authorization?.pendingMemberIds.length)"
          :bundle="item.bundle" :authorized-count="platform.bundleAuthorizedMemberIds(item.id).length"
          :unavailable-reason="platform.organizationResourceIssues(item.id).join('；') || undefined">
          <template v-if="organization.isAdmin" #more>
            <AdminCapabilityMenu application :id="item.id" :name="item.name" :manage="() => openPermissions(item.id)" />
          </template>
          <template #actions>
            <AdminCapabilityCardActions :id="item.id" :name="item.name" :bundle="item.bundle"
              :pending-member-ids="item.authorization?.pendingMemberIds" @authorize="openPermissions(item.id)" />
          </template>
        </AssistantCard>
      </div>
      <el-empty v-else class="list-scroll" :description="'暂无符合条件的' + title" :image-size="80" />
      <ListPagination :paging="paging" />
    </div>
    <ResourcePermissionDialog :open="permissionOpen" :resource-id="permissionId" via="admin" @update:open="updatePermissionOpen" />
  </section>
</template>
