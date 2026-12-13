<script setup lang="ts">
import ModelCatalogCard from '@/components/ModelCatalogCard.vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ElDescriptions, ElDescriptionsItem, ElDialog, ElDrawer, ElMessage, ElMessageBox, ElPagination,
} from 'element-plus'
import { Plus, Search } from 'lucide-vue-next'
import AdminAssistantConversation from '@/components/AdminAssistantConversation.vue'
import AdminBundleSource from '@/components/AdminBundleSource.vue'
import AdminCapabilityCardActions from '@/components/AdminCapabilityCardActions.vue'
import AdminConnectorDialog from '@/components/AdminConnectorDialog.vue'
import AssistantCard from '@/components/AssistantCard.vue'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import AssistantCreateDialog from '@/components/AssistantCreateDialog.vue'
import DeleteByNameDialog, { type DeleteTarget } from '@/components/DeleteByNameDialog.vue'
import AdminModelAccessDialog from '@/components/AdminModelAccessDialog.vue'
import AdminModelConnectionDialog from '@/components/AdminModelConnectionDialog.vue'
import PageHeader from '@/components/PageHeader.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import ToolCatalogCard from '@/components/ToolCatalogCard.vue'
import SkillImportDialog from '@/components/SkillImportDialog.vue'
import AdminCapabilitiesView from '@/views/AdminCapabilitiesView.vue'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { packageSource } from '@/assetImportDetail'
import { connectionCredentialLabel } from '@/adminDependencies'
import { assistantExtensionInstances } from '@/assetDetailContent'
import { resourceBindingState } from '@/resourceCard'
import { adminCardStatus, adminConnectorLabels, adminEnabledStatus, adminModelStatus } from '@/adminCatalogs'
import { isPortalModel, modelCategories, modelCategoryOf, type ModelCategory } from '@/modelConfiguration'
import { mcpTransportLabels } from '@/mcpConnection'
import { pluginFeatureId } from '@/pluginPackage'
import { resourceModules, type ResourceModule } from '@/resourceGovernance'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { capabilityConnectionId, type AdminConnection, type AdminPlugin } from '@/stores/organizationAdminData'
import { usePlatformStore, type Resource } from '@/stores/platform'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { isAssetDiscoverable, resourceApplicationsEnabled } from '@/assetAccess'
import { toolCategories, toolPresentation, type ToolCategory } from '@/toolPresentation'

const props = defineProps<{ module: ResourceModule }>()
const platform = usePlatformStore()
const access = useAssetAccessStore()
const admin = useOrganizationAdminStore()
const management = useResourceManagementStore()
const route = useRoute()
const router = useRouter()
const title = computed(() => resourceModules[props.module])
const mode = computed(() => props.module.slice('admin-'.length))
const canOperate = computed(() => admin.isAdmin)
const canEditConnectors = computed(() => mode.value === 'connectors' && admin.canManagePlatform)
const delegatedWorkbench = computed(() => !canOperate.value && mode.value === 'workbenches')
const legacy = computed(() => delegatedWorkbench.value && !!route.params.id
  && !['authorization', 'sharing', 'members'].includes(String(route.query.tab)))
const companyCatalog = computed(() => mode.value === 'assistants' || mode.value === 'skills')
const infrastructureCatalog = computed(() => mode.value === 'workbenches' || mode.value === 'connectors')
const summaryInDialog = computed(() => infrastructureCatalog.value || mode.value === 'tools')
const limitedWorkbenchSummary = computed(() => delegatedWorkbench.value && !admin.canViewCapabilities)
const query = ref(typeof route.query.q === 'string' ? route.query.q : '')
const search = computed({
  get: () => query.value,
  set(value: string) {
    query.value = value
    if (mode.value === 'tools') void router.replace({ query: { ...route.query, q: value || undefined } })
  },
})
const catalog = ref<HTMLDivElement | null>(null)
const pageSize = 12
const page = ref(1)

