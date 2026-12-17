<script setup lang="ts">
import { useListPaging } from '@/useListPaging'
import ListPagination from '@/components/ListPagination.vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { packageOrigin } from '@/assetImportDetail'
import { libraryCardStatus } from '@/resourceCard'
import { Plus, Search } from 'lucide-vue-next'
import KnowledgeLibraryEditor from '@/components/KnowledgeLibraryEditor.vue'
import DeleteByNameDialog, { type DeleteTarget } from '@/components/DeleteByNameDialog.vue'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import AdminCapabilityMenu from '@/components/AdminCapabilityMenu.vue'
import AssistantCard from '@/components/AssistantCard.vue'
import PageHeader from '@/components/PageHeader.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import AssetDetailPage from '@/components/asset-details/AssetDetailPage.vue'
import { resourceUnavailableReason } from '@/resourceAvailability'
import { useAdminListQuery } from '@/adminListQuery'
import { knowledgeDocumentsFor, ownedResourceSections } from '@/assetDetailContent'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore, type Resource } from '@/stores/platform'

const route = useRoute()
const router = useRouter()
const platform = usePlatformStore()
const organization = useOrganizationAdminStore()
const { field } = useAdminListQuery()
const query = field('q')
const listLocation = computed(() => ({ name: 'admin-knowledge', params: { id: '' }, query: { q: query.value || undefined } }))
const origin = computed(() => organization.isAdmin
  ? packageOrigin(router, route.query.returnTo, platform.businessAssetImports, 'knowledge', route.params.id) : undefined)
const libraries = computed(() => platform.resources.filter(item => item.type === '知识' && item.scope === 'organization'))
const selected = computed(() => libraries.value.find(item => item.id === route.params.id))
const visible = computed(() => {
  const term = query.value.trim().toLocaleLowerCase()
  return libraries.value.filter(item => [item.name, item.description].some(value => value.toLocaleLowerCase().includes(term)))
})
const canConfigure = computed(() => organization.canVisitAdmin('admin-knowledge'))
const canRead = computed(() => !!selected.value && canConfigure.value)
const sections = computed(() => selected.value && canRead.value ? ownedResourceSections({ ...selected.value, kind: 'resource' }) : [])
const facts = computed(() => {
  const library = selected.value
  if (!library || !canRead.value) return []
  return [
    { label: '类型', value: '知识' },
    { label: '归属', value: '企业组织' },
    { label: '文档数', value: knowledgeDocumentsFor(library).length + ' 份' },
    { label: '已授权人数', value: platform.capabilityMemberIds(library.id, library.allowedUserIds).length + ' 人' },
  ]
})
const editorOpen = ref(false)
const editingId = ref<string>()
const permissionOpen = ref(false)
const permissionId = ref('')
const deletingLibrary = ref<DeleteTarget>()
watch(() => platform.currentUser.id, () => { editorOpen.value = false; permissionOpen.value = false })
watch([() => platform.currentUser.id, () => route.params.id], () => { deletingLibrary.value = undefined })

function detailLocation(id: string) {
  const query = origin.value && id === route.params.id ? route.query : listLocation.value.query
  return { name: 'admin-knowledge', params: { id }, query }
}

function openEditor(item?: Resource) {
  editingId.value = item?.id
  editorOpen.value = true
}

function openPermissions(id: string) {
  if (!platform.canDistributeResource(id)) return
  permissionId.value = id
  permissionOpen.value = true
}

const paging = useListPaging({
  directory: 'AdminKnowledge', total: () => visible.value.length,
  filters: () => [query.value],
})
</script>

<template>
  <AssetDetailPage v-if="route.params.id" :key="String(route.params.id)" :title="selected?.name ?? '知识'"
    :parent="origin ?? { label: '知识', to: listLocation }" directory="知识" :description="selected?.description"
    :can-edit="canConfigure" :sections="sections" :facts="facts" :notice="resourceUnavailableReason(selected)"
    :references="selected && canRead ? organization.organizationAssistantReferences(selected.id) : []"
    :unavailable="!selected ? '知识库不存在' : !canRead ? '当前账号无权查阅此知识库的资料' : undefined">
    <template v-if="selected && platform.canDistributeResource(selected.id)" #actions>
      <el-button v-if="canConfigure" type="primary" @click="openEditor(selected)">配置知识库</el-button>
      <el-button @click="openPermissions(selected.id)">管理授权</el-button>
    </template>
  </AssetDetailPage>
  <section v-else class="page-surface page-with-control-inset list-page" aria-label="知识">
    <PageHeader title="知识">
      <template v-if="organization.isAdmin" #actions>
        <el-button type="primary" :icon="Plus" @click="openEditor()">新建知识库</el-button>
      </template>
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar admin-resource-toolbar">
        <el-input v-model="query" :prefix-icon="Search" class="filter-field admin-list-search" aria-label="搜索知识库" placeholder="搜索知识库" clearable />
        <span class="admin-list-count" role="status">{{ visible.length }} 项知识</span>
      </div>
    </PageHeader>

    <div class="page-body list-column">
      <div v-if="visible.length" :ref="paging.bind" class="admin-resource-grid list-scroll" aria-label="知识库目录">
        <AssistantCard v-for="item in paging.slice(visible)" :key="item.id" compact :name="item.name" :description="item.description"
          :detail="detailLocation(item.id)" kind="知识"
          :status="libraryCardStatus(item)"
          :metadata="`${knowledgeDocumentsFor(item).length} 份资料`" :authorized-count="platform.capabilityMemberIds(item.id, item.allowedUserIds).length">
          <template v-if="platform.canDistributeResource(item.id)" #actions>
            <AssistantCardAction kind="grant" text="管理授权" :name="item.name" @click="openPermissions(item.id)" />
            <AssistantCardAction v-if="canConfigure" kind="configure" text="配置知识库" label="配置知识库" secondary :name="item.name" @click="openEditor(item)" />
          </template>
          <template v-if="organization.isAdmin" #more>
            <AdminCapabilityMenu :id="item.id" :name="item.name" :manage="() => openPermissions(item.id)" @verify-name="deletingLibrary = $event" />
          </template>
        </AssistantCard>
      </div>
      <el-empty v-else description="没有符合条件的知识库" :image-size="80" />
      <ListPagination :paging="paging" />
    </div>
  </section>
  <KnowledgeLibraryEditor v-model="editorOpen" :resource-id="editingId" via="admin" @saved="id => router.push(detailLocation(id))" />
  <DeleteByNameDialog v-model="deletingLibrary" kind="知识库" enterprise :remove="(id, name) => platform.deleteKnowledgeLibrary(id, 'admin', name)" />
  <ResourcePermissionDialog v-if="permissionId" v-model:open="permissionOpen" :resource-id="permissionId" via="admin" />
</template>
