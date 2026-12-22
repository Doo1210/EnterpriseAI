<script setup lang="ts">
import { useListPaging } from '@/useListPaging'
import ListPagination from '@/components/ListPagination.vue'
import ModelCatalogCard from '@/components/ModelCatalogCard.vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ElDescriptions, ElDescriptionsItem, ElDialog, ElDrawer, ElMessage,
} from 'element-plus'
import { Plus, Search } from 'lucide-vue-next'
import AdminAssistantConversation from '@/components/AdminAssistantConversation.vue'
import AdminCapabilityMenu from '@/components/AdminCapabilityMenu.vue'
import AdminCapabilityCardActions from '@/components/AdminCapabilityCardActions.vue'
import AssistantCard from '@/components/AssistantCard.vue'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import AssistantCreateDialog from '@/components/AssistantCreateDialog.vue'
import DeleteByNameDialog, { type DeleteTarget } from '@/components/DeleteByNameDialog.vue'
import ModelAccessDialog from '@/components/ModelAccessDialog.vue'
import AdminModelConnectionDialog from '@/components/AdminModelConnectionDialog.vue'
import PageHeader from '@/components/PageHeader.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import ToolCatalogCard from '@/components/ToolCatalogCard.vue'
import SkillImportDialog from '@/components/SkillImportDialog.vue'
import { useAdminListQuery } from '@/adminListQuery'
import { packageSource } from '@/assetImportDetail'
import { resourceBindingState } from '@/resourceCard'
import { adminCardStatus, adminEnabledStatus, adminModelStatus } from '@/adminCatalogs'
import { isPortalModel, modelCategories, modelCategoryOf, type ModelCategory } from '@/modelConfiguration'
import { pluginFeatureId } from '@/pluginPackage'
import { resourceModules, type ResourceModule } from '@/resourceGovernance'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { activeCapabilityVersion, capabilityConnectionId, type AdminConnection, type AdminPlugin } from '@/stores/organizationAdminData'
import { usePlatformStore, type Resource } from '@/stores/platform'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { isAssetDiscoverable, resourceApplicationsEnabled } from '@/assetAccess'
import { catalogTools, groupTools, matchesTool, toolSection, toolTabs, type CatalogTool, type ToolSection } from '@/toolCatalog'
import { organizationExtensions } from '@/extensionCatalog'
import FilterTabs from '@/components/FilterTabs.vue'

const props = defineProps<{ module: ResourceModule }>()
const platform = usePlatformStore()
const admin = useOrganizationAdminStore()
const management = useResourceManagementStore()
const route = useRoute()
const router = useRouter()
const title = computed(() => resourceModules[props.module])
const mode = computed(() => props.module.slice('admin-'.length))
const canOperate = computed(() => admin.isAdmin)
const canConfigureModels = computed(() => mode.value === 'models' && admin.canVisitAdmin('admin-models'))
const companyCatalog = computed(() => mode.value === 'assistants' || mode.value === 'skills')
const infrastructureCatalog = computed(() => mode.value === 'workbenches' || mode.value === 'connectors')
const capabilityCatalog = computed(() => infrastructureCatalog.value || mode.value === 'tools')
const { field } = useAdminListQuery()
const query = field('q')
const requestedTab = field('tab')
const toolTab = computed({
  get: () => toolTabs.find(item => item.value === requestedTab.value)?.value ?? '',
  set: (value: string) => { requestedTab.value = value },
})

