<script setup lang="ts">
import { knowledgeDocumentsFor } from '@/assetDetailContent'
import { matchesTool, memberTools } from '@/toolCatalog'
import { useAssetAccessStore } from '@/stores/assetAccess'
import AssetCatalog from '@/components/AssetCatalog.vue'
import AssistantCard from '@/components/AssistantCard.vue'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import ModelCatalogCard from '@/components/ModelCatalogCard.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import ResourceEditorDialog from '@/components/ResourceEditorDialog.vue'
import KnowledgeLibraryEditor from '@/components/KnowledgeLibraryEditor.vue'
import DeleteByNameDialog, { type DeleteTarget } from '@/components/DeleteByNameDialog.vue'
import ModelAccessDialog from '@/components/ModelAccessDialog.vue'
import ModelAccessForm from '@/components/ModelAccessForm.vue'
import { debugLabel, useDevelopmentPlugins } from '@/useDevelopmentPlugins'
import type { Resource as DebugTool } from '@/stores/platform'
import ToolCatalogGroups from '@/components/ToolCatalogGroups.vue'
import ToolInfoDialog from '@/components/ToolInfoDialog.vue'
import SkillImportDialog from '@/components/SkillImportDialog.vue'
import AssetDirectoryView from './AssetDirectoryView.vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Collection, Plus, Upload } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { assetCatalogTab, assetDetailLocation, matchesResourceSearch, resourceLibraryLocation, resourceTypeFromQuery } from '@/resourceNavigation'
import { resourceUnavailableReason } from '@/resourceAvailability'
import { libraryCardStatus, portalAuthorizedCount, resourceCardStatus } from '@/resourceCard'
import { grantSummaryLabels } from '@/resourceGovernance'
import { usePlatformStore, type Resource } from '@/stores/platform'
import { useCopySkill } from '@/useCopySkill'
import { isConversationModel } from '@/modelConfiguration'
import { resourceApplicationsEnabled } from '@/assetAccess'

const route = useRoute()
const router = useRouter()
const platform = usePlatformStore()
const access = useAssetAccessStore()
const copySkill = useCopySkill()
const typeFilter = computed(() => resourceTypeFromQuery(route.query))
const tab = computed(() => assetCatalogTab(typeFilter.value, route.query))
const canAdd = computed(() => tab.value !== 'shared' && !['工具', 'MCP', '知识'].includes(typeFilter.value))
const addLabel = computed(() => formatTypeLabel(typeFilter.value === '技能' ? '导入' : typeFilter.value === '模型' ? '接入' : '添加', typeFilter.value))
const addIcon = computed(() => typeFilter.value === '技能' ? Upload : Plus)
const searchLabel = computed(() => formatTypeLabel('搜索', typeFilter.value))
const discover = computed(() => tab.value === 'discover')
const includeApplications = computed(() => resourceApplicationsEnabled && tab.value === '' && typeFilter.value === '技能')
const search = computed({
  get: () => typeof route.query.q === 'string' ? route.query.q : '',
  set: (value: string) => {
    void router.replace(resourceLibraryLocation({ ...route.query, q: value || null }, typeFilter.value))
  },
})
const dialogOpen = ref(false)
const deletingLibrary = ref<DeleteTarget>()
const importOpen = ref(false)
const resourceId = ref<string>()
const infoType = computed(() => typeFilter.value === '模型' || typeFilter.value === '工具' ? typeFilter.value : undefined)
const infoId = computed(() => {
  const id = route.query[infoType.value === '模型' ? 'model' : 'tool']
  return typeof id === 'string' ? id : undefined
})
const selectedModel = computed(() => {
  const id = infoId.value
  if (infoType.value !== '模型' || !id) return
  const model = platform.authorizedModelConfig(id)
  if (model) return { id, inspection: { model, test: () => platform.testAuthorizedModel(id) } }
  if (platform.catalogResources.some(item => item.type === '模型' && item.id === id && isOwnResource(item))) return { id }
})
// 旧链接、撤权和切换账号均按当前成员的目录权限重新校验。
watch([infoType, infoId, selectedModel], ([type, id, model]) => {
  if (type === '模型' && id && !model) void router.replace(resourceLibraryLocation(route.query, type))
}, { immediate: true })
const permissionsOpen = ref(false)
const permissionResourceId = ref('')
const addedModels = ref(new Set<string>())
const plugins = useDevelopmentPlugins()
const debugTools = computed(() => plugins.value.filter(p => p.debugType === 'tool').map((p): DebugTool & { debugVersion: string; debugLabel: string } => ({
  id:'debug:'+p.id, name:p.name, type:'工具', description:p.description || '供测试助理调用的工具', toolIdentifier:p.bundle,
  status:'可用', scope:'personal', ownerId:platform.currentUser.id, allowedUserIds:[], debugLabel:debugLabel(p), debugVersion:p.debug.version.replace(/^v/,''),
})))
const visibleTools = computed(() => {
  const term = search.value.trim().toLowerCase()
  return [...debugTools.value, ...memberTools(platform.catalogResources, access.extensionCatalogFor(platform.currentUser.id))]
    .filter(tool => matchesTool(tool, term, tab.value))
})
const visible = computed(() => {
  const term = search.value.trim().toLowerCase()
  const matches = platform.catalogResources.filter(resource => {
    if (resource.type !== typeFilter.value) return false
    if (!matchesResourceSearch(resource, term)) return false
    if (tab.value !== 'mine' && tab.value !== 'shared') return true
    return (resource.scope !== 'organization' && platform.resourceAccess(resource.id).isOwner) === (tab.value === 'mine')
  })
  if (typeFilter.value === '模型') return matches.sort((a, b) => Number(addedModels.value.has(b.id)) - Number(addedModels.value.has(a.id)))
  return matches
})
function personalGrantCount(resource: Resource, ownerId: string | undefined) {
  const members = platform.capabilityMemberIds(resource.id, resource.allowedUserIds)
  return portalAuthorizedCount(members.filter(id => id !== ownerId).length)
}

