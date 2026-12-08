<script setup lang="ts">
import ModelCatalogCard from '@/components/ModelCatalogCard.vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ElDescriptions, ElDescriptionsItem, ElDialog, ElDrawer, ElMessage, ElMessageBox, ElPagination,
} from 'element-plus'
import { Plus, Search } from 'lucide-vue-next'
import AssistantCard from '@/components/AssistantCard.vue'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import AdminModelAccessDialog from '@/components/AdminModelAccessDialog.vue'
import AdminModelConnectionDialog from '@/components/AdminModelConnectionDialog.vue'
import PageHeader from '@/components/PageHeader.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import ToolCatalogCard from '@/components/ToolCatalogCard.vue'
import SkillImportDialog from '@/components/SkillImportDialog.vue'
import AdminCapabilitiesView from '@/views/AdminCapabilitiesView.vue'
import { connectionCredentialLabel } from '@/adminDependencies'
import { adminEnabledStatus } from '@/adminCatalogs'
import { isPortalModel, modelCategories, modelCategoryOf, type ModelCategory } from '@/modelConfiguration'
import { assetTypeIcons } from '@/resourceNavigation'
import { resourceModules, type ResourceModule } from '@/resourceGovernance'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { capabilityConnectionId, type AdminConnection } from '@/stores/organizationAdminData'
import { usePlatformStore, type Resource } from '@/stores/platform'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { isAssetDiscoverable, resourceApplicationsEnabled } from '@/assetAccess'

const props = defineProps<{ module: ResourceModule }>()
const platform = usePlatformStore()
const admin = useOrganizationAdminStore()
const management = useResourceManagementStore()
const route = useRoute()
const router = useRouter()
const title = computed(() => resourceModules[props.module])
const cardIcon = computed(() => {
  const type = title.value
  return type === '助理' ? undefined : assetTypeIcons.get(type)
})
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
const query = ref((companyCatalog.value || delegatedWorkbench.value) && typeof route.query.q === 'string' ? route.query.q : '')
const pageSize = 12
const page = ref(1)

interface Row {
  id: string
  name: string
  icon?: string
  description: string
  modelCategory?: ModelCategory
  modelIdentifier?: string
  modelCapabilities?: Resource['modelCapabilities']
  personalModel?: boolean
  status?: string
  enabled: boolean
  allowedUserIds?: Resource['allowedUserIds']
  ownerId?: string
  scope?: 'organization' | 'personal' | 'shared'
  detail?: string
  connection?: AdminConnection
  tool?: Resource
}
const rows = computed<Row[]>(() => {
  switch (mode.value) {
    case 'workbenches': return platform.workbenches.filter(item => admin.canViewCapabilities || admin.canEditCapabilityMembers(item.id)).map(item => {
      const plugin = management.pluginFor(item.id)
      const enabled = item.status === 'active'
      return { ...item, enabled, status: adminEnabledStatus(enabled),
        detail: plugin ? `v${plugin.version} · ${plugin.loadStatus}` : '未关联插件' }
    })
    case 'assistants': return platform.assistants.filter(item => item.scope === 'organization')
      .map(item => ({ ...item, ownerId: platform.assistantOwner(item), enabled: item.enabled !== false }))
    case 'skills': return management.skills.filter(item => item.scope === 'organization')
      .map(item => ({ ...item, ownerId: platform.skillOwner(item), enabled: item.status !== '停用' }))
    case 'models': return management.models.map(item => {
      const connection = platform.organizationConnections.find(connection => connection.id === capabilityConnectionId(item))
      const status = item.status === '可用' && connection && connection.status !== '正常' ? '未连接' : item.status
      if (item.scope !== 'organization') {
        return { id: item.id, name: item.name, description: '', ownerId: item.ownerId, modelCategory: item.modelCategory,
          status, enabled: item.status !== '停用', personalModel: true }
      }
      return { ...item, status, enabled: item.status !== '停用', connection }
    })
    case 'tools': return management.tools.map(tool => ({ ...tool, enabled: tool.status !== '停用', tool }))
    case 'connectors': return management.connectors.map(item => ({ ...item,
      description: management.pluginFor(item.id)?.description || platform.portalConnectors.find(connector => connector.id === item.id)?.description || '',
      enabled: item.status !== '已停用', detail: item.type, connection: item }))
    default: return []
  }
})
const owner = (id?: string) => platform.users.find(user => user.id === id)
const filtered = computed(() => rows.value.filter(row => {
  const term = query.value.trim().toLowerCase()
  const user = owner(row.ownerId)
  return !term || [row.name, row.description, row.modelIdentifier, user?.name, row.connection?.endpoint, row.tool?.id, row.tool?.toolIdentifier].some(value => value?.toLowerCase().includes(term))
}))

