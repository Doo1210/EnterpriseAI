<script setup lang="ts">
import { useListPaging } from '@/useListPaging'
import ListPagination from '@/components/ListPagination.vue'
import { computed, ref, watch } from 'vue'
import { ElDescriptions, ElDescriptionsItem, ElDialog, ElMessage } from 'element-plus'
import { Search } from 'lucide-vue-next'
import { adminCardStatus } from '@/adminCatalogs'
import { useAdminListQuery } from '@/adminListQuery'
import AdminBundleSource from '@/components/AdminBundleSource.vue'
import AdminCapabilityCardActions from '@/components/AdminCapabilityCardActions.vue'
import AssistantCard from '@/components/AssistantCard.vue'
import PageHeader from '@/components/PageHeader.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'
import { useResourceManagementStore } from '@/stores/resourceManagement'

const { field } = useAdminListQuery()
const query = field('q')
const authorization = field('authorization')
const viewedId = field('detail')
const platform = usePlatformStore()
const organization = useOrganizationAdminStore()
const management = useResourceManagementStore()
const knowledgeLocation = { name: 'admin-knowledge' }
const canManageKnowledge = computed(() => organization.canVisitAdmin(knowledgeLocation.name))
const permissionId = ref('')
const permissionOpen = ref(false)
const viewed = computed(() => platform.installedExtensions.find(item => item.id === viewedId.value))
const viewedBundle = computed(() => viewed.value ? management.sourceBundleFor(viewed.value.id) : undefined)
const imported = computed(() => viewed.value && 'deployment' in viewed.value ? viewed.value : undefined)
const blockers = computed(() => viewed.value ? platform.organizationResourceIssues(viewed.value.id) : [])
const enableBlockers = computed(() => imported.value ? platform.organizationResourceIssues(imported.value.id, 'enable') : [])
const optionalIssues = computed(() => imported.value ? platform.optionalDeploymentIssues(imported.value.id) : [])
const filtered = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  return platform.installedExtensions.map(item => ({ ...item, bundle: management.sourceBundleFor(item.id) }))
    .filter(item => [item.name, item.description, item.bundle?.name, item.bundle?.id].some(value => value?.toLowerCase().includes(keyword)))
    .map(item => ({ ...item, authorization: item.bundle ? management.bundleAuthorization(item.id, item.bundle) : undefined }))
})

function openPermissions(id: string) {
  if (!platform.canDistributeResource(id) || !platform.installedExtensions.some(item => item.id === id)) return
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

function toggle() {
  if (!imported.value) return
  if (!platform.setImportedResourceEnabled(imported.value.id, !imported.value.enabled)) {
    ElMessage.error(enableBlockers.value.join('；') || '无法更新能力扩展状态。')
  }
}

watch(() => platform.currentUser.id, () => {
  permissionOpen.value = false
  if (viewedId.value) viewedId.value = ''
})
watch(authorization, id => {
  permissionOpen.value = false
  if (id) openPermissions(id)
}, { immediate: true })

const paging = useListPaging({
  directory: 'AdminCapabilityExtensions', total: () => filtered.value.length,
  filters: () => [query.value],
})
</script>

<template>
  <section class="page-surface page-with-control-inset list-page" aria-label="能力扩展">
    <PageHeader title="能力扩展">
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar admin-resource-toolbar">
        <el-input v-model="query" class="filter-field admin-list-search" :prefix-icon="Search" aria-label="搜索能力扩展" placeholder="搜索能力扩展" clearable />
        <span class="admin-list-count" role="status">{{ filtered.length }} 项能力扩展</span>
      </div>
    </PageHeader>
    <div class="page-body list-column">
      <div v-if="filtered.length" :ref="paging.bind" class="admin-resource-grid list-scroll" aria-label="能力扩展目录">
        <AssistantCard v-for="item in paging.slice(filtered)" :key="item.id" compact :name="item.name" :description="item.description"
          :detail="item.id === 'knowledge' && canManageKnowledge ? knowledgeLocation : undefined"
          :opens-dialog="item.id !== 'knowledge' || !canManageKnowledge"
          kind="能力扩展" :status="adminCardStatus('enabled' in item && !item.enabled ? '已停用' : undefined, item.authorization?.pendingMemberIds.length)"
          :bundle="item.bundle" :authorized-count="platform.capabilityMemberIds(item.id).length"
          :unavailable-reason="platform.organizationResourceIssues(item.id).join('；') || undefined" @open="viewedId = item.id">
          <template v-if="item.bundle && organization.canVisitAdmin('admin-plugins')" #more>
            <el-dropdown-item @click="$router.push({ name: 'admin-plugins', params: { id: item.bundle.id } })">查看插件来源</el-dropdown-item>
          </template>
          <template #actions>
            <AdminCapabilityCardActions :id="item.id" :name="item.name" :bundle="item.bundle"
              :pending-member-ids="item.authorization?.pendingMemberIds" :can-authorize="platform.canDistributeResource(item.id)"
              @authorize="openPermissions(item.id)" @view="viewedId = item.id" />
          </template>
        </AssistantCard>
      </div>
      <el-empty v-else class="list-scroll" description="暂无符合条件的能力扩展" :image-size="80" />
      <ListPagination :paging="paging" />
    </div>
    <ResourcePermissionDialog :open="permissionOpen" :resource-id="permissionId" via="admin" @update:open="updatePermissionOpen" />
    <ElDialog :model-value="!!viewed" :title="viewed?.name ?? '能力扩展'" width="min(560px, calc(100vw - 24px))"
      class="organization-dialog" align-center append-to-body
      @update:model-value="(value: boolean) => { if (!value) viewedId = '' }">
      <el-descriptions v-if="viewed" :column="1" border>
        <el-descriptions-item label="用途">{{ viewed.description }}</el-descriptions-item>
        <el-descriptions-item v-if="imported" label="状态">{{ imported.enabled ? '已启用' : '已停用' }}</el-descriptions-item>
        <el-descriptions-item v-else label="默认状态">{{ viewed.defaultEnabled ? '默认启用' : '默认停用' }}</el-descriptions-item>
        <el-descriptions-item v-if="viewedBundle" label="来源 Bundle"><AdminBundleSource :bundle="viewedBundle" /></el-descriptions-item>
        <el-descriptions-item label="已授权人数">{{ platform.capabilityMemberIds(viewed.id).length }} 人</el-descriptions-item>
      </el-descriptions>
      <p v-if="viewed && platform.needsAuthorizationUpgrade(viewed.id)" role="status">请先在卡片上升级授权版本，再管理授权范围。</p>
      <p v-if="blockers.length" role="status">{{ blockers.join('；') }}</p>
      <p v-if="optionalIssues.length" class="muted">可选依赖：{{ optionalIssues.join('；') }}</p>
      <template v-if="viewed && (platform.canDistributeResource(viewed.id) || (viewed.id === 'knowledge' && canManageKnowledge))" #footer>
        <el-button v-if="platform.canDistributeResource(viewed.id) && !platform.needsAuthorizationUpgrade(viewed.id)" type="primary" @click="openPermissions(viewed.id); viewedId = ''">管理授权</el-button>
        <RouterLink v-if="viewed.id === 'knowledge' && canManageKnowledge" :to="knowledgeLocation" class="el-button">管理知识</RouterLink>
        <el-button v-if="imported && platform.currentUser.role === 'admin'" :disabled="!imported.enabled && enableBlockers.length > 0"
          @click="toggle">{{ imported.enabled ? '停用' : '启用' }}</el-button>
      </template>
    </ElDialog>
  </section>
</template>