const skillCards = computed(() => visible.value.map(resource => {
  const { owned, ownerId, canCopy, grant } = platform.skillCatalogAccess(resource)
  return {
    resource, owned, canCopy, grant,
    authorizedCount: owned ? personalGrantCount(resource, ownerId) : undefined,
    unavailableReason: resourceUnavailableReason(resource),
  }
}))
const libraryCards = computed(() => visible.value.map(resource => {
  const rights = platform.resourceAccess(resource.id)
  const { isOwner, canEdit, ownerId } = rights
  const owned = resource.scope !== 'organization' && isOwner
  const owner = resource.scope === 'organization' ? '企业组织' : platform.users.find(user => user.id === ownerId)?.name ?? '成员'
  return {
    resource, owned, canEdit,
    authorizedCount: owned ? personalGrantCount(resource, ownerId) : undefined,
    grant: owned ? undefined : {
      authorizationLabel: `${owner} 授权`,
      permissions: grantSummaryLabels(resource.type === '知识' ? 'knowledge' : 'connector', rights).slice(-1),
    },
    unavailableReason: resourceUnavailableReason(resource),
  }
}))
const emptyMessage = computed(() => formatTypeLabel(search.value.trim() ? '没有符合搜索条件的' : '暂无可用', typeFilter.value))

watch([typeFilter, tab, () => platform.currentUser.id], () => {
  dialogOpen.value = false
  deletingLibrary.value = undefined
  importOpen.value = false
  permissionsOpen.value = false
})
watch(() => route.query.edit, edit => {
  if (typeof edit !== 'string' || discover.value) return
  const item = platform.catalogResources.find(resource => resource.id === edit && resource.type === typeFilter.value)
  if (item?.type === '技能') {
    void router.replace(skillEditor(item.id))
  } else {
    if (item && item.type !== '知识' && item.type !== 'MCP' && isOwnResource(item)) open(item)
    void router.replace(resourceLibraryLocation(route.query, typeFilter.value))
  }
}, { immediate: true })

function formatTypeLabel(prefix: string, type: Resource['type'], suffix = '') {
  return type === 'MCP' ? [prefix, type, suffix].filter(Boolean).join(' ') : `${prefix}${type}${suffix}`
}

function isOwnResource(resource: Resource) {
  return platform.resourceAccess(resource.id).canEdit
}

function skillEditor(id: string) {
  const detail = router.resolve(assetDetailLocation({ kind: 'resource', id, type: '技能' }, route.query))
  return { path: detail.path, query: { ...detail.query, edit: '1' } }
}

function open(resource?: Resource) {
  if (!resource && typeFilter.value === '技能') {
    importOpen.value = true
    return
  }
  resourceId.value = resource?.id
  dialogOpen.value = true
}

function modelCardState(resource: Resource) {
  if (resource.scope !== 'organization' && resource.status === '未连接') return { status: '待检测' }
  if (resource.status === '可用' && isConversationModel(resource)) {
    const quota = platform.modelQuota(resource.id)
    const quotaSummary = quota.unlimited ? undefined : quota.summary
    if (!quota.allowed) return { status: '额度不足', unavailableReason: quota.reason, quotaSummary }
    return { canSetDefault: platform.currentUser.defaultModelId !== resource.id, quotaSummary }
  }
  return { status: resourceCardStatus(resource.status), unavailableReason: resourceUnavailableReason(resource) }
}

function setDefaultModel(resource: Resource) {
  if (platform.setDefaultModel(resource.id)) ElMessage.success('已设为本人的默认模型')
  else ElMessage.warning('模型当前不可用，请检查授权或额度。')
}