interface Row {
  id: string
  name: string
  description: string
  modelCategory?: ModelCategory
  modelIdentifier?: string
  modelCapabilities?: Resource['modelCapabilities']
  personalModel?: boolean
  status?: string
  pending?: string
  bindingStatus?: string
  unavailableReason?: string
  enabled?: boolean
  allowedUserIds?: Resource['allowedUserIds']
  ownerId?: string
  scope?: 'organization' | 'personal' | 'shared'
  bundle?: AdminPlugin
  connection?: AdminConnection
  tool?: Resource
  toolCategory?: ToolCategory
}
function bindingFields(item: Parameters<typeof resourceBindingState>[0]) {
  const { current, pending } = resourceBindingState(item)
  return { bindingStatus: current, pending: pending.join('、') }
}
const rows = computed<Row[]>(() => {
  switch (mode.value) {
    case 'workbenches': return platform.workbenches.filter(item => admin.canViewCapabilities || admin.canEditCapabilityMembers(item.id)).map(item => {
      const enabled = item.status === 'active'
      return { ...item, enabled, status: adminEnabledStatus(enabled),
        bundle: management.sourceBundleFor(item.id) }
    })
    case 'assistants': return platform.assistants.filter(item => item.scope === 'organization')
      .map(item => ({ ...item, ownerId: platform.assistantOwner(item), ...bindingFields(item) }))
    case 'skills': return management.skills.filter(item => item.scope === 'organization')
      .map(item => ({ ...item, ownerId: platform.skillOwner(item), ...bindingFields(item) }))
    case 'models': return management.models.map(item => {
      const connection = platform.organizationConnections.find(connection => connection.id === capabilityConnectionId(item))
      const status = adminModelStatus(item.status, connection)
      if (item.scope !== 'organization') {
        return { id: item.id, name: item.name, description: '', ownerId: item.ownerId, modelCategory: item.modelCategory,
          status, enabled: item.status !== '停用', personalModel: true }
      }
      return { ...item, status, enabled: item.status !== '停用', connection }
    })
    case 'tools': return management.tools.map(tool => ({
      ...tool, enabled: tool.status !== '停用', tool, toolCategory: toolPresentation(tool).category, bundle: management.sourceBundleFor(tool.id),
    }))
    case 'connectors': return management.connectors.map(item => {
      const bundle = management.sourceBundleFor(item.id)
      const feature = bundle?.packageManifests?.[bundle.version]?.features.find(feature =>
        feature.id === item.id || pluginFeatureId(bundle.id, feature.id) === item.id)
      const description = feature?.description || platform.portalConnectors.find(connector => connector.id === item.id)?.description || ''
      return { ...item, description, enabled: item.status !== '已停用', bundle, connection: item }
    })
    default: return []
  }
})
const owner = (id?: string) => platform.users.find(user => user.id === id)
const filtered = computed(() => rows.value.filter(row => {
  const term = query.value.trim().toLowerCase()
  const user = owner(row.ownerId)
  return !term || [row.name, row.description, row.bundle?.name, row.bundle?.id, row.modelIdentifier, user?.name,
    row.connection?.endpoint, row.tool?.id, row.tool?.toolIdentifier, row.toolCategory].some(value => value?.toLowerCase().includes(term))
}))