interface Row {
  id: string
  name: string
  icon?: string
  description: string
  modelCategory?: ModelCategory
  modelIdentifier?: string
  modelCapabilities?: Resource['modelCapabilities']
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
  tool?: CatalogTool
  toolGroup?: ToolSection
}
function bindingFields(item: Parameters<typeof resourceBindingState>[0]) {
  const { current, pending } = resourceBindingState(item)
  return { bindingStatus: current, pending: pending.join('、') }
}
const addedModels = ref(new Set<string>())
const rows = computed<Row[]>(() => {
  switch (mode.value) {
    case 'workbenches': return platform.workbenches.filter(item => admin.canViewCapabilities || admin.canEditCapabilityMembers(item.id)).map(item => {
      const enabled = item.status === 'active'
      return { ...item, enabled, status: adminEnabledStatus(enabled),
        bundle: management.sourceBundleFor(item.id) }
    })
    case 'assistants': return platform.organizationAssistants
      .map(item => ({ ...item, ownerId: platform.assistantOwner(item), ...bindingFields(item) }))
    case 'skills': return management.skills.filter(item => item.scope === 'organization')
      .map(item => ({ ...item, ownerId: platform.skillOwner(item), ...bindingFields(item) }))
    case 'models': return management.models.slice()
      .sort((a, b) => Number(addedModels.value.has(b.id)) - Number(addedModels.value.has(a.id)))
      .map(item => {
        const connection = platform.organizationConnections.find(connection => connection.id === capabilityConnectionId(item))
        const status = adminModelStatus(item.status, connection)
        return { ...item, status: item.modelChecked === false && status === '未连接' ? '待检测' : status,
          enabled: item.status !== '停用', connection }
      })
    case 'tools': {
      return catalogTools(management.tools, organizationExtensions(platform)).map(tool => ({
        ...tool, tool, toolGroup: toolSection(tool),
        bundle: tool.builtInTool ? undefined : management.sourceBundleFor(tool.extension?.id ?? tool.id),
      }))
    }
    case 'connectors': {
      const instances = new Map(management.connectors.map(item => [item.id, item]))
      const applications = platform.connectorApplications
      const cards = applications.map(info => connectorRow(instances.get(info.id)!, info))
      // 从插件详情直接查看配套实例时，保留该实例的管理入口。
      const linked = instances.get(String(route.params.id))
      if (linked && !applications.some(item => item.id === linked.id)) cards.push(connectorRow(linked))
      return cards
    }
    default: return []
  }
})
function connectorRow(item: AdminConnection, info?: { name: string; description: string }): Row {
  const bundle = management.sourceBundleFor(item.id)
  const feature = bundle?.packageManifests?.[bundle.version]?.features.find(feature =>
    feature.id === item.id || pluginFeatureId(bundle.id, feature.id) === item.id)
  const description = item.connectorSample === undefined ? feature?.description || info?.description : info?.description
  return { ...item, name: info?.name ?? item.name, description: description || item.description || feature?.description || '',
    enabled: item.status !== '已停用', bundle, connection: item }
}
const owner = (id?: string) => platform.users.find(user => user.id === id)
const filtered = computed(() => rows.value.filter(row => {
  const term = query.value.trim().toLowerCase()
  if (row.tool) return matchesTool(row.tool, term, toolTab.value)
  const user = owner(row.ownerId)
  return !term || [row.name, row.description, row.bundle?.name, row.bundle?.id, row.modelIdentifier, user?.name,
    row.connection?.name, row.connection?.endpoint].some(value => value?.toLowerCase().includes(term))
}))

