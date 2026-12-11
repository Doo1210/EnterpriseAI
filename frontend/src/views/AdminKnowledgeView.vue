<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { BookOpen, Plus, Search } from 'lucide-vue-next'
import AssetDialog from '@/components/AssetDialog.vue'
import AssistantCard from '@/components/AssistantCard.vue'
import PageHeader from '@/components/PageHeader.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import KnowledgeDetail from '@/components/asset-details/KnowledgeDetail.vue'
import { useAdminListQuery } from '@/adminListQuery'
import { knowledgeDocumentsFor, knowledgeIndexStatusFor as indexStatus, ownedResourceSections } from '@/assetDetailContent'
import { useOrganizationAdminStore, type KnowledgeLibraryDraft } from '@/stores/organizationAdmin'
import { usePlatformStore, type Resource } from '@/stores/platform'
import { useUnsavedChanges } from '@/useUnsavedChanges'

const route = useRoute()
const router = useRouter()
const platform = usePlatformStore()
const organization = useOrganizationAdminStore()
const { field } = useAdminListQuery()
const query = field('q')
const listLocation = computed(() => ({ name: 'admin-knowledge', params: { id: '' }, query: { q: query.value || undefined } }))
const libraries = computed(() => platform.resources.filter(item => item.type === '知识' && item.scope === 'organization'))
const selected = computed(() => libraries.value.find(item => item.id === route.params.id))
const visible = computed(() => {
  const term = query.value.trim().toLocaleLowerCase()
  return libraries.value.filter(item => [item.name, item.description].some(value => value.toLocaleLowerCase().includes(term)))
})
const canRead = computed(() => !!selected.value && (organization.isAdmin || (platform.canUseKnowledgeEngine()
  && platform.resourceAccess(selected.value.id).hasUsePermission)))
const sections = computed(() => selected.value && canRead.value ? ownedResourceSections({ ...selected.value, kind: 'resource' }) : [])
const editorOpen = ref(false)
const editingId = ref<string>()
const permissionOpen = ref(false)
const draft = ref<KnowledgeLibraryDraft>({ name: '', description: '', documents: [] })
const savedDraft = ref('')
const dirty = computed(() => editorOpen.value && JSON.stringify(draft.value) !== savedDraft.value)
const { beforeClose, confirmDiscard } = useUnsavedChanges(dirty)

watch(() => platform.currentUser.id, () => { editorOpen.value = false; permissionOpen.value = false })

function detailLocation(id: string) {
  return { ...listLocation.value, params: { id } }
}

function openEditor(item?: Resource) {
  editingId.value = item?.id
  draft.value = { name: item?.name ?? '', description: item?.description ?? '', documents: item
    ? knowledgeDocumentsFor(item).map(doc => ({ ...doc, paragraphs: doc.paragraphs?.map(part => ({ ...part })) })) : [] }
  savedDraft.value = JSON.stringify(draft.value)
  editorOpen.value = true
}

async function cancel() {
  if (await confirmDiscard()) editorOpen.value = false
}

function save() {
  const id = organization.saveKnowledgeLibrary(draft.value, editingId.value)
  if (!id) {
    ElMessage.error('保存失败，请核对知识库名称、资料标题与正文是否完整及有无重名。')
    return
  }
  editorOpen.value = false
  void router.push(detailLocation(id))
  ElMessage.success('知识库已保存')
}

async function toggle(item: Resource) {
  const enabled = item.status !== '可用'
  if (!enabled) {
    try {
      await ElMessageBox.confirm(`停用「${item.name}」后，助理将暂停使用该库，已有授权继续保留。`, '停用知识库', {
        type: 'warning', confirmButtonText: '停用', cancelButtonText: '取消',
      })
    } catch { return }
  }
  if (!organization.setKnowledgeLibraryEnabled(item.id, enabled)) ElMessage.error('无法更新状态，请核对索引和操作权限。')
}

function buildIndex(id: string) {
  if (organization.buildKnowledgeIndex(id)) ElMessage.success('模拟索引已就绪')
  else ElMessage.error('请先保存至少一份资料。')
}
</script>