const visible = computed(() => {
  const items = mode.value === 'tools' ? filtered.value : filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize)
  return items.map(row => ({
    ...row,
    authorization: row.bundle ? management.bundleAuthorization(row.id, row.bundle) : undefined,
    bundleLocation: row.bundle && admin.canVisitAdmin('admin-plugins')
      ? { name: 'admin-plugins', params: { id: row.bundle.id } } : undefined,
  }))
})
const toolGroups = computed(() => toolCategories.flatMap(category => {
  const items = visible.value.filter(row => row.toolCategory === category)
  return items.length ? [{ category, items }] : []
}))
if (companyCatalog.value || delegatedWorkbench.value) {
  page.value = Math.min(Math.max(1, Number.parseInt(String(route.query.page), 10) || 1), Math.max(1, Math.ceil(filtered.value.length / pageSize)))
}
const permissionId = ref('')
const permissionOpen = ref(false)
const summaryId = ref<string>()
const summary = computed(() => rows.value.find(row => row.id === summaryId.value))
const summaryTool = computed(() => summary.value?.tool)
const summaryToolConnection = computed(() => management.connectors.find(item => item.id === summaryTool.value?.connectionId))
const summaryAssistant = computed(() => platform.assistants.find(item => item.id === summary.value?.id))
const enableBlockers = computed(() => summary.value ? platform.organizationResourceIssues(summary.value.id, 'enable') : [])
const testBlockers = computed(() => summary.value?.connection?.deployment ? platform.organizationResourceIssues(summary.value.id, 'connect') : [])
const summaryBlockers = computed(() => summary.value ? [...new Set([
  ...platform.organizationResourceIssues(summary.value.id), ...testBlockers.value,
])] : [])
const optionalIssues = computed(() => summary.value ? platform.optionalDeploymentIssues(summary.value.id) : [])
const summarySkill = computed(() => management.skills.find(item => item.id === summary.value?.id))
const importSource = computed(() => {
  if (!admin.isAdmin || !route.params.id) return
  const group = mode.value === 'assistants' ? 'agents' : mode.value
  if (group === 'agents' || group === 'skills' || group === 'models' || group === 'tools' || group === 'connectors') {
    return packageSource(route.query.returnTo, platform.businessAssetImports, group, route.params.id)
  }
})
const summaryPackage = computed(() => {
  if (!admin.isAdmin || !summary.value) return
  const deployment = summaryTool.value?.deployment ?? summaryAssistant.value?.deployment
    ?? summarySkill.value?.deployment ?? summary.value.connection?.deployment ?? platform.resources.find(item => item.id === summary.value?.id)?.deployment
  if (deployment?.kind === 'asset') return platform.businessAssetImports.find(item => item.packageId === deployment.packageId)
})
const summaryBindings = computed(() => {
  const agent = summaryAssistant.value
  return agent ? agent.resourceIds.map(id => {
    const resource = platform.resources.find(item => item.id === id)
    const connection = management.connectors.find(item => item.id === id)
    const instance = assistantExtensionInstances.get(id)
    if (instance) return instance.type + ' · ' + instance.name
    return resource ? resource.type + ' · ' + resource.name : connection ? '连接器 · ' + connection.name : '失效引用'
  }) : []
})
const instructionPreview = computed(() => {
  if (summaryAssistant.value && summaryAssistant.value.scope !== 'organization') return ''
  if (summarySkill.value && (summarySkill.value.scope !== 'organization' || !platform.canEditResourceConfiguration(summarySkill.value.id))) return ''
  const text = (summaryAssistant.value?.instructions ?? summarySkill.value?.skillInstructions ?? '').trim()
  return text.length > 120 ? text.slice(0, 120) + '…' : text
})
const skillImportOpen = ref(false)
const assistantCreateOpen = ref(false)
const deletingAssistant = ref<DeleteTarget>()
const connectorEditorOpen = ref(false)
const editingConnector = ref<AdminConnection>()
const editor = ref<'model' | 'workbench' | 'tool'>()
const editingId = ref<string>()
const editorError = ref('')
const fresh = () => ({
  name: '', description: '', risk: '常规' as NonNullable<Resource['risk']>, dependencies: [] as string[],
})
const form = ref(fresh())
const modelDraftConnectionId = ref<string>()
const modelConnectionOpen = ref(false)
const modelConnectionId = ref('')
watch(() => props.module, () => {
  query.value = typeof route.query.q === 'string' ? route.query.q : ''
  permissionOpen.value = false
  summaryId.value = undefined
  assistantCreateOpen.value = false
  deletingAssistant.value = undefined
  connectorEditorOpen.value = false
  editor.value = undefined
  modelConnectionOpen.value = false
})
watch(() => route.query.q, value => {
  if (summaryInDialog.value) query.value = typeof value === 'string' ? value : ''
})
watch(() => platform.currentUser.id, () => { permissionOpen.value = false; summaryId.value = undefined })
watch([query, () => props.module], () => {
  page.value = 1
})
watch(query, () => {
  if (mode.value === 'tools' && catalog.value) catalog.value.scrollTop = 0
})
watch(() => filtered.value.length, count => { page.value = Math.min(page.value, Math.max(1, Math.ceil(count / pageSize))) })
watch(() => [route.params.id, route.query.tab, props.module], () => {
  if (legacy.value) return
  if (typeof route.params.id !== 'string') return
  const id = route.params.id
  const row = rows.value.find(item => item.id === id)
  if (!row) return
  if (canOpenPermissions(row.id) && ['authorization', 'sharing', 'members'].includes(String(route.query.tab))) openPermissions(row)
  else if (!row.personalModel && (canOperate.value || admin.canViewCapabilities || canEditConnectors.value)) {
    if (route.query.tab === 'configuration' && mode.value === 'workbenches') openEditor('workbench', row)
    else if (route.query.tab === 'configuration' && mode.value === 'models' && canOperate.value) openEditor('model', row)
    else summaryId.value = row.id
  }
}, { immediate: true })
watch(() => [route.query.connection, props.module] as const, ([id]) => {
  if (mode.value !== 'models' || typeof id !== 'string' || !canOperate.value
    || !platform.organizationConnections.some(item => item.id === id && item.type === '模型')) return
  openEditor('model')
  modelDraftConnectionId.value = id
  void router.replace({ name: props.module })
}, { immediate: true })
watch(() => [route.query.modelConnection, props.module] as const, ([id]) => {
  if (mode.value !== 'models' || !admin.canManagePlatform || typeof id !== 'string') return
  if (id === 'new') {
    if (canOperate.value) openEditor('model')
  } else if (platform.organizationConnections.some(item => item.id === id && item.type === '模型')) {
    modelConnectionId.value = id
    modelConnectionOpen.value = true
  }
  void router.replace({ name: props.module, params: route.params, query: { ...route.query, modelConnection: undefined } })
}, { immediate: true })

function clearDetail() {
  if (importSource.value) {
    void router.replace(importSource.value.path)
    return
  }
  if (route.params.id) void router.replace({ name: props.module, query: summaryInDialog.value ? resourceDirectoryQuery() : undefined })
}

function scopeLabel(id: string) {
  const grants = platform.resourceAssignments(id)
  if (grants.some(grant => grant.subject === 'everyone')) {
    const count = platform.capabilityMemberIds(id).length
    return count === platform.users.filter(user => user.status !== 'disabled').length ? '全员' : `已授权 ${count} 人`
  }
  const titles = grants.map(grant => grant.subject === 'department' ? platform.organizationDepartments.find(item => item.id === grant.id)?.name
    : grant.subject === 'group' ? platform.organizationGroups.find(item => item.id === grant.id)?.name
      : platform.users.find(item => item.id === grant.id)?.name).filter(Boolean)
  if (mode.value === 'tools') {
    const roles = new Set(platform.users.flatMap(user => platform.legacyCapabilityRoles(id, user.id).map(role => role.name)))
    titles.push(...[...roles].map(name => `角色 · ${name}`))
  }
  return titles.length > 2 ? `${titles.slice(0, 2).join('、')} 等 ${titles.length} 项` : titles.join('、') || '未分配'
}

function canManageAccess(id: string) {
  return platform.canDistributeResource(id) || (delegatedWorkbench.value && admin.canEditCapabilityMembers(id))
}

function canOpenPermissions(id: string) {
  return canManageAccess(id) && !platform.needsAuthorizationUpgrade(id)
}