const paging = useListPaging({
  directory: () => props.module, total: () => filtered.value.length, filters: () => [query.value, toolTab.value], routePage: true,
})
const matchingGroups = computed(() => mode.value === 'tools' ? groupTools(filtered.value, row => row.toolGroup!) : [])
const ordered = computed(() => mode.value === 'tools' ? matchingGroups.value.flatMap(group => group.items) : filtered.value)
const visible = computed(() => {
  const items = paging.slice(ordered.value)
  return items.map(row => ({
    ...row,
    authorization: row.bundle ? management.bundleAuthorization(row.tool?.extension?.id ?? row.id, row.bundle) : undefined,
  }))
})
const toolGroups = computed(() => {
  const totals = new Map(matchingGroups.value.map(group => [group.key, group.items.length]))
  return groupTools(visible.value, row => row.toolGroup!).map(group => ({ ...group, total: totals.get(group.key) }))
})
const permissionId = ref('')
const permissionOpen = ref(false)
const summaryId = ref<string>()
const summary = computed(() => rows.value.find(row => row.id === summaryId.value))
const summaryAssistant = computed(() => platform.assistants.find(item => item.id === summary.value?.id))
const summaryBlockers = computed(() => summary.value ? platform.organizationResourceIssues(summary.value.id) : [])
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
  const deployment = summaryAssistant.value?.deployment
    ?? summarySkill.value?.deployment ?? summary.value.connection?.deployment ?? platform.resources.find(item => item.id === summary.value?.id)?.deployment
  if (deployment?.kind === 'asset') return platform.businessAssetImports.find(item => item.packageId === deployment.packageId)
})
const summaryBindings = computed(() => {
  const agent = summaryAssistant.value
  return agent ? agent.resourceIds.map(id => {
    const resource = platform.resources.find(item => item.id === id)
    const connection = management.connectors.find(item => item.id === id)
    const instance = platform.extensionInstances.get(id)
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
const editor = ref<'model' | 'workbench'>()
const editingId = ref<string>()
const editorError = ref('')
const fresh = () => ({
  name: '', description: '', dependencies: [] as string[],
})
const form = ref(fresh())
const modelDraftConnectionId = ref<string>()
const modelConnectionOpen = ref(false)
const modelConnectionId = ref('')
watch(() => props.module, () => {
  permissionOpen.value = false
  summaryId.value = undefined
  assistantCreateOpen.value = false
  deletingAssistant.value = undefined
  editor.value = undefined
  modelConnectionOpen.value = false
})
watch(() => platform.currentUser.id, () => { permissionOpen.value = false; summaryId.value = undefined })
watch(() => [route.params.id, route.query.tab, props.module], () => {
  if (typeof route.params.id !== 'string') return
  const id = route.params.id
  const row = rows.value.find(item => item.id === id)
  if (mode.value === 'tools' && !row && management.tools.some(tool => tool.id === id && tool.builtInTool)) {
    // 历史演示工具的授权链接回到只读清单。
    void router.replace({ name: props.module, params: { id: '' }, query: { tab: 'builtin' } })
    return
  }
  if (!row) return
  if (canOpenPermissions(row) && ['authorization', 'sharing', 'members'].includes(String(route.query.tab))) openPermissions(row)
  else if (capabilityCatalog.value) {
    if (row.connection?.connectorSample === 'dependency' && !platform.connectorApplications.some(item => item.id === id)) return
    if (route.query.tab === 'configuration' && mode.value === 'workbenches' && canOperate.value) openEditor('workbench', row)
    else {
      // 旧详情链接和插件、MCP 的反向链接直接定位目录卡片。
      void router.replace({ name: props.module, params: { id: '' }, query: { q: row.name } })
    }
  } else if (canOperate.value || admin.canViewCapabilities) {
    if (route.query.tab === 'configuration' && canConfigureModels.value) openEditor('model', row)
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
  if (mode.value !== 'models' || !admin.isAdmin || typeof id !== 'string') return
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
  if (route.params.id) void router.replace({ name: props.module, query: capabilityCatalog.value ? resourceDirectoryQuery() : undefined })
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
  return titles.length > 2 ? `${titles.slice(0, 2).join('、')} 等 ${titles.length} 项` : titles.join('、') || '未分配'
}

function canOpenPermissions({ id, tool }: Pick<Row, 'id' | 'tool'>) {
  return !tool?.builtInTool && platform.canDistributeResource(id) && !platform.needsAuthorizationUpgrade(id)
}

function openPermissions(row: Pick<Row, 'id' | 'tool'>) {
  if (!canOpenPermissions(row)) return
  permissionId.value = row.id
  permissionOpen.value = true
}

function permissionLabel(row: Row) {
  return mode.value === 'models' && !isPortalModel(row) ? '查看权限' : '管理授权'
}

function resourceDirectoryQuery(id?: string) {
  return { q: query.value || undefined, page: paging.page > 1 ? paging.page : undefined,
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

function openEditor(kind: NonNullable<typeof editor.value>, row?: Row) {
  form.value = fresh()
  modelDraftConnectionId.value = undefined
  editingId.value = row?.id
  editorError.value = ''
  if (row) {
    Object.assign(form.value, {
      name: row.name, description: row.description,
      dependencies: [...(platform.workbenches.find(item => item.id === row.id)?.dependencyIds ?? [])],
    })
  }
  editor.value = kind
}

function modelSaved(model: Resource, created: boolean, ids: string[]) {
  if (!created) return
  addedModels.value = new Set(ids)
  query.value = ''
  paging.go(1)
  if (ids.length === 1 && isPortalModel(model)) openPermissions(model)
}

function saveEditor() {
  const fields = form.value
  const id = editingId.value
  if (editor.value !== 'workbench' || !id) return
  if (!admin.saveWorkbenchConfiguration(id, { ...fields, dependencyIds: fields.dependencies })) {
    editorError.value = '请检查必填项、名称是否重复及关联配置。'
    return
  }
  editor.value = undefined
  clearDetail()
  ElMessage.success('已保存')
}

const dependentResources = computed(() => platform.resources.filter(item => item.scope === 'organization'))
function discoveryOpen(id: string) {
  return isAssetDiscoverable(platform.resources.find(item => item.id === id) ?? { id })
}

</script>

<template>
  <section class="page-surface page-with-control-inset list-page" :aria-label="title">
    <PageHeader :title="title">
      <template v-if="canOperate && ['assistants', 'skills', 'models'].includes(mode)" #actions>
        <el-button v-if="mode === 'assistants'" type="primary" :icon="Plus" @click="assistantCreateOpen = true">新建助理</el-button>
        <el-button v-else-if="mode === 'skills'" type="primary" :icon="Plus" @click="skillImportOpen = true">导入技能</el-button>
        <el-button v-else type="primary" :icon="Plus" @click="openEditor('model')">接入模型</el-button>
      </template>
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar admin-resource-toolbar">
        <FilterTabs v-if="mode === 'tools'" v-model="toolTab" :options="toolTabs" label="工具来源" />
        <el-input v-model="query" class="filter-field admin-list-search" :prefix-icon="Search" :aria-label="`搜索${title}`"
          :placeholder="mode === 'tools' ? '搜索工具或扩展' : `搜索${title}`" clearable />
        <span class="admin-list-count" role="status">{{ filtered.length }} {{ mode === 'assistants' ? '个' : '项' }}{{ title }}</span>
      </div>
    </PageHeader>
    <div class="page-body list-column">
      <div class="resource-management list-column">
        <div v-if="visible.length" :ref="paging.bind" class="list-scroll"
          :class="mode === 'tools' ? 'admin-tool-groups tool-catalog-groups' : 'admin-resource-grid'" :aria-label="`${title}目录`">
          <template v-if="mode === 'assistants'">
            <AssistantCard v-for="row in visible" :key="row.id" :name="row.name" :description="row.description"
              kind="助理" :assistant-icon-id="row.icon" :status="row.bindingStatus" :detail="assistantConfiguration(row)" :authorized-count="platform.assistantAuthorizedMemberCount(row.id)"
              :unavailable-reason="row.bindingStatus === '已停用' ? undefined : row.pending">
              <template #actions>
                <AssistantCardAction v-if="platform.canDistributeResource(row.id)" kind="grant" text="管理授权" :name="row.name" @click="openPermissions(row)" />
                <AssistantCardAction kind="configure" :name="row.name" text="配置"
                  :secondary="platform.canDistributeResource(row.id)" :to="assistantConfiguration(row)" />
                <AdminAssistantConversation :assistant-id="row.id" :name="row.name" icon-only />
              </template>
              <template v-if="canOperate" #more>
                <AdminCapabilityMenu :id="row.id" :name="row.name" :manage="() => openPermissions(row)" @verify-name="deletingAssistant = $event" />
              </template>
            </AssistantCard>
          </template>
          <template v-else-if="mode === 'skills'">
            <AssistantCard v-for="row in visible" :key="row.id" :name="row.name"
              :description="row.description || '暂无用途说明'" :status="row.bindingStatus" kind="技能" :detail="skillDetail(row)"
              :authorized-count="platform.capabilityMemberIds(row.id, row.allowedUserIds).length"
              :unavailable-reason="row.bindingStatus === '已停用' ? undefined : row.pending || row.unavailableReason">
              <template #actions>
                <AssistantCardAction v-if="platform.canDistributeResource(row.id)" kind="grant" text="管理授权"
                  :name="row.name" @click="openPermissions(row)" />
                <AssistantCardAction v-if="platform.canEditResourceConfiguration(row.id)" kind="edit" text="编辑"
                  :name="row.name" :secondary="platform.canDistributeResource(row.id)" :to="skillConfiguration(row)" />
              </template>
              <template v-if="canOperate" #more>
                <el-dropdown-item v-if="resourceApplicationsEnabled" @click="platform.setAssetDiscoverable(row.id, !discoveryOpen(row.id))">
                  {{ discoveryOpen(row.id) ? '停止开放申请' : '开放申请' }}
                </el-dropdown-item>
                <AdminCapabilityMenu :id="row.id" :name="row.name" :manage="() => openPermissions(row)" />
              </template>
            </AssistantCard>
          </template>
          <template v-else-if="mode === 'models'">
            <ModelCatalogCard v-for="row in visible" :key="row.id" :name="row.name"
              :opens-dialog="canConfigureModels" @open="openEditor('model', row)"
              :description="row.description" :identifier="row.modelIdentifier"
              :model-category="row.modelCategory" :capabilities="row.modelCapabilities"
              :status="adminCardStatus(row.status)"
              :unavailable-reason="row.status === '未连接' && row.connection?.status === '异常' ? row.connection.lastError : row.unavailableReason"
              :authorized-count="platform.capabilityMemberIds(row.id, row.allowedUserIds).filter(id => id !== row.ownerId).length">
              <template v-if="canOperate || platform.canDistributeResource(row.id)" #actions>
                <AssistantCardAction v-if="platform.canDistributeResource(row.id)" kind="grant"
                  :text="permissionLabel(row)" :label="permissionLabel(row)" :name="row.name"
                  @click="openPermissions(row)" />
                <AssistantCardAction v-if="canConfigureModels" kind="configure" text="配置" label="配置模型" :name="row.name"
                  :secondary="platform.canDistributeResource(row.id)" @click="openEditor('model', row)" />
              </template>
              <template v-if="canOperate" #more>
                <AdminCapabilityMenu :id="row.id" :name="row.name" :manage="() => openPermissions(row)" />
              </template>
            </ModelCatalogCard>
          </template>
          <template v-else-if="mode === 'tools'">
            <section v-for="group in toolGroups" :key="group.key" :aria-label="group.title">
              <div v-if="toolTab !== 'independent'" class="admin-tool-heading">
                <h2>{{ group.title }}</h2>
                <span>{{ group.total }} 项</span>
                <el-tag v-if="group.extension" size="small" effect="plain" disable-transitions>{{ group.extension.category.label }}</el-tag>
              </div>
              <div class="tool-catalog-grid">
                <template v-for="row in group.items" :key="row.id">
                  <ToolCatalogCard v-if="row.tool?.builtInTool" :tool="row.tool" />
                  <ToolCatalogCard v-else-if="row.tool" :tool="row.tool" :bundle="row.bundle"
                    :status="adminCardStatus(row.status, row.authorization?.pendingMemberIds.length)"
                    :authorized-count="platform.bundleAuthorizedMemberIds(row.tool.extension?.id ?? row.id).length">
                    <template v-if="canOperate && !row.tool.extension" #more>
                      <AdminCapabilityMenu application :id="row.id" :name="row.name" :manage="() => openPermissions(row)" />
                    </template>
                    <template #actions>
                      <AdminCapabilityCardActions :id="row.id" :name="row.name" :bundle="row.bundle"
                        :extension="row.tool.extension" :pending-member-ids="row.authorization?.pendingMemberIds"
                        @authorize="openPermissions(row)" />
                    </template>
                  </ToolCatalogCard>
                </template>
              </div>
            </section>
          </template>
          <template v-else-if="infrastructureCatalog">
            <AssistantCard v-for="row in visible" :key="row.id" compact :name="row.name" :description="row.description"
              :bundle="row.bundle" :current-version="row.bundle ? undefined : activeCapabilityVersion(row)"
              :kind="mode === 'workbenches' ? '工作台' : '连接器'" :connector-id="row.id"
              :status="adminCardStatus(row.status, row.authorization?.pendingMemberIds.length)"
              :unavailable-reason="row.connection?.status === '异常' ? row.connection.lastError : undefined"
              :authorized-count="platform.bundleAuthorizedMemberIds(row.id).length">
              <template v-if="canOperate" #more>
                <AdminCapabilityMenu application :id="row.id" :name="row.name" :manage="() => openPermissions(row)" />
              </template>
              <template #actions>
                <AdminCapabilityCardActions :id="row.id" :name="row.name" :bundle="row.bundle"
                  :pending-member-ids="row.authorization?.pendingMemberIds" @authorize="openPermissions(row)" />
              </template>
            </AssistantCard>
          </template>
        </div>
        <el-empty v-else :description="`暂无匹配的${title}`" :image-size="80" />
        <ListPagination :paging="paging" />
      </div>
    </div>

    <DeleteByNameDialog v-model="deletingAssistant" kind="助理" enterprise :remove="management.remove" />
    <ResourcePermissionDialog :open="permissionOpen" :resource-id="permissionId" via="admin"
      @update:open="value => { permissionOpen = value; if (!value) clearDetail() }" />
    <ElDrawer :model-value="!!summary" :title="summary?.name ?? '配置摘要'" size="min(520px, 100vw)"
      @update:model-value="(value: boolean) => { if (!value) { summaryId = undefined; clearDetail() } }">
      <template v-if="summary">
        <el-alert v-if="summaryBlockers.length" :title="summaryBlockers.join('；')" type="warning" :closable="false" show-icon />
        <p v-if="optionalIssues.length" class="muted">可选功能待处理 · {{ optionalIssues.join('；') }}</p>
        <el-descriptions :column="1" border>
          <el-descriptions-item v-if="summary.bindingStatus" label="状态">{{ summary.bindingStatus }}</el-descriptions-item>
          <el-descriptions-item v-else-if="!companyCatalog && summary.status" label="状态">{{ summary.status }}</el-descriptions-item>
          <el-descriptions-item v-if="summary.ownerId" label="归属">{{ summary.scope === 'organization' ? '企业组织' : owner(summary.ownerId)?.name ?? '—' }}</el-descriptions-item>
          <el-descriptions-item v-if="mode === 'models'" label="模型类型">{{ modelCategories[modelCategoryOf(summary)].label }}</el-descriptions-item>
          <el-descriptions-item label="用途">{{ summary.description || '—' }}</el-descriptions-item>
          <el-descriptions-item v-if="mode !== 'models' || isPortalModel(summary)" label="使用范围">{{ scopeLabel(summary.id) }}</el-descriptions-item>
          <el-descriptions-item v-if="mode === 'assistants'" label="资源绑定">
            {{ summaryBindings.join('、') || '未绑定资源' }}
          </el-descriptions-item>
          <el-descriptions-item v-if="instructionPreview" label="指令摘要">{{ instructionPreview }}</el-descriptions-item>
          <el-descriptions-item v-if="summaryPackage" label="来源资产包">
            <RouterLink :to="importSource?.receipt.id === summaryPackage.id ? importSource.path : { name: 'admin-business-assets', params: { id: summaryPackage.id } }">
              {{ summaryPackage.name }} · v{{ summaryPackage.version }}
            </RouterLink>
          </el-descriptions-item>
          <el-descriptions-item v-if="summary.connection" label="连接">{{ summary.connection.name }} · {{ summary.connection.status }}</el-descriptions-item>
        </el-descriptions>
        <div class="resource-editor-actions" v-if="canOperate || canOpenPermissions(summary)">
          <el-button v-if="canOpenPermissions(summary)" type="primary" @click="openPermissions(summary)">{{ permissionLabel(summary) }}</el-button>
          <RouterLink v-if="mode === 'assistants' && summary.scope === 'organization' && platform.canEditResourceConfiguration(summary.id)"
            :to="assistantConfiguration(summary)" class="el-button">配置</RouterLink>
          <AdminAssistantConversation v-if="mode === 'assistants'" :assistant-id="summary.id" :name="summary.name" />
          <RouterLink v-if="mode === 'skills' && summary.scope === 'organization' && platform.canEditResourceConfiguration(summary.id)"
            :to="skillConfiguration(summary)" class="el-button">编辑</RouterLink>
        </div>
      </template>
    </ElDrawer>

    <AssistantCreateDialog v-if="canOperate && mode === 'assistants'" v-model="assistantCreateOpen" scope="organization"
      @created="id => router.push(assistantConfiguration({ id }, 'instructions'))" />
    <SkillImportDialog v-if="canOperate && mode === 'skills'" v-model="skillImportOpen" via="admin"
      @imported="query = ''" />

    <ModelAccessDialog admin v-if="canConfigureModels" :model-value="editor === 'model'" :model-id="editingId"
      :connection-id="modelDraftConnectionId" @saved="modelSaved"
      @update:model-value="value => { if (!value) { editor = undefined; clearDetail() } }" />
    <el-dialog :model-value="editor === 'workbench'" title="配置工作台" width="min(550px, 94vw)" destroy-on-close
      @update:model-value="(value: boolean) => { if (!value) { editor = undefined; clearDetail() } }">
      <el-form label-position="top" @submit.prevent="saveEditor">
        <el-form-item label="名称" required>
          <el-input v-model="form.name" maxlength="60" placeholder="输入名称" />
        </el-form-item>
        <el-form-item label="用途说明"><el-input v-model="form.description" type="textarea" :rows="3" maxlength="400" /></el-form-item>
        <el-form-item label="依赖资源">
          <el-select v-model="form.dependencies" filterable multiple clearable placeholder="选择依赖资源">
            <el-option v-for="item in dependentResources" :key="item.id" :value="item.id" :label="item.type + ' · ' + item.name" />
          </el-select>
        </el-form-item>
        <p v-if="editorError" role="alert" class="resource-form-error">{{ editorError }}</p>
      </el-form>
      <template #footer>
        <el-button @click="editor = undefined; clearDetail()">取消</el-button>
        <el-button type="primary" @click="saveEditor">保存</el-button>
      </template>
    </el-dialog>
    <AdminModelConnectionDialog v-if="mode === 'models' && admin.isAdmin" v-model="modelConnectionOpen"
      :connection-id="modelConnectionId" />
  </section>
</template>

<style scoped>
.resource-management { container-type: inline-size; }
@container (max-width: 680px) {
  .admin-resource-toolbar:has(.page-segments) {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 12px;
  }
  .admin-resource-toolbar .page-segments { grid-column: 1 / -1; }
}
@container (max-width: 360px) {
  .admin-resource-toolbar :deep(.page-segment) { padding-inline: 8px; }
}
.admin-tool-groups { padding-block-end: 10px; }
.admin-tool-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-bottom: 10px; font-size: 12px; color: var(--muted); }
.admin-tool-heading h2 { margin: 0; color: var(--text); font-size: 15px; font-weight: 650; }
.resource-editor-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.resource-editor-actions { margin: 12px 0; }
.resource-form-error { color: var(--el-color-danger); }
</style>