<template>
  <section class="page-surface page-with-control-inset list-page" aria-label="知识">
    <PageHeader :title="selected?.name ?? '知识'" :parent="route.params.id ? { label: '知识', to: listLocation } : undefined">
      <template #actions>
        <template v-if="selected && organization.isAdmin">
          <el-button @click="openEditor(selected)">编辑知识库</el-button>
          <el-button :disabled="!knowledgeDocumentsFor(selected).length" @click="buildIndex(selected.id)">模拟建立索引</el-button>
          <el-button :disabled="selected.status !== '可用' && indexStatus(selected) === '待索引'" @click="toggle(selected)">
            {{ selected.status === '可用' ? '停用' : '启用' }}
          </el-button>
          <el-button type="primary" @click="permissionOpen = true">授权</el-button>
        </template>
        <el-button v-else-if="!route.params.id && organization.isAdmin" type="primary" :icon="Plus" @click="openEditor()">新建知识库</el-button>
      </template>
      <div v-if="!route.params.id" class="page-toolbar page-tab-toolbar admin-list-toolbar">
        <el-input v-model="query" :prefix-icon="Search" class="filter-field admin-list-search" aria-label="搜索知识库" placeholder="搜索知识库" clearable />
      </div>
    </PageHeader>

    <div v-if="selected" class="page-body list-scroll knowledge-library-detail">
      <div class="knowledge-library-status">
        <span>{{ selected.description }}</span>
        <el-tag type="info">{{ selected.status === '可用' ? '已启用' : selected.status }}</el-tag>
        <el-tag :type="indexStatus(selected) === '已就绪' ? 'success' : 'warning'">{{ indexStatus(selected) === '已就绪' ? '索引已就绪' : '待索引' }}</el-tag>
        <span>已授权 {{ platform.capabilityMemberIds(selected.id, selected.allowedUserIds).length }} 人</span>
      </div>
      <KnowledgeDetail v-if="canRead" :key="selected.id" :sections="sections" :description="selected.description" :discover="false" />
      <el-empty v-else description="当前账号无权查阅此知识库的资料" :image-size="80" />
    </div>
    <el-empty v-else-if="route.params.id" description="知识库不存在" :image-size="80" />
    <div v-else class="page-body list-column">
      <div v-if="visible.length" class="admin-resource-grid list-scroll" aria-label="知识库目录">
        <AssistantCard v-for="item in visible" :key="item.id" compact :name="item.name" :description="item.description"
          :detail="detailLocation(item.id)" :icon-component="BookOpen"
          :metadata="`${knowledgeDocumentsFor(item).length} 份资料`" authorization-on-right :authorized-count="platform.capabilityMemberIds(item.id, item.allowedUserIds).length">
          <template #subtitle><small class="muted">{{ item.status === '可用' ? '已启用' : item.status }} · {{ indexStatus(item) === '已就绪' ? '索引已就绪' : '待索引' }}</small></template>
        </AssistantCard>
      </div>
      <el-empty v-else description="没有符合条件的知识库" :image-size="80" />
    </div>

    <AssetDialog v-model="editorOpen" type="知识" :title="editingId ? '编辑知识库' : '新建知识库'" :before-close="beforeClose">
      <el-form label-position="top" @submit.prevent="save">
        <el-form-item label="知识库名称" required><el-input v-model="draft.name" aria-label="知识库名称" maxlength="60" /></el-form-item>
        <el-form-item label="用途说明"><el-input v-model="draft.description" aria-label="知识库用途" type="textarea" :rows="2" maxlength="400" /></el-form-item>
        <section class="asset-dialog-section" aria-label="资料">
          <div class="knowledge-library-status">
            <h3>资料</h3>
            <el-button :icon="Plus" @click="draft.documents.push({ title: '', text: '' })">添加资料</el-button>
          </div>
          <div v-for="(document, index) in draft.documents" :key="index" class="knowledge-document-editor">
            <el-form-item label="标题" required><el-input v-model="document.title" :aria-label="`资料 ${index + 1} 标题`" /></el-form-item>
            <el-form-item label="分类与版本"><el-input v-model="document.meta" :aria-label="`资料 ${index + 1} 分类与版本`" /></el-form-item>
            <el-form-item label="正文" required><el-input v-model="document.text" :aria-label="`资料 ${index + 1} 正文`" type="textarea" :rows="3" /></el-form-item>
            <template v-for="(part, partIndex) in document.paragraphs" :key="partIndex">
              <el-form-item label="章节标题"><el-input v-model="part.heading" /></el-form-item>
              <el-form-item label="章节正文"><el-input v-model="part.body" type="textarea" :rows="2" /></el-form-item>
            </template>
            <el-button link type="danger" :aria-label="`移除资料 ${index + 1}`" @click="draft.documents.splice(index, 1)">移除资料</el-button>
          </div>
        </section>
      </el-form>
      <template #footer>
        <el-button @click="cancel">取消</el-button>
        <el-button type="primary" @click="save">保存</el-button>
      </template>
    </AssetDialog>
    <ResourcePermissionDialog v-if="selected" v-model:open="permissionOpen" :resource-id="selected.id" via="admin" />
  </section>
</template>

<style scoped>
.knowledge-library-detail { container: asset-detail-main / inline-size; }
.knowledge-library-status { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-bottom: 12px; color: var(--text-secondary); }
.knowledge-library-status > :first-child { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.knowledge-document-editor { padding: 12px; border: 1px solid var(--line); border-radius: var(--radius-surface); }
</style>
