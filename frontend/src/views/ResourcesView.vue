<script setup lang="ts">
import AssetCard from '@/components/AssetCard.vue'
import AssetCatalog from '@/components/AssetCatalog.vue'
import ModelCategorySelect from '@/components/ModelCategoryFilter.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import ResourceEditorDialog from '@/components/ResourceEditorDialog.vue'
import ResourceInfoDialog from '@/components/ResourceInfoDialog.vue'
import ToolInfoDialog from '@/components/ToolInfoDialog.vue'
import SkillImportDialog from '@/components/SkillImportDialog.vue'
import AssetDirectoryView from './AssetDirectoryView.vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Collection, Plus, Upload } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { ShieldAlert } from 'lucide-vue-next'
import { assetCatalogTab, assetDetailLocation, resourceLibraryLocation, resourceTypeFromQuery } from '@/resourceNavigation'
import { usePlatformStore, type Resource } from '@/stores/platform'
import { toolPresentation } from '@/toolPresentation'
import { isConversationModel, modelMatchesCategory, portalModelCategoryFilter, type ModelCategoryFilter } from '@/modelConfiguration'

const route = useRoute()
const router = useRouter()
const platform = usePlatformStore()
const typeFilter = computed(() => resourceTypeFromQuery(route.query))
const tab = computed(() => assetCatalogTab(typeFilter.value, route.query))
const modelCategory = computed({
  get: () => portalModelCategoryFilter(route.query.modelCategory),
  set: (value: ModelCategoryFilter) => {
    void router.replace(resourceLibraryLocation({ ...route.query, modelCategory: value }, '模型'))
  },
})
const canAdd = computed(() => tab.value !== 'shared' && !['工具', 'MCP'].includes(typeFilter.value)
  && (typeFilter.value !== '模型' || ['chat', 'all'].includes(modelCategory.value)))
const addLabel = computed(() => formatTypeLabel(typeFilter.value === '技能' ? '导入' : '添加', typeFilter.value))
const addIcon = computed(() => typeFilter.value === '技能' ? Upload : Plus)
const searchLabel = computed(() => formatTypeLabel('搜索', typeFilter.value))
const discover = computed(() => tab.value === 'discover')
const includeApplications = computed(() => tab.value === '' && ['模型', '技能'].includes(typeFilter.value))
const search = computed({
  get: () => typeof route.query.q === 'string' ? route.query.q : '',
  set: (value: string) => {
    void router.replace(resourceLibraryLocation({ ...route.query, q: value || null }, typeFilter.value))
  },
})
const dialogOpen = ref(false)
const importOpen = ref(false)
const resourceId = ref<string>()
const infoType = computed(() => typeFilter.value === '模型' || typeFilter.value === '工具' ? typeFilter.value : undefined)
const infoId = computed(() => {
  const id = route.query[infoType.value === '模型' ? 'model' : 'tool']
  return typeof id === 'string' ? id : undefined
})
const permissionsOpen = ref(false)
const permissionResourceId = ref('')
const visible = computed(() => {
  const term = search.value.trim().toLowerCase()
  return platform.catalogResources.filter(resource => {
    if (resource.type !== typeFilter.value || !`${resource.name} ${resource.description} ${resource.skillSlug ?? ''}`.toLowerCase().includes(term)) return false
    if (resource.type === '模型' && !modelMatchesCategory(resource, modelCategory.value)) return false
    if (tab.value !== 'mine' && tab.value !== 'shared') return true
    return (resource.scope !== 'organization' && platform.resourceAccess(resource.id).isOwner) === (tab.value === 'mine')
  })
})
const emptyMessage = computed(() => formatTypeLabel(search.value.trim() ? '没有符合搜索条件的'
  : typeFilter.value === '工具' ? '暂无获授权的' : '暂无可用', typeFilter.value))

watch([typeFilter, tab, modelCategory, () => platform.currentUser.id], () => {
  dialogOpen.value = false
  importOpen.value = false
  permissionsOpen.value = false
})
watch(() => route.query.edit, edit => {
  if (typeof edit !== 'string' || discover.value) return
  const item = platform.catalogResources.find(resource => resource.id === edit && resource.type === typeFilter.value)
  if (item?.type === '技能' && item.scope === 'organization' && platform.canEditResourceConfiguration(item.id)) {
    void router.replace({ name: 'admin-skill-configuration', params: { id: item.id }, query: { ...route.query, edit: undefined, from: 'portal' } })
  } else {
    if (item && isOwnResource(item)) open(item)
    void router.replace(resourceLibraryLocation(route.query, typeFilter.value))
  }
}, { immediate: true })