async function removeModel(resource: Resource) {
  const memberId = platform.currentUser.id
  const owned = resource.scope !== 'organization'
  const verb = owned ? '删除' : '移除'
  const isDefault = platform.currentUser.defaultModelId === resource.id
  try {
    await ElMessageBox.confirm(
      (owned ? `将删除你接入的「${resource.name}」及其接入配置。` : `将从你的可用模型列表及后续选模中移除「${resource.name}」。`)
      + (isDefault ? '此模型是你的默认模型，确认后将清除这项默认设置。' : ''),
      `${verb}模型`, { type: 'warning', confirmButtonType: 'danger', confirmButtonText: verb, cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  if (platform.currentUser.id !== memberId || !platform.removeMyModel(resource.id, owned ? 'delete' : 'remove')) {
    ElMessage.error(`未能${verb}模型，请核对当前账号及模型后重试。`)
    return
  }
  ElMessage.success(`已${verb}模型`)
}

function onSaved(resource: Resource, created: boolean, modelIds?: string[]) {
  if (created && modelIds) addedModels.value = new Set(modelIds)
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

function shareResource(resource: Resource) {
  if (!platform.canShareInPortal(resource.id)) return
  permissionResourceId.value = resource.id
  permissionsOpen.value = true
}

async function dismissLibrary(resource: Resource) {
  const memberId = platform.currentUser.id
  try {
    await ElMessageBox.confirm(`移除「${resource.name}」后，你将无法继续访问该知识库。原库、库内资料和其他成员的授权将保留。`,
      '移除共享知识库', { type: 'warning', confirmButtonType: 'danger', confirmButtonText: '移除', cancelButtonText: '取消' })
  } catch { return }
  if (platform.currentUser.id === memberId && platform.dismissSharedKnowledgeLibrary(resource.id)) ElMessage.success('已从资源库移除')
  else ElMessage.error('未能移除知识库，请核对当前权限。')
}

async function removeSkill(resource: Resource, owned: boolean) {
  const memberId = platform.currentUser.id
  const verb = owned ? '删除' : '移除'
  try {
    await ElMessageBox.confirm(owned
      ? `删除「${resource.name}」将同时收回已分配的授权，使用该技能的助理将无法继续调用它。`
      : `移除「${resource.name}」后，你将无法继续查看或使用这项技能。原件及其他成员的授权将保留。`,
    `${verb}技能`, { type: 'warning', confirmButtonType: 'danger', confirmButtonText: verb, cancelButtonText: '取消' })
  } catch {
    return
  }
  const ok = platform.currentUser.id === memberId
    && (owned ? platform.deleteSkill(resource.id, 'portal') : platform.dismissSharedSkill(resource.id))
  if (ok) ElMessage.success(owned ? '已删除技能' : '已从资源库移除')
  else ElMessage.error(`未能${verb}技能，请核对权限及浏览器存储后重试。`)
}

</script>

<template>
  <AssetDirectoryView v-if="typeFilter === 'MCP'" mcp-only />
  <AssetCatalog v-else v-model:search="search" :type="typeFilter" :discover="discover"
    :include-applications="includeApplications" :search-label="searchLabel" :count="typeFilter === '工具' ? visibleTools.length : visible.length">
    <template #actions>
      <el-button v-if="canAdd" type="primary" :icon="addIcon" @click="open()">{{ addLabel }}</el-button>
    </template>
    <template #cards="{ paging }">
      <template v-if="typeFilter === '模型'">
        <ModelCatalogCard v-for="resource in paging.slice(visible)" :key="`${platform.currentUser.id}:${resource.id}`"
          :name="resource.name" :description="resource.description" :identifier="resource.modelIdentifier" :model-category="resource.modelCategory"
          :capabilities="resource.modelCapabilities" :management="resource.scope === 'organization' ? 'authorized' : 'owner'"
          v-bind="modelCardState(resource)"
          :detail="assetDetailLocation({ kind: 'resource', id: resource.id, type: '模型' }, route.query)"
          @set-default="setDefaultModel(resource)" @remove="removeModel(resource)" />
      </template>
      <template v-else-if="typeFilter === '技能'">
        <AssistantCard v-for="card in paging.slice(skillCards)" :key="card.resource.id" :name="card.resource.name"
          :description="card.resource.description || '暂无用途说明'" kind="技能"
          :status="libraryCardStatus(card.resource)"
          :detail="assetDetailLocation({ kind: 'resource', id: card.resource.id, type: '技能' }, route.query)"
          :authorized-count="card.authorizedCount" :grant="card.grant" :unavailable-reason="card.unavailableReason">
          <template v-if="card.owned" #actions>
            <AssistantCardAction kind="edit" text="编辑" :name="card.resource.name" :to="skillEditor(card.resource.id)" />
            <AssistantCardAction kind="grant" :name="card.resource.name" @click="shareResource(card.resource)" />
          </template>
          <template #more>
            <el-dropdown-item v-if="card.canCopy" @click="copySkill(card.resource.id)">复制</el-dropdown-item>
            <el-dropdown-item class="danger-action" :divided="card.canCopy" @click="removeSkill(card.resource, card.owned)">{{ card.owned ? '删除' : '移除' }}</el-dropdown-item>
          </template>
        </AssistantCard>
      </template>
      <ToolCatalogGroups v-else-if="typeFilter === '工具'" :tools="visibleTools" :paging="paging" />
      <template v-else-if="typeFilter === '知识'">
        <AssistantCard v-for="card in paging.slice(libraryCards)" :key="card.resource.id" :name="card.resource.name"
          :description="card.resource.description || '暂无用途说明'" kind="知识"
          :status="libraryCardStatus(card.resource)"
          :detail="card.canEdit && !card.owned ? undefined : assetDetailLocation({ kind: 'resource', id: card.resource.id, type: '知识' }, route.query)"
          :opens-dialog="card.canEdit && !card.owned" @open="open(card.resource)"
          :authorized-count="card.authorizedCount" :grant="card.grant"
          :metadata="`${knowledgeDocumentsFor(card.resource).length} 份资料`"
          :unavailable-reason="card.unavailableReason">
          <template v-if="card.canEdit && card.owned" #actions>
            <AssistantCardAction kind="configure" text="配置知识库" label="配置知识库" :name="card.resource.name" @click="open(card.resource)" />
            <AssistantCardAction kind="grant" :name="card.resource.name" @click="shareResource(card.resource)" />
          </template>
          <template #more>
            <el-dropdown-item class="danger-action" v-if="card.owned" @click="deletingLibrary = { id: card.resource.id, name: card.resource.name }">删除</el-dropdown-item>
            <el-dropdown-item class="danger-action" v-else @click="dismissLibrary(card.resource)">移除</el-dropdown-item>
          </template>
        </AssistantCard>
      </template>
      <template v-else>
        <AssistantCard v-for="{ resource, grant, authorizedCount } in paging.slice(libraryCards)" :key="resource.id" :name="resource.name"
          :kind="resource.type" :description="resource.description || '暂无用途说明'"
          :status="resourceCardStatus(resource.status)"
          :grant="grant" :authorized-count="authorizedCount"
          :detail="assetDetailLocation({ kind: 'resource', id: resource.id, type: resource.type }, route.query)">
          <template v-if="!infoType && isOwnResource(resource)" #actions>
            <AssistantCardAction kind="edit" text="编辑" label="编辑服务" :name="resource.name" @click="open(resource)" />
          </template>
        </AssistantCard>
      </template>
    </template>
    <template #empty>
      <div class="asset-empty resource-empty">
        <el-icon><Collection /></el-icon>
        <p>{{ emptyMessage }}</p>
        <el-button v-if="!search.trim() && canAdd" :icon="addIcon" @click="open()">{{ addLabel }}</el-button>
      </div>
    </template>

    <KnowledgeLibraryEditor v-if="typeFilter === '知识'" v-model="dialogOpen" :resource-id="resourceId" via="portal"
      @saved="id => router.push(assetDetailLocation({ kind: 'resource', id, type: '知识' }, route.query))" />
    <ResourceEditorDialog v-else-if="typeFilter !== '技能'" v-model="dialogOpen" :type="typeFilter" :resource-id="resourceId" @saved="onSaved" />
    <DeleteByNameDialog v-if="typeFilter === '知识'" v-model="deletingLibrary" kind="知识库"
      :remove="(id, name) => platform.deleteKnowledgeLibrary(id, 'portal', name)" />
    <SkillImportDialog v-if="typeFilter === '技能'" v-model="importOpen" @imported="onSkillImported" />
    <ModelAccessForm v-if="selectedModel?.inspection" :key="platform.currentUser.id + ':' + selectedModel.id"
      :inspection="selectedModel.inspection" @close="closeResourceInfo" />
    <ModelAccessDialog v-else-if="selectedModel" :model-id="selectedModel.id" :model-value="true" @update:model-value="closeResourceInfo" />
    <ToolInfoDialog v-if="infoType === '工具'" :id="infoId" @close="closeResourceInfo" />
    <ResourcePermissionDialog v-model:open="permissionsOpen" :resource-id="permissionResourceId" via="portal" />
  </AssetCatalog>
</template>

<style scoped>
.resource-empty { display: grid; justify-items: center; color: var(--muted); }
.resource-empty > .el-icon { font-size: 23px; }
</style>