const visible = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize))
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
const summaryBindings = computed(() => summaryAssistant.value?.resourceIds.map(id => {
  const resource = platform.resources.find(item => item.id === id)
  const connection = management.connectors.find(item => item.id === id)
  return resource ? resource.type + ' · ' + resource.name : connection ? '连接器 · ' + connection.name : '失效引用'
}) ?? [])
const instructionPreview = computed(() => {
  if (summaryAssistant.value && summaryAssistant.value.scope !== 'organization') return ''
  if (summarySkill.value && summarySkill.value.scope !== 'organization') return ''
  const text = (summaryAssistant.value?.instructions ?? summarySkill.value?.skillInstructions ?? '').trim()
  return text.length > 120 ? text.slice(0, 120) + '…' : text
})
const bundleOpen = ref(false)
const skillImportOpen = ref(false)
const bundle = ref('')
const overwrite = ref(true)
const bundleError = ref('')
const initialEditor = ref('')
const activeMembers = computed(() => platform.users.filter(user => user.status !== 'disabled'))
const bundlePlan = computed(() => {
  if (!bundle.value.trim()) return []
  try { return management.previewPackage(bundle.value, 'organization') } catch { return [] }
})
const example = JSON.stringify({
  resources: [
    { key: 'brief', type: '助理', name: '会议纪要助理', instructions: '整理讨论要点和待办事项。', resourceIds: ['summary'] },
    { key: 'summary', type: '技能', name: '要点提取', description: '提取结论和待办。' },
  ],
}, null, 2)
const editor = ref<'connector' | 'model' | 'workbench' | 'plugin' | 'tool'>()
const editingId = ref<string>()
const editorError = ref('')
const connectorTypes = ['业务系统', '业务 API', 'MCP', '企业消息'] as const
const connectorLabels = { 业务系统: '业务系统', '业务 API': 'API', MCP: '公共 MCP', 企业消息: '消息渠道' } as const
const fresh = () => ({
  name: '', description: '', endpoint: '', type: '业务系统' as AdminConnection['type'], version: '1.0.0', file: '', connectionId: '',
  risk: '常规' as NonNullable<Resource['risk']>,
  credentialMode: 'none' as NonNullable<AdminConnection['credentialMode']>, credentialValue: '', credentialMemberId: '', dependencies: [] as string[],
})
const form = ref(fresh())
const modelDraftConnectionId = ref<string>()
const modelConnectionOpen = ref(false)
const modelConnectionId = ref('')
watch(() => props.module, () => {
  query.value = ''
  permissionOpen.value = false
  summaryId.value = undefined
  editor.value = undefined
  modelConnectionOpen.value = false
  bundleOpen.value = false
})
watch(() => platform.currentUser.id, () => { permissionOpen.value = false; summaryId.value = undefined })
watch([query, () => props.module], () => {
  page.value = 1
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
  if (route.params.id) void router.replace({ name: props.module })
}

function scopeLabel(id: string) {
  const grants = platform.resourceAssignments(id)
  if (grants.some(grant => grant.subject === 'everyone')) return '全员'
  const titles = grants.map(grant => grant.subject === 'department' ? platform.organizationDepartments.find(item => item.id === grant.id)?.name
    : grant.subject === 'group' ? platform.organizationGroups.find(item => item.id === grant.id)?.name
      : platform.users.find(item => item.id === grant.id)?.name).filter(Boolean)
  if (mode.value === 'tools') {
    const roles = new Set(platform.users.flatMap(user => platform.legacyCapabilityRoles(id, user.id).map(role => role.name)))
    titles.push(...[...roles].map(name => `角色 · ${name}`))
  }
  return titles.length > 2 ? `${titles.slice(0, 2).join('、')} 等 ${titles.length} 项` : titles.join('、') || '未分配'
}

function canOpenPermissions(id: string) {
  return platform.canDistributeResource(id) || (delegatedWorkbench.value && admin.canEditCapabilityMembers(id))
}

function openPermissions(row: Pick<Row, 'id'>) {
  if (!canOpenPermissions(row.id)) return
  permissionId.value = row.id
  permissionOpen.value = true
}

function permissionLabel(row: Row) {
  return mode.value === 'models' && (row.personalModel || !isPortalModel(row)) ? '查看权限' : '授权'
}

function resourceDirectoryQuery() {
  return { q: query.value || undefined, page: page.value > 1 ? page.value : undefined }
}

function assistantConfiguration(row: Row) {
  return { name: 'admin-assistant-configuration', params: { id: row.id }, query: resourceDirectoryQuery() }
}

function skillConfiguration(row: Row) {
  return { name: 'admin-skill-configuration', params: { id: row.id }, query: resourceDirectoryQuery() }
}

function skillDetail(row: Row) {
  return { name: 'admin-skill-detail', params: { id: row.id }, query: resourceDirectoryQuery() }
}

function assistantConversation(row: Row) {
  return { path: '/work/chat', query: { assistant: row.id } }
}

function openBundle() {
  bundle.value = ''
  initialEditor.value = ''
  overwrite.value = false
  bundleError.value = ''
  bundleOpen.value = true
}

async function loadBundle(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  bundleError.value = ''
  if (file.size > 1024 * 1024) {
    bundleError.value = '资源包大小不能超过 1 MB。'
    input.value = ''
    return
  }
  bundle.value = await file.text()
  input.value = ''
}

function importBundle() {
  try {
    const count = management.importPackage(bundle.value, overwrite.value, 'organization', initialEditor.value || undefined)
    ElMessage.success(`已导入 ${count} 项资源`)
    bundleOpen.value = false
    if (count) { query.value = ''; page.value = 1 }
  } catch (error) {
    bundleError.value = error instanceof SyntaxError ? '请输入有效的 JSON 资源包。' : (error as Error).message
  }
}

function openEditor(kind: NonNullable<typeof editor.value>, row?: Row) {
  form.value = fresh()
  modelDraftConnectionId.value = undefined
  editingId.value = row?.id
  editorError.value = ''
  if (row) {
    const connector = row.connection
    Object.assign(form.value, {
      name: row.name, description: row.description, endpoint: connector?.endpoint ?? '', type: connector?.type ?? form.value.type,
      connectionId: connector?.id ?? '', credentialMode: connector?.credentialMode ?? 'environment',
      risk: row.tool?.risk ?? '常规',
      dependencies: [...(platform.workbenches.find(item => item.id === row.id)?.dependencyIds ?? [])],
      version: management.pluginFor(row.id)?.version ?? '1.0.0',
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
  if (editor.value === 'connector') saved = management.saveConnector(fields, id)
  else if (editor.value === 'tool') saved = management.createTool(fields, id)
  else if (editor.value === 'workbench' && id) saved = admin.saveWorkbenchConfiguration(id, { ...fields, dependencyIds: fields.dependencies })
  else if (editor.value === 'plugin') saved = mode.value === 'connectors'
    ? management.installConnectorPlugin({ ...fields, targetId: id ?? (fields.connectionId || undefined) })
    : management.installPlugin({ ...fields, kind: 'workbench', targetId: id })
  if (!saved) {
    editorError.value = editor.value === 'tool' ? '请检查工具名称是否已填写或重复。' : '请检查必填项、名称是否重复及关联配置。'
    return
  }
  if (!id && (editor.value === 'connector' || editor.value === 'tool'
    || (editor.value === 'plugin' && !fields.connectionId))) query.value = fields.name.trim()
  fields.credentialValue = ''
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
  if (connection?.status === '正常') ElMessage.success('模拟连通检测通过')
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
  else ElMessage.error(platform.organizationResourceIssues(row.id, 'enable').join('；') || '无法更新连接器状态。')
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

const editorTitle = computed(() => {
  if (editor.value === 'plugin') return editingId.value ? '升级插件' : `安装${title.value}插件`
  if (editor.value === 'workbench') return '配置工作台'
  if (editor.value === 'tool') return editingId.value ? '配置工具' : '添加工具'
  return editingId.value ? '编辑连接器' : '新建连接器'
})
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
      <template #actions>
        <el-button v-if="canOperate && mode === 'connectors'" @click="openEditor('plugin')">安装连接器插件</el-button>
        <el-button v-if="canOperate && mode === 'workbenches'" type="primary" :icon="Plus" @click="openEditor('plugin')">安装工作台插件</el-button>
        <el-button v-if="canEditConnectors" type="primary" :icon="Plus" @click="openEditor('connector')">新建连接器</el-button>
        <el-button v-if="canOperate && mode === 'assistants'" type="primary" :icon="Plus" @click="openBundle">导入多资源包</el-button>
        <el-button v-if="canOperate && mode === 'skills'" type="primary" :icon="Plus" @click="skillImportOpen = true">导入技能</el-button>
        <el-button v-if="canOperate && mode === 'models'" type="primary" :icon="Plus" @click="openEditor('model')">接入模型</el-button>
        <el-button v-if="canOperate && mode === 'tools'" type="primary" :icon="Plus" @click="openEditor('tool')">添加工具</el-button>
      </template>
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar">
        <el-input v-model="query" class="filter-field admin-list-search" :prefix-icon="Search" :aria-label="`搜索${title}`"
          :placeholder="mode === 'tools' ? '搜索工具名称或标识' : `搜索${title}`" clearable />
        <span v-if="mode === 'tools'" class="admin-list-count" role="status">{{ filtered.length }} 项工具</span>
      </div>
    </PageHeader>
    <div class="page-body list-column">
      <div class="resource-management list-column">
        <div v-if="visible.length" class="admin-resource-grid list-scroll" :aria-label="`${title}目录`">
          <template v-if="mode === 'assistants'">
            <AssistantCard v-for="row in visible" :key="row.id" :name="row.name" :description="row.description"
              :icon="row.icon" :detail="assistantConfiguration(row)" :authorized-count="platform.assistantAuthorizedMemberCount(row.id)"
              :unavailable-reason="platform.organizationResourceIssues(row.id).join('；') || undefined">
              <template #actions>
                <AssistantCardAction :kind="platform.canEditResourceConfiguration(row.id) ? 'configure' : 'view'" :name="row.name"
                  :text="platform.canEditResourceConfiguration(row.id) ? '配置' : '查看'"
                  :to="assistantConfiguration(row)" />
                <AssistantCardAction v-if="platform.canDistributeResource(row.id)" kind="grant" text="授权" :name="row.name" @click="openPermissions(row)" />
                <AssistantCardAction v-if="platform.visibleAssistants.some(item => item.id === row.id)" kind="chat" :name="row.name"
                  label="在工作门户对话" :to="assistantConversation(row)" />
              </template>
              <template v-if="canOperate" #more>
                <el-dropdown-item v-if="platform.assistants.some(item => item.id === row.id && item.deployment)" @click="toggle(row, !row.enabled)">
                  {{ row.enabled ? '停用' : '启用' }}
                </el-dropdown-item>
                <el-dropdown-item @click="remove(row)">删除</el-dropdown-item>
              </template>
            </AssistantCard>
          </template>
          <template v-else-if="mode === 'skills'">
            <AssistantCard v-for="row in visible" :key="row.id" :name="row.name"
              :description="row.description || '暂无用途说明'" :icon-component="cardIcon" :detail="skillDetail(row)"
              :authorized-count="platform.capabilityMemberIds(row.id, row.allowedUserIds).length"
              :unavailable-reason="row.status === '可用' ? undefined : row.status">
              <template #actions>
                <AssistantCardAction kind="view" text="查看" label="查看技能" :name="row.name" :to="skillDetail(row)" />
                <AssistantCardAction v-if="platform.canDistributeResource(row.id)" kind="grant" text="授权" :name="row.name" @click="openPermissions(row)" />
              </template>
              <template v-if="canOperate" #more>
                <el-dropdown-item v-if="resourceApplicationsEnabled" @click="platform.setAssetDiscoverable(row.id, !discoveryOpen(row.id))">
                  {{ discoveryOpen(row.id) ? '停止开放申请' : '开放申请' }}
                </el-dropdown-item>
                <el-dropdown-item v-if="!row.enabled" @click="toggle(row, true)">启用</el-dropdown-item>
                <el-dropdown-item :divided="resourceApplicationsEnabled || !row.enabled" class="resource-card-danger" @click="remove(row)">删除</el-dropdown-item>
              </template>
            </AssistantCard>
          </template>
          <template v-else-if="mode === 'models'">
            <ModelCatalogCard v-for="row in visible" :key="row.id" :name="row.name"
              :identifier="row.personalModel ? undefined : row.modelIdentifier"
              :model-category="row.modelCategory" :capabilities="row.modelCapabilities"
              :supervision="row.personalModel ? { owner: modelOwnerLabel(row.ownerId), usage: management.modelCalls(row.id) } : undefined"
              :status="row.status === '可用' ? undefined : row.status"
              :authorized-count="platform.capabilityMemberIds(row.id, row.allowedUserIds).filter(id => id !== row.ownerId).length"
              :opens-dialog="!row.personalModel" @open="summaryId = row.id">
              <template v-if="canOperate || platform.canDistributeResource(row.id)" #actions>
                <AssistantCardAction v-if="canOperate && !row.personalModel" kind="configure" text="编辑" label="编辑" :name="row.name"
                  @click="openEditor('model', row)" />
                <AssistantCardAction v-if="platform.canDistributeResource(row.id)" kind="grant"
                  :text="permissionLabel(row)" :label="permissionLabel(row)" :name="row.name"
                  @click="openPermissions(row)" />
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
            <template v-for="row in visible" :key="row.id">
              <ToolCatalogCard v-if="row.tool" :tool="row.tool"
                :authorized-count="platform.capabilityMemberIds(row.id, row.tool.allowedUserIds).length">
                <template #actions>
                  <AssistantCardAction kind="view" text="查看" label="查看" :name="row.name" @click="summaryId = row.id" />
                  <AssistantCardAction v-if="platform.canDistributeResource(row.id)" kind="grant" text="授权" :name="row.name"
                    @click="openPermissions(row)" />
                </template>
              </ToolCatalogCard>
            </template>
          </template>
          <template v-else-if="infrastructureCatalog">
            <AssistantCard v-for="row in visible" :key="row.id" compact opens-dialog :name="row.name" :description="row.description"
              :icon-component="row.connection?.type === 'MCP' ? assetTypeIcons.get('MCP') : cardIcon"
              :metadata="`已授权 ${platform.capabilityMemberIds(row.id, row.allowedUserIds).length} 人`" @open="summaryId = row.id">
              <template v-if="!row.enabled || (row.connection && row.connection.status !== '正常')" #subtitle>
                <small class="muted">{{ row.status }}</small>
              </template>
              <template #actions>
                <AssistantCardAction kind="view" text="查看" label="查看" :name="row.name" @click="summaryId = row.id" />
                <AssistantCardAction v-if="canOpenPermissions(row.id)" kind="grant" text="授权" :name="row.name"
                  @click="openPermissions(row)" />
              </template>
            </AssistantCard>
          </template>
        </div>
        <el-empty v-else :description="`暂无匹配的${title}`" :image-size="80" />
        <el-pagination v-if="filtered.length > pageSize" v-model:current-page="page" :page-size="pageSize" :total="filtered.length"
          :pager-count="5" layout="total, prev, pager, next" class="resource-management-pages" />
      </div>
    </div>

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
            <el-descriptions-item label="标识">{{ summaryTool.toolIdentifier?.trim() || summaryTool.id }}</el-descriptions-item>
            <template v-if="summaryTool.businessApiOperation">
              <el-descriptions-item label="业务 API 操作">
                {{ summaryTool.businessApiOperation.method }} {{ summaryTool.businessApiOperation.path }}
              </el-descriptions-item>
              <el-descriptions-item label="连接器">
                <RouterLink v-if="summaryToolConnection" :to="{ name: 'admin-connectors', params: { id: summaryToolConnection.id } }">{{ summaryToolConnection.name }}</RouterLink>
                <span v-else>连接器已删除</span>
              </el-descriptions-item>
            </template>
            <el-descriptions-item label="风险">{{ summaryTool.risk ?? '常规' }}</el-descriptions-item>
            <el-descriptions-item label="获授权人数">{{ platform.capabilityMemberIds(summaryTool.id, summaryTool.allowedUserIds).length }} 人</el-descriptions-item>
          </template>
          <el-descriptions-item v-else-if="summary.status" label="状态">{{ summary.status }}</el-descriptions-item>
          <el-descriptions-item v-if="summary.ownerId && !limitedWorkbenchSummary" label="归属">{{ summary.scope === 'organization' ? '企业组织' : owner(summary.ownerId)?.name ?? '—' }}</el-descriptions-item>
          <el-descriptions-item v-if="mode === 'models'" label="模型类型">{{ modelCategories[modelCategoryOf(summary)].label }}</el-descriptions-item>
          <el-descriptions-item label="用途">{{ summary.description || '—' }}</el-descriptions-item>
          <el-descriptions-item v-if="!limitedWorkbenchSummary && (mode !== 'models' || isPortalModel(summary))" label="使用范围">{{ scopeLabel(summary.id) }}</el-descriptions-item>
          <el-descriptions-item v-if="mode === 'assistants'" label="资源绑定">
            {{ summaryBindings.join('、') || '未绑定资源' }}
          </el-descriptions-item>
          <el-descriptions-item v-if="summaryAssistant?.deployment" label="助理状态">
            {{ summary.enabled ? '已启用' : '已停用' }}
          </el-descriptions-item>
          <el-descriptions-item v-if="instructionPreview" label="指令摘要">{{ instructionPreview }}</el-descriptions-item>
          <el-descriptions-item v-if="mode === 'workbenches' && !limitedWorkbenchSummary" label="插件版本">{{ summary.detail }}</el-descriptions-item>
          <template v-if="mode === 'connectors' && summary.connection && summary.connection.type !== '模型'">
            <el-descriptions-item label="连接类型">{{ connectorLabels[summary.connection.type] }}</el-descriptions-item>
            <el-descriptions-item label="目标地址">{{ summary.connection.endpoint }}</el-descriptions-item>
            <el-descriptions-item label="凭据">{{ connectionCredentialLabel(summary.connection) }}</el-descriptions-item>
          </template>
          <el-descriptions-item v-else-if="summary.connection" label="连接">{{ summary.connection.name }} · {{ summary.connection.status }}</el-descriptions-item>
        </el-descriptions>
        <div class="resource-editor-actions"
          v-if="canOperate || canEditConnectors || canOpenPermissions(summary.id)">
          <el-button v-if="canOpenPermissions(summary.id)" type="primary" @click="openPermissions(summary)">{{ permissionLabel(summary) }}</el-button>
          <el-button v-if="summaryTool?.deployment && canOperate" @click="openEditor('tool', summary)">配置工具</el-button>
          <el-button v-if="summaryTool && canOperate" :disabled="summaryTool.status === '停用' && enableBlockers.length > 0" @click="toggle(summaryTool, summaryTool.status === '停用')">
            {{ summaryTool.status === '停用' ? '启用' : '停用' }}
          </el-button>
          <el-button v-if="summaryAssistant?.deployment && canOperate"
            :disabled="!summary.enabled && enableBlockers.length > 0" @click="toggle(summary, !summary.enabled)">
            {{ summary.enabled ? '停用' : '启用' }}
          </el-button>
          <RouterLink v-if="mode === 'assistants' && summary.scope === 'organization' && platform.canEditResourceConfiguration(summary.id)"
            :to="assistantConfiguration(summary)" class="el-button">配置</RouterLink>
          <RouterLink v-if="mode === 'assistants' && platform.visibleAssistants.some(item => item.id === summary?.id)"
            :to="assistantConversation(summary)" class="el-button">在工作门户对话</RouterLink>
          <RouterLink v-if="mode === 'skills' && summary.scope === 'organization' && platform.canEditResourceConfiguration(summary.id)"
            :to="skillConfiguration(summary)" class="el-button">编辑</RouterLink>
          <el-button v-if="mode === 'workbenches' && canOperate" @click="openEditor('workbench', summary)">配置与升级</el-button>
          <el-button v-if="mode === 'workbenches' && canOperate" :disabled="!summary.enabled && enableBlockers.length > 0"
            @click="toggle(summary, !summary.enabled)">{{ summary.enabled ? '停用' : '启用' }}</el-button>
          <template v-if="canEditConnectors">
            <el-button :disabled="!summary.enabled || testBlockers.length > 0" @click="test(summary)">测试连接</el-button>
            <el-button @click="openEditor('connector', summary)">编辑连接器</el-button>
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

    <el-dialog v-if="canOperate && mode === 'assistants'" v-model="bundleOpen" title="导入多资源包" width="min(620px, 94vw)" destroy-on-close>
      <el-form label-position="top">
        <el-form-item v-if="!bundlePlan.length || bundlePlan.some(item => !item.existing)" label="初始编辑者" required>
          <el-select v-model="initialEditor" filterable aria-label="初始编辑者" placeholder="选择启用成员">
            <el-option v-for="user in activeMembers" :key="user.id" :value="user.id" :label="user.name + ' · ' + user.department" />
          </el-select>
        </el-form-item>
      </el-form>
      <div class="resource-editor-actions">
        <label class="el-button resource-file-button">选择 JSON 文件<input type="file" accept=".json,application/json" @change="loadBundle" /></label>
        <el-button text type="primary" @click="bundle = example; bundleError = ''">填入示例</el-button>
      </div>
      <el-input v-model="bundle" type="textarea" :rows="9" aria-label="资源包内容" placeholder="也可粘贴 JSON 资源包内容" @input="bundleError = ''" />
      <el-checkbox v-model="overwrite">覆盖同归属、同标识且有编辑权的资源配置</el-checkbox>
      <p v-if="bundlePlan.length" class="muted" aria-live="polite">{{ bundlePlan.length }} 项资源 · {{ bundlePlan.filter(item => item.existing).length }} 项标识已存在</p>
      <p v-if="bundleError" class="resource-form-error" role="alert">{{ bundleError }}</p>
      <template #footer><el-button @click="bundleOpen = false">取消</el-button><el-button type="primary" :disabled="!bundle.trim()" @click="importBundle">确认导入</el-button></template>
    </el-dialog>
    <SkillImportDialog v-if="canOperate && mode === 'skills'" v-model="skillImportOpen" via="admin"
      @imported="query = ''; page = 1" />

    <AdminModelAccessDialog v-if="mode === 'models' && canOperate" :model-value="editor === 'model'" :model-id="editingId"
      :connection-id="modelDraftConnectionId" @saved="modelSaved"
      @update:model-value="value => { if (!value) { editor = undefined; clearDetail() } }" />
    <el-dialog :model-value="!!editor && editor !== 'model'" :title="editorTitle" width="min(550px, 94vw)" destroy-on-close
      @update:model-value="(value: boolean) => { if (!value) { editor = undefined; form.credentialValue = ''; clearDetail() } }">
      <el-form label-position="top" @submit.prevent="saveEditor">
        <el-form-item :label="editor === 'tool' ? '工具名称' : editor === 'plugin' ? '插件名称' : '名称'" required>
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
        <template v-if="editor === 'connector' || (editor === 'plugin' && mode === 'connectors' && !editingId && !form.connectionId)">
          <el-form-item label="类型" required>
            <el-select v-model="form.type"><el-option v-for="type in connectorTypes" :key="type" :value="type" :label="connectorLabels[type]" /></el-select>
          </el-form-item>
          <el-form-item label="目标地址" required><el-input v-model="form.endpoint" placeholder="https://service.example.com" /></el-form-item>
          <el-form-item label="凭据方式">
            <el-select v-model="form.credentialMode"><el-option label="无需凭据" value="none" /><el-option label="环境变量" value="environment" />
              <el-option label="组织凭据" value="organization" /><el-option label="成员凭据" value="member" /></el-select>
          </el-form-item>
          <el-form-item v-if="form.credentialMode === 'member'" label="成员">
            <el-select v-model="form.credentialMemberId" filterable placeholder="选择凭据归属人">
              <el-option v-for="user in platform.users.filter(item => item.status !== 'disabled')" :key="user.id" :value="user.id" :label="user.name" />
            </el-select>
          </el-form-item>
          <el-form-item v-if="['organization', 'member'].includes(form.credentialMode)" label="凭据">
            <el-input v-model="form.credentialValue" type="password" autocomplete="off" :placeholder="editingId ? '留空保留当前凭据' : '输入演示凭据'" />
          </el-form-item>
        </template>
        <template v-if="editor === 'workbench'">
          <el-form-item label="用途说明"><el-input v-model="form.description" type="textarea" :rows="3" maxlength="400" /></el-form-item>
          <el-form-item label="依赖资源">
            <el-select v-model="form.dependencies" filterable multiple clearable placeholder="选择依赖资源">
              <el-option v-for="item in dependentResources" :key="item.id" :value="item.id" :label="item.type + ' · ' + item.name" />
            </el-select>
          </el-form-item>
          <el-button v-if="editingId && !management.pluginFor(editingId)?.packageManifests" @click="openEditor('plugin', rows.find(row => row.id === editingId))">上传插件版本</el-button>
        </template>
        <template v-if="editor === 'plugin'">
          <el-form-item v-if="mode === 'connectors' && !editingId" label="关联已有连接器">
            <el-select v-model="form.connectionId" filterable clearable placeholder="留空时新建连接器"><el-option v-for="item in management.connectors" :key="item.id" :value="item.id" :label="item.name" /></el-select>
          </el-form-item>
          <el-form-item label="插件版本" required><el-input v-model="form.version" placeholder="1.0.0" /></el-form-item>
          <el-form-item label="插件包" required>
            <input type="file" accept=".tgz" aria-label="插件包" @change="form.file = ($event.target as HTMLInputElement).files?.[0]?.name ?? ''" />
          </el-form-item>
          <p class="muted">原型登记安装包和版本，模拟加载状态。</p>
        </template>
        <p v-if="editorError" role="alert" class="resource-form-error">{{ editorError }}</p>
      </el-form>
      <template #footer>
        <el-button @click="editor = undefined; form.credentialValue = ''; clearDetail()">取消</el-button>
        <el-button type="primary" @click="saveEditor">{{ editor === 'plugin' ? '确认安装' : '保存' }}</el-button>
      </template>
    </el-dialog>
    <AdminModelConnectionDialog v-if="mode === 'models' && admin.canManagePlatform" v-model="modelConnectionOpen"
      :connection-id="modelConnectionId" />
  </section>
</template>

<style scoped>
.resource-management { container-type: inline-size; gap: 14px; }
.resource-editor-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.resource-management-pages { align-self: flex-end; }
:global(.el-dropdown-menu__item.resource-card-danger) { color: var(--el-color-danger-dark-2); }
:global(.el-dropdown-menu__item.resource-card-danger:is(:hover, :focus)) {
  color: var(--el-color-danger-dark-2);
  background-color: var(--el-color-danger-light-9);
}
.resource-editor-actions { margin: 12px 0; }
.resource-file-button { position: relative; overflow: hidden; }
.resource-file-button input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; }
.resource-file-button:focus-within { outline: 2px solid var(--el-color-primary); }
.resource-form-error { color: var(--el-color-danger); }
</style>