function formatTypeLabel(prefix: string, type: Resource['type'], suffix = '') {
  return type === 'MCP' ? [prefix, type, suffix].filter(Boolean).join(' ') : `${prefix}${type}${suffix}`
}

function isOwnResource(resource: Resource) {
  return platform.resourceAccess(resource.id).canEdit
}

function source(resource: Resource) {
  if (resource.type === '技能') {
    if (resource.scope === 'organization') return '组织分配'
    const rights = platform.resourceAccess(resource.id)
    const owner = platform.users.find(user => user.id === rights.ownerId)?.name ?? '原归属人'
    return rights.isOwner ? `归属人 · ${owner}` : `${owner}共享`
  }
  if (resource.scope === 'personal') return '个人创建'
  if (resource.scope === 'organization') return '组织分配'
  if (isOwnResource(resource)) return '个人创建 · 已共享'
  const owner = platform.users.find((user) => user.id === resource.ownerId)
  return owner ? owner.name + '共享' : '成员共享'
}

function open(resource?: Resource) {
  if (!resource && typeFilter.value === '技能') {
    importOpen.value = true
    return
  }
  resourceId.value = resource?.id
  dialogOpen.value = true
}

function onSaved(resource: Resource, created: boolean) {
  if (created) void router.replace(resourceLibraryLocation({ ...route.query, q: null }, resource.type))
}

function onSkillImported() {
  void router.replace(resourceLibraryLocation({ type: '技能', tab: 'mine' }, '技能'))
}

function closeResourceInfo() {
  const location = resourceLibraryLocation(route.query, typeFilter.value)
  if (router.options.history.state.back === router.resolve(location).fullPath) router.back()
  else void router.replace(location)
}

function share(resource: Resource) {
  permissionResourceId.value = resource.id
  permissionsOpen.value = true
}

function ownsSkill(resource: Resource) {
  return resource.scope !== 'organization' && platform.resourceAccess(resource.id).isOwner
}

function copySkill(resource: Resource) {
  const copy = platform.copySkill(resource.id)
  if (!copy) return void ElMessage.error('复制权已失效或技能不可用，请核对当前权限。')
  ElMessage.success('已创建独立副本，可继续编辑')
  void router.push({ name: 'asset-detail', params: { kind: 'resource', id: copy.id }, query: { type: '技能', tab: 'mine', edit: '1' } })
}

</script>