function openPermissions(row: Pick<Row, 'id'>) {
  if (!canOpenPermissions(row.id)) return
  permissionId.value = row.id
  permissionOpen.value = true
}

function permissionLabel(row: Row) {
  return mode.value === 'models' && (row.personalModel || !isPortalModel(row)) ? '查看权限' : '管理授权'
}

function resourceDirectoryQuery(id?: string) {
  return { q: query.value || undefined, page: page.value > 1 ? page.value : undefined,
    returnTo: id && id === route.params.id ? importSource.value?.path : undefined }
}

function assistantConfiguration(row: Pick<Row, 'id' | 'pending'>, section?: 'instructions') {
  return { name: 'admin-assistant-configuration', params: { id: row.id }, query: { ...resourceDirectoryQuery(row.id), section: section ?? (row.pending ? 'bindings' : undefined) } }
}

function skillConfiguration(row: Row) {
  return { name: 'admin-skill-configuration', params: { id: row.id }, query: resourceDirectoryQuery(row.id) }
}

function skillDetail(row: Row) {
  return { name: 'admin-skill-detail', params: { id: row.id }, query: resourceDirectoryQuery() }
}

function editConnector(connection: AdminConnection) {
  editingConnector.value = connection
  connectorEditorOpen.value = true
}

function openEditor(kind: NonNullable<typeof editor.value>, row?: Row) {
  form.value = fresh()
  modelDraftConnectionId.value = undefined
  editingId.value = row?.id
  editorError.value = ''
  if (row) {
    Object.assign(form.value, {
      name: row.name, description: row.description,
      risk: row.tool?.risk ?? '常规',
      dependencies: [...(platform.workbenches.find(item => item.id === row.id)?.dependencyIds ?? [])],
    })
  }
  editor.value = kind
}

function modelSaved(model: Resource, created: boolean) {
  if (created) {
    query.value = model.name
    openPermissions(model)
  }
  ElMessage.success(model.status === '未连接' ? '模型配置已保存，待检测' : '模型配置已保存')
}

function saveEditor() {
  const fields = form.value
  const id = editingId.value
  let saved = false
  if (editor.value === 'tool') saved = management.createTool(fields, id)
  else if (editor.value === 'workbench' && id) saved = admin.saveWorkbenchConfiguration(id, { ...fields, dependencyIds: fields.dependencies })
  if (!saved) {
    editorError.value = editor.value === 'tool' ? '请检查工具名称是否已填写或重复。' : '请检查必填项、名称是否重复及关联配置。'
    return
  }
  if (!id && editor.value === 'tool') query.value = fields.name.trim()
  editor.value = undefined
  clearDetail()
  ElMessage.success('已保存')
}

function test(row: Row) {
  if (!admin.testConnection(row.id)) {
    ElMessage.error(platform.organizationResourceIssues(row.id, 'connect').join('；') || '请先启用连接器并检查目标地址。')
    return
  }
  const connection = management.connectors.find(item => item.id === row.id)
  if (connection?.checks?.[0]?.status === '正常') ElMessage.success('模拟连通检测通过')
  else ElMessage.error(connection?.lastError ?? '连接检测异常')
}

async function toggleConnector(row: Row) {
  const enabled = !row.enabled
  if (!enabled) {
    const count = admin.affectedByConnection(row.id).length
    try {
      await ElMessageBox.confirm(`停用后会影响 ${count} 项依赖能力。`, '停用连接器', { type: 'warning' })
    } catch { return }
  }
  if (admin.setConnectionEnabled(row.id, enabled)) ElMessage.success(enabled ? '已启用，可重新检测' : '已停用连接器')
  else ElMessage.error(row.connection?.lastError || platform.organizationResourceIssues(row.id, 'enable').join('；') || '无法更新连接器状态。')
}

function toggle(row: Pick<Row, 'id' | 'name'>, enabled: boolean) {
  if (!management.toggle(row.id, enabled)) ElMessage.error(platform.organizationResourceIssues(row.id, 'enable').join('；') || `无法${enabled ? '启用' : '停用'}「${row.name}」，请检查依赖。`)
  else ElMessage.success(enabled ? '已启用' : '已停用')
}

