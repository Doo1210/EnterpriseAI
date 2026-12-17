<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus } from 'lucide-vue-next'
import AssetDialog from './AssetDialog.vue'
import { knowledgeDocumentsFor } from '@/assetDetailContent'
import { useOrganizationAdminStore, type KnowledgeLibraryDraft } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import { knowledgeContents } from '@/editProtection'

const props = defineProps<{ resourceId?: string; via: 'portal' | 'admin' }>()
const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ saved: [id: string] }>()
const platform = usePlatformStore()
const organization = useOrganizationAdminStore()
const draft = ref<KnowledgeLibraryDraft>({ name: '', description: '', documents: [] })
const savedContents = ref('')
const contentChanged = computed(() => open.value && knowledgeContents(draft.value.documents) !== savedContents.value)
const { beforeClose, confirmDiscard } = useUnsavedChanges(contentChanged, ['type', 'tab'])

watch(() => platform.currentUser.id, () => { open.value = false })
watch([open, () => props.resourceId], () => {
  if (!open.value) return
  const item = platform.resources.find(resource => resource.id === props.resourceId && resource.type === '知识')
  const allowed = props.via === 'admin'
    ? props.resourceId ? item?.scope === 'organization' && organization.canVisitAdmin('admin-knowledge') : organization.isAdmin
    : item && platform.resourceAccess(item.id).canEdit
  if (!allowed) {
    open.value = false
    return
  }
  draft.value = { name: item?.name ?? '', description: item?.description ?? '', documents: item
    ? knowledgeDocumentsFor(item).map(doc => ({ ...doc, paragraphs: doc.paragraphs?.map(part => ({ ...part })) })) : [] }
  savedContents.value = knowledgeContents(draft.value.documents)
}, { immediate: true })

async function cancel() {
  if (await confirmDiscard()) open.value = false
}

function save() {
  const id = organization.saveKnowledgeLibrary(draft.value, props.resourceId, props.via)
  if (!id) {
    ElMessage.error('保存失败，请核对编辑权限、知识库名称、资料标题与正文是否完整及有无重名。')
    return
  }
  savedContents.value = knowledgeContents(draft.value.documents)
  open.value = false
  emit('saved', id)
  ElMessage.success('知识库已保存')
}
</script>

<template>
  <AssetDialog v-model="open" type="知识" :title="resourceId ? '配置知识库' : '新建知识库'" :before-close="beforeClose">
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
</template>

<style scoped>
.knowledge-library-status { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-bottom: 12px; color: var(--text-secondary); }
.knowledge-library-status > :first-child { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.knowledge-document-editor { padding: 12px; border: 1px solid var(--line); border-radius: var(--radius-surface); }
</style>