<template>
  <AssetDirectoryView v-if="typeFilter === 'MCP'" directory="connector" mcp-only />
  <AssetCatalog v-else v-model:search="search" :type="typeFilter" :discover="discover"
    :include-applications="includeApplications" :search-label="searchLabel" :count="visible.length"
    :model-category="typeFilter === '模型' ? modelCategory : undefined">
    <template #actions>
      <el-button v-if="canAdd" type="primary" :icon="addIcon" @click="open()">{{ addLabel }}</el-button>
    </template>
    <template v-if="typeFilter === '模型'" #filters><ModelCategorySelect v-model="modelCategory" portal /></template>

    <template #cards>
      <AssetCard v-for="resource in visible" :key="resource.id" :type="resource.type" :name="resource.name"
        :model-category="resource.modelCategory"
        :description="resource.description || '暂无用途说明'" :status="isConversationModel(resource) && resource.status === '可用' && !platform.modelQuota(resource.id).allowed ? '额度不足'
          : resource.type === '工具' && resource.status !== '可用' ? '暂不可用' : resource.status"
        :metadata="resource.type === '工具' ? undefined : [source(resource), resource.type === '技能' && isOwnResource(resource) ? '可编辑' : ''].filter(Boolean).join(' · ')"
        :icon="resource.type === '工具' ? toolPresentation(resource.id).icon : undefined"
        :detail="assetDetailLocation({ kind: 'resource', id: resource.id, type: resource.type }, route.query)"
        :detail-label="['知识', '可调用服务'].includes(resource.type) ? '查看详情' : undefined"
        :link-label="resource.type === '工具' ? '查看工具说明' : infoType ? '查看' : undefined">
        <template v-if="(resource.type === '技能' && !isOwnResource(resource)) || resource.type === '模型' || (resource.type === '工具' && resource.risk === '高敏')" #notice>
          <p v-if="resource.type === '模型'" class="skill-access">
            {{ resource.scope === 'organization' ? '公共模型' : '仅本人可用' }}
            <template v-if="isConversationModel(resource)"> · {{ platform.modelQuota(resource.id).summary }}
            <span v-if="platform.currentUser.defaultModelId === resource.id"> · 本人默认</span>
            <br v-if="platform.modelQuota(resource.id).reason" />{{ platform.modelQuota(resource.id).reason }}
            </template>
          </p>
          <p v-else-if="resource.type === '工具'" class="tool-risk"><ShieldAlert :size="13" aria-hidden="true" />高敏</p>
          <p v-else class="skill-access">{{ platform.resourceAccess(resource.id).sources.join(' · ') }}</p>
        </template>
        <template v-if="resource.type === '技能'" #action>
          <template v-if="ownsSkill(resource)">
            <button type="button" class="asset-card-action" :aria-label="`编辑技能 ${resource.name}`" @click="open(resource)">编辑</button>
            <button v-if="platform.canDistributeEditors(resource.id, 'portal')" type="button" class="asset-card-action" :aria-label="`权限分配 ${resource.name}`" @click="share(resource)">权限分配</button>
          </template>
          <RouterLink v-else class="asset-card-action" :aria-label="`查看技能 ${resource.name}`"
            :to="assetDetailLocation({ kind: 'resource', id: resource.id, type: '技能' }, route.query)">查看</RouterLink>
          <button v-if="platform.canCopySkill(resource.id)" type="button" class="asset-card-action" :aria-label="`复制技能 ${resource.name}`" @click="copySkill(resource)">复制</button>
        </template>
        <template v-else-if="!infoType && isOwnResource(resource)" #action>
          <button type="button" class="asset-card-action" :aria-label="`${formatTypeLabel('编辑', resource.type)} ${resource.name}`" @click="open(resource)">编辑</button>
        </template>
      </AssetCard>
    </template>
    <template #empty>
      <div class="asset-empty resource-empty">
        <el-icon><Collection /></el-icon>
        <p>{{ emptyMessage }}</p>
        <el-button v-if="search.trim()" @click="search = ''">清除搜索</el-button>
        <el-button v-else-if="canAdd" :icon="addIcon" @click="open()">{{ addLabel }}</el-button>
      </div>
    </template>

    <ResourceEditorDialog v-model="dialogOpen" :type="typeFilter" :resource-id="resourceId" @saved="onSaved" />
    <SkillImportDialog v-if="typeFilter === '技能'" v-model="importOpen" @imported="onSkillImported" />
    <ResourceInfoDialog v-if="infoType === '模型'" :id="infoId" @close="closeResourceInfo" />
    <ToolInfoDialog v-if="infoType === '工具'" :id="infoId" @close="closeResourceInfo" />
    <ResourcePermissionDialog v-model:open="permissionsOpen" :resource-id="permissionResourceId" via="portal" />
  </AssetCatalog>
</template>

<style scoped>
.resource-empty { display: grid; justify-items: center; color: var(--muted); }
.skill-access { margin: 0 0 12px; color: var(--text-secondary); font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; }
.tool-risk { display: flex; align-items: center; gap: 4px; margin: auto 0 0; color: #855518; font-size: 12px; }
.asset-catalog[data-asset-type='工具'] :deep(.asset-card) { min-height: 132px; padding: 14px; }
.asset-catalog[data-asset-type='工具'] :deep(.asset-card-icon) { width: 34px; height: 34px; }
.asset-catalog[data-asset-type='工具'] :deep(.asset-card-icon svg) { width: 16px; height: 16px; }
.asset-catalog[data-asset-type='工具'] :deep(.asset-card-title) { margin: 8px 0 4px; font-size: 15px; }
.asset-catalog[data-asset-type='工具'] :deep(.asset-card-description) { margin-bottom: 6px; font-size: 13px; }
.resource-empty > .el-icon { font-size: 23px; }
</style>