async function remove(row: Row) {
  try {
    await ElMessageBox.confirm(`确认删除「${row.name}」？关联授权将同时移除。`,
      '删除资源', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' })
  } catch { return }
  if (management.remove(row.id)) {
    if (summaryId.value === row.id) {
      summaryId.value = undefined
      clearDetail()
    }
    ElMessage.success('已删除')
  }
}

const editorTitle = computed(() => editor.value === 'workbench' ? '配置工作台' : editingId.value ? '配置工具' : '添加工具')
const dependentResources = computed(() => platform.resources.filter(item => item.scope === 'organization'))
function discoveryOpen(id: string) {
  return mode.value === 'connectors' ? platform.connectorIsDiscoverable(id)
    : isAssetDiscoverable(platform.resources.find(item => item.id === id) ?? platform.workbenches.find(item => item.id === id) ?? { id })
}

function modelOwnerLabel(id?: string) {
  const member = owner(id)
  return member ? [member.name, member.department].filter(Boolean).join(' · ') : '—'
}

</script>

<template>
  <AdminCapabilitiesView v-if="legacy" />
  <section v-else class="page-surface page-with-control-inset list-page" :aria-label="title">
    <PageHeader :title="title">
      <template v-if="canOperate && ['assistants', 'skills', 'models'].includes(mode)" #actions>
        <el-button v-if="mode === 'assistants'" type="primary" :icon="Plus" @click="assistantCreateOpen = true">新建助理</el-button>
        <el-button v-else-if="mode === 'skills'" type="primary" :icon="Plus" @click="skillImportOpen = true">导入技能</el-button>
        <el-button v-else type="primary" :icon="Plus" @click="openEditor('model')">接入模型</el-button>
      </template>
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar admin-resource-toolbar">
        <el-input v-model="search" class="filter-field admin-list-search" :prefix-icon="Search" :aria-label="`搜索${title}`"
          :placeholder="mode === 'tools' ? '搜索名称、标识或用途' : `搜索${title}`" clearable />
        <span class="admin-list-count" role="status">{{ filtered.length }} {{ mode === 'assistants' ? '个' : '项' }}{{ title }}</span>
      </div>
    </PageHeader>
    <div class="page-body list-column">
      <div class="resource-management list-column">
        <div v-if="visible.length" ref="catalog" class="list-scroll"
          :class="mode === 'tools' ? 'admin-tool-groups' : 'admin-resource-grid'" :aria-label="`${title}目录`">
          <template v-if="mode === 'assistants'">
            <AssistantCard v-for="row in visible" :key="row.id" :name="row.name" :description="row.description"
              kind="助理" :status="row.bindingStatus" :detail="assistantConfiguration(row)" :authorized-count="platform.assistantAuthorizedMemberCount(row.id)"
              :unavailable-reason="row.pending">
              <template #actions>
                <AssistantCardAction v-if="platform.canDistributeResource(row.id)" kind="grant" text="管理授权" :name="row.name" @click="openPermissions(row)" />
                <AssistantCardAction :kind="platform.canEditResourceConfiguration(row.id) ? 'configure' : 'view'" :name="row.name"
                  :text="platform.canEditResourceConfiguration(row.id) ? '配置' : '查看'"
                  :secondary="platform.canDistributeResource(row.id)" :to="assistantConfiguration(row)" />
                <AdminAssistantConversation :assistant-id="row.id" :name="row.name" icon-only />
              </template>
              <template v-if="canOperate" #more>
                <el-dropdown-item @click="deletingAssistant = { id: row.id, name: row.name }">删除</el-dropdown-item>
              </template>
            </AssistantCard>
          </template>
          <template v-else-if="mode === 'skills'">
            <AssistantCard v-for="row in visible" :key="row.id" :name="row.name"
              :description="row.description || '暂无用途说明'" :status="row.bindingStatus" kind="技能" :detail="skillDetail(row)"
              :authorized-count="platform.capabilityMemberIds(row.id, row.allowedUserIds).length"
              :unavailable-reason="row.pending || row.unavailableReason">
              <template #actions>
                <AssistantCardAction v-if="platform.canDistributeResource(row.id)" kind="grant" text="管理授权" :name="row.name" @click="openPermissions(row)" />
                <AssistantCardAction v-if="platform.canEditResourceConfiguration(row.id)" kind="edit" text="编辑技能"
                  :name="row.name" :secondary="platform.canDistributeResource(row.id)" :to="skillConfiguration(row)" />
              </template>
              <template v-if="canOperate" #more>
                <el-dropdown-item v-if="resourceApplicationsEnabled" @click="platform.setAssetDiscoverable(row.id, !discoveryOpen(row.id))">
                  {{ discoveryOpen(row.id) ? '停止开放申请' : '开放申请' }}
                </el-dropdown-item>
                <el-dropdown-item :divided="resourceApplicationsEnabled" class="resource-card-danger" @click="remove(row)">删除</el-dropdown-item>
              </template>
            </AssistantCard>
          </template>
          <template v-else-if="mode === 'models'">
            <ModelCatalogCard v-for="row in visible" :key="row.id" :name="row.name"
              :description="row.description" :identifier="row.personalModel ? undefined : row.modelIdentifier"
              :model-category="row.modelCategory" :capabilities="row.modelCapabilities"
              :supervision="row.personalModel ? { owner: modelOwnerLabel(row.ownerId), usage: management.modelCalls(row.id) } : undefined"
              :status="adminCardStatus(row.status)"
              :unavailable-reason="row.status === '未连接' && row.connection?.status === '异常' ? row.connection.lastError : row.unavailableReason"
              :authorized-count="platform.capabilityMemberIds(row.id, row.allowedUserIds).filter(id => id !== row.ownerId).length"
              :opens-dialog="!row.personalModel" @open="summaryId = row.id">
              <template v-if="canOperate || platform.canDistributeResource(row.id)" #actions>
                <AssistantCardAction v-if="platform.canDistributeResource(row.id)" kind="grant"
                  :text="permissionLabel(row)" :label="permissionLabel(row)" :name="row.name"
                  @click="openPermissions(row)" />
                <AssistantCardAction v-if="canOperate && !row.personalModel" kind="configure" text="配置" label="配置模型" :name="row.name"
                  :secondary="platform.canDistributeResource(row.id)" @click="openEditor('model', row)" />
              </template>
              <template v-if="canOperate" #more>
                <el-dropdown-item @click="toggle(row, !row.enabled)">
                  {{ row.personalModel ? (row.enabled ? '强制停用' : '恢复') : (row.enabled ? '停用' : '启用') }}
                </el-dropdown-item>
                <el-dropdown-item v-if="row.personalModel" divided class="resource-card-danger" @click="remove(row)">删除</el-dropdown-item>
              </template>
            </ModelCatalogCard>
          </template>
          <template v-else-if="mode === 'tools'">
            <section v-for="{ category, items } in toolGroups" :key="category" :aria-label="category">
              <h2 class="admin-tool-heading">{{ category }} <span>{{ items.length }} 项</span></h2>
              <div class="admin-resource-grid">
                <template v-for="row in items" :key="row.id">
                  <ToolCatalogCard v-if="row.tool" :tool="row.tool" opens-dialog :bundle="row.bundle"
                    :status="adminCardStatus(row.status, row.authorization?.pendingMemberIds.length)"
                    :authorized-count="platform.capabilityMemberIds(row.id, row.tool.allowedUserIds).length" @open="summaryId = row.id">
                    <template v-if="row.bundleLocation" #more>
                      <el-dropdown-item @click="router.push(row.bundleLocation)">查看插件来源</el-dropdown-item>
                    </template>
                    <template #actions>
                      <AdminCapabilityCardActions :id="row.id" :name="row.name" :bundle="row.bundle"
                        :pending-member-ids="row.authorization?.pendingMemberIds" :can-authorize="platform.canDistributeResource(row.id)"
                        @authorize="openPermissions(row)" @view="summaryId = row.id" />
                    </template>
                  </ToolCatalogCard>
                </template>
              </div>
            </section>
          </template>
          <template v-else-if="infrastructureCatalog">
            <AssistantCard v-for="row in visible" :key="row.id" compact opens-dialog :name="row.name" :description="row.description"
              :bundle="row.bundle"
              :metadata="row.connection ? `${access.connectorTools(row.id, 'admin').length} 个操作` : undefined"
              :kind="mode === 'workbenches' ? '工作台' : '连接器'"
              :status="adminCardStatus(row.status, row.authorization?.pendingMemberIds.length)"
              :unavailable-reason="row.connection?.status === '异常' ? row.connection.lastError : undefined"
              :authorized-count="platform.capabilityMemberIds(row.id, row.allowedUserIds).length" @open="summaryId = row.id">
              <template v-if="row.connection && row.connection.type !== '模型'" #subtitle>
                <small class="muted">{{ adminConnectorLabels[row.connection.type] }}</small>
              </template>
              <template v-if="row.connection && row.bundleLocation" #more>
                <el-dropdown-item @click="router.push(row.bundleLocation)">查看插件来源</el-dropdown-item>
              </template>
              <template #actions>
                <AdminCapabilityCardActions :id="row.id" :name="row.name" :bundle="row.bundle"
                  :bundle-location="mode === 'workbenches' ? row.bundleLocation : undefined"
                  :pending-member-ids="row.authorization?.pendingMemberIds" :can-authorize="canManageAccess(row.id)"
                  @authorize="openPermissions(row)" @view="summaryId = row.id" />
              </template>
            </AssistantCard>
          </template>
        </div>
        <el-empty v-else :description="`暂无匹配的${title}`" :image-size="80" />
        <el-pagination v-if="mode !== 'tools' && filtered.length > pageSize" v-model:current-page="page" :page-size="pageSize" :total="filtered.length"
          :pager-count="5" layout="prev, pager, next" class="resource-management-pages" />
      </div>
    </div>

    <DeleteByNameDialog v-model="deletingAssistant" kind="助理" :remove="management.remove" />
    <ResourcePermissionDialog :open="permissionOpen" :resource-id="permissionId" via="admin"
      @update:open="value => { permissionOpen = value; if (!value) clearDetail() }" />
    <component :is="summaryInDialog ? ElDialog : ElDrawer" :model-value="!!summary" :title="summary?.name ?? '配置摘要'"
      v-bind="summaryInDialog
        ? { width: 'min(560px, calc(100vw - 24px))', alignCenter: true, appendToBody: true, class: 'organization-dialog' }
        : { size: 'min(520px, 100vw)' }"
      @update:model-value="(value: boolean) => { if (!value) { summaryId = undefined; clearDetail() } }">
      <template v-if="summary">
        <el-alert v-if="summaryBlockers.length" :title="summaryBlockers.join('；')" type="warning" :closable="false" show-icon />
        <p v-if="optionalIssues.length" class="muted">可选功能待处理 · {{ optionalIssues.join('；') }}</p>
        <el-descriptions :column="1" border>
          <template v-if="summaryTool">
            <el-descriptions-item label="状态">{{ summaryTool.status === '可用' ? '已启用' : summaryTool.status === '停用' ? '已停用' : '暂不可用' }}</el-descriptions-item>
            <el-descriptions-item label="分类">{{ summary.toolCategory }}</el-descriptions-item>
            <el-descriptions-item label="标识">{{ summaryTool.toolIdentifier?.trim() || summaryTool.id }}</el-descriptions-item>
            <template v-if="summaryTool.businessApiOperation">
              <el-descriptions-item label="业务 API 操作">
                {{ summaryTool.businessApiOperation.method }} {{ summaryTool.businessApiOperation.path }}
              </el-descriptions-item>
              <el-descriptions-item label="连接器">
                <RouterLink v-if="summaryToolConnection" :to="{ name: 'admin-connectors', params: { id: summaryToolConnection.id } }">{{ summaryToolConnection.name }}</RouterLink>
                <span v-else>{{ summaryTool.connectionId ? '连接器已删除' : '待绑定' }}</span>
              </el-descriptions-item>
            </template>
            <el-descriptions-item label="风险">{{ summaryTool.risk ?? '常规' }}</el-descriptions-item>
            <el-descriptions-item label="获授权人数">{{ platform.capabilityMemberIds(summaryTool.id, summaryTool.allowedUserIds).length }} 人</el-descriptions-item>
          </template>
          <el-descriptions-item v-else-if="summary.bindingStatus" label="状态">{{ summary.bindingStatus }}</el-descriptions-item>
          <el-descriptions-item v-else-if="!companyCatalog && summary.status" label="状态">{{ summary.status }}</el-descriptions-item>
          <el-descriptions-item v-if="summary.ownerId && !limitedWorkbenchSummary" label="归属">{{ summary.scope === 'organization' ? '企业组织' : owner(summary.ownerId)?.name ?? '—' }}</el-descriptions-item>
          <el-descriptions-item v-if="mode === 'models'" label="模型类型">{{ modelCategories[modelCategoryOf(summary)].label }}</el-descriptions-item>
          <el-descriptions-item label="用途">{{ summary.description || '—' }}</el-descriptions-item>
          <el-descriptions-item v-if="!limitedWorkbenchSummary && (mode !== 'models' || isPortalModel(summary))" label="使用范围">{{ scopeLabel(summary.id) }}</el-descriptions-item>
          <el-descriptions-item v-if="mode === 'assistants'" label="资源绑定">
            {{ summaryBindings.join('、') || '未绑定资源' }}
          </el-descriptions-item>
          <el-descriptions-item v-if="instructionPreview" label="指令摘要">{{ instructionPreview }}</el-descriptions-item>
          <el-descriptions-item v-if="summaryPackage" label="来源资产包">
            <RouterLink :to="importSource?.receipt.id === summaryPackage.id ? importSource.path : { name: 'admin-business-assets', params: { id: summaryPackage.id } }">
              {{ summaryPackage.name }} · v{{ summaryPackage.version }}
            </RouterLink>
          </el-descriptions-item>
          <el-descriptions-item v-if="summary.bundle && !limitedWorkbenchSummary" label="来源 Bundle">
            <AdminBundleSource :bundle="summary.bundle" />
          </el-descriptions-item>
          <template v-if="mode === 'connectors' && summary.connection && summary.connection.type !== '模型'">
            <el-descriptions-item label="连接类型">{{ adminConnectorLabels[summary.connection.type] }}</el-descriptions-item>
            <el-descriptions-item v-if="summary.connection.mcpConfig" label="连接方式">{{ mcpTransportLabels[summary.connection.mcpConfig.transport] }}</el-descriptions-item>
            <el-descriptions-item v-if="summary.connection.mcpConfig?.transport === 'stdio'" label="启动程序">{{ summary.connection.mcpConfig.command }}</el-descriptions-item>
            <el-descriptions-item v-else label="目标地址">{{ summary.connection.endpoint }}</el-descriptions-item>
            <el-descriptions-item label="凭据">{{ connectionCredentialLabel(summary.connection) }}</el-descriptions-item>
          </template>
          <el-descriptions-item v-else-if="summary.connection" label="连接">{{ summary.connection.name }} · {{ summary.connection.status }}</el-descriptions-item>
        </el-descriptions>
        <p v-if="platform.needsAuthorizationUpgrade(summary.id)" role="status">请先在卡片上升级授权版本，再管理授权范围。</p>
        <div class="resource-editor-actions"
          v-if="canOperate || canEditConnectors || canOpenPermissions(summary.id)">
          <el-button v-if="canOpenPermissions(summary.id)" type="primary" @click="openPermissions(summary)">{{ permissionLabel(summary) }}</el-button>
          <el-button v-if="summaryTool?.deployment && (canOperate || platform.canManagePackageAsset(summary.id))" @click="openEditor('tool', summary)">配置工具</el-button>
          <el-button v-if="summaryTool && canOperate" :disabled="summaryTool.status === '停用' && enableBlockers.length > 0" @click="toggle(summaryTool, summaryTool.status === '停用')">
            {{ summaryTool.status === '停用' ? '启用' : '停用' }}
          </el-button>
          <RouterLink v-if="mode === 'assistants' && summary.scope === 'organization' && platform.canEditResourceConfiguration(summary.id)"
            :to="assistantConfiguration(summary)" class="el-button">配置</RouterLink>
          <AdminAssistantConversation v-if="mode === 'assistants'" :assistant-id="summary.id" :name="summary.name" />
          <RouterLink v-if="mode === 'skills' && summary.scope === 'organization' && platform.canEditResourceConfiguration(summary.id)"
            :to="skillConfiguration(summary)" class="el-button">编辑</RouterLink>
          <el-button v-if="mode === 'workbenches' && canOperate" @click="openEditor('workbench', summary)">配置工作台</el-button>
          <el-button v-if="mode === 'workbenches' && canOperate" :disabled="!summary.enabled && enableBlockers.length > 0"
            @click="toggle(summary, !summary.enabled)">{{ summary.enabled ? '停用' : '启用' }}</el-button>
          <template v-if="canEditConnectors">
            <el-button :disabled="(!summary.enabled && !summary.connection?.mcpConfig) || testBlockers.length > 0" @click="test(summary)">测试连接</el-button>
            <el-button v-if="summary.connection" @click="editConnector(summary.connection)">编辑连接器</el-button>
            <el-button :disabled="!!summary.connection?.deployment && !summary.enabled && enableBlockers.length > 0"
              @click="toggleConnector(summary)">{{ summary.enabled ? '停用' : '启用' }}</el-button>
          </template>
          <el-button v-if="resourceApplicationsEnabled && infrastructureCatalog && canOperate"
            @click="platform.setAssetDiscoverable(summary.id, !discoveryOpen(summary.id))">
            {{ discoveryOpen(summary.id) ? '停止开放申请' : '开放申请' }}
          </el-button>
          <el-button v-if="mode === 'connectors' && canOperate" type="danger" plain @click="remove(summary)">删除</el-button>
        </div>
      </template>
    </component>

    <AssistantCreateDialog v-if="canOperate && mode === 'assistants'" v-model="assistantCreateOpen" scope="organization"
      @created="id => router.push(assistantConfiguration({ id }, 'instructions'))" />
    <SkillImportDialog v-if="canOperate && mode === 'skills'" v-model="skillImportOpen" via="admin"
      @imported="query = ''; page = 1" />

    <AdminConnectorDialog v-if="canEditConnectors" v-model="connectorEditorOpen" :connection="editingConnector"
      @update:model-value="value => { if (!value) clearDetail() }" />
    <AdminModelAccessDialog v-if="mode === 'models' && canOperate" :model-value="editor === 'model'" :model-id="editingId"
      :connection-id="modelDraftConnectionId" @saved="modelSaved"
      @update:model-value="value => { if (!value) { editor = undefined; clearDetail() } }" />
    <el-dialog :model-value="!!editor && editor !== 'model'" :title="editorTitle" width="min(550px, 94vw)" destroy-on-close
      @update:model-value="(value: boolean) => { if (!value) { editor = undefined; clearDetail() } }">
      <el-form label-position="top" @submit.prevent="saveEditor">
        <el-form-item :label="editor === 'tool' ? '工具名称' : '名称'" required>
          <el-input v-model="form.name" maxlength="60" placeholder="输入名称" />
        </el-form-item>
        <template v-if="editor === 'tool'">
          <el-form-item label="用途说明"><el-input v-model="form.description" type="textarea" :rows="3" maxlength="400" /></el-form-item>
          <el-form-item label="风险等级">
            <el-select v-model="form.risk" aria-label="风险等级">
              <el-option label="常规" value="常规" /><el-option label="高敏" value="高敏" />
            </el-select>
          </el-form-item>
          <p v-if="!editingId" class="muted">保存后默认为停用，可在目录启用和授权。</p>
        </template>
        <template v-if="editor === 'workbench'">
          <el-form-item label="用途说明"><el-input v-model="form.description" type="textarea" :rows="3" maxlength="400" /></el-form-item>
          <el-form-item label="依赖资源">
            <el-select v-model="form.dependencies" filterable multiple clearable placeholder="选择依赖资源">
              <el-option v-for="item in dependentResources" :key="item.id" :value="item.id" :label="item.type + ' · ' + item.name" />
            </el-select>
          </el-form-item>
        </template>
        <p v-if="editorError" role="alert" class="resource-form-error">{{ editorError }}</p>
      </el-form>
      <template #footer>
        <el-button @click="editor = undefined; clearDetail()">取消</el-button>
        <el-button type="primary" @click="saveEditor">保存</el-button>
      </template>
    </el-dialog>
    <AdminModelConnectionDialog v-if="mode === 'models' && admin.canManagePlatform" v-model="modelConnectionOpen"
      :connection-id="modelConnectionId" />
  </section>
</template>

<style scoped>
.resource-management { container-type: inline-size; gap: 14px; }
.admin-tool-groups { display: grid; gap: 24px; padding-block-end: 10px; }
.admin-tool-heading { display: flex; align-items: baseline; gap: 8px; margin: 0 0 8px; font-size: 15px; font-weight: 650; }
.admin-tool-heading span { color: var(--text-secondary); font-size: 12px; font-weight: 400; }
.resource-editor-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.resource-management-pages { align-self: flex-end; }
:global(.el-dropdown-menu__item.resource-card-danger) { color: var(--el-color-danger-dark-2); }
:global(.el-dropdown-menu__item.resource-card-danger:is(:hover, :focus)) {
  color: var(--el-color-danger-dark-2);
  background-color: var(--el-color-danger-light-9);
}
.resource-editor-actions { margin: 12px 0; }
.resource-form-error { color: var(--el-color-danger); }
</style>
