<script setup lang="ts">
import FilterTabs from '@/components/FilterTabs.vue'
import ModelCategoryTag from '@/components/ModelCategoryTag.vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ElDescriptions, ElDescriptionsItem, ElDrawer, ElMessage, ElMessageBox, ElPagination,
} from 'element-plus'
import { Plus, Search, Sparkles } from 'lucide-vue-next'
import AdminResourceCard from '@/components/AdminResourceCard.vue'
import AdminModelConnectionDialog from '@/components/AdminModelConnectionDialog.vue'
import PageHeader from '@/components/PageHeader.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import ToolPermissionDialog from '@/components/ToolPermissionDialog.vue'
import SkillImportDialog from '@/components/SkillImportDialog.vue'
import AdminCapabilitiesView from '@/views/AdminCapabilitiesView.vue'
import { connectionCredentialLabel } from '@/adminDependencies'
import { adminEnabledStatus, adminEnabledStatusOptions } from '@/adminCatalogs'
import { isPortalModel, modelCategories, modelCategoryOf, modelCategoryOptions, modelMatchesCategory, type ModelCategory } from '@/modelConfiguration'
import { assetTypeIcons } from '@/resourceNavigation'
import { resourceModules, type ResourceModule } from '@/resourceGovernance'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { capabilityConnectionId, type AdminConnection } from '@/stores/organizationAdminData'
import { usePlatformStore } from '@/stores/platform'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { isAssetDiscoverable } from '@/assetAccess'
import { toolPresentation } from '@/toolPresentation'

const props = defineProps<{ module: ResourceModule }>()
const platform = usePlatformStore()
const admin = useOrganizationAdminStore()
const management = useResourceManagementStore()
const route = useRoute()
const router = useRouter()
const title = computed(() => resourceModules[props.module])
const cardIcon = computed(() => {
  const type = title.value
  return type === '助理' ? Sparkles : assetTypeIcons.get(type)
})
const mode = computed(() => props.module.slice('admin-'.length))
const canOperate = computed(() => admin.isAdmin)
const canEditConnectors = computed(() => mode.value === 'connectors' && admin.canManagePlatform)
const legacy = computed(() => !canOperate.value && mode.value === 'workbenches')
const managedOwnership = computed(() => mode.value === 'assistants' || mode.value === 'skills')
const ownershipTabs = [{ label: '企业资源', value: 'organization' }, { label: '成员资源', value: 'personal' }] as const
const ownership = ref<'organization' | 'personal'>(route.query.ownership === 'personal' ? 'personal' : 'organization')
const hasEnabledStatus = computed(() => mode.value === 'workbenches' || mode.value === 'connectors')
const modelCategory = ref<ModelCategory>('chat')
const query = ref(managedOwnership.value && typeof route.query.q === 'string' ? route.query.q : '')
const statusFilter = ref('')
const pageSize = 12
const page = ref(1)

interface Row {
  id: string
  name: string
  description: string
  modelCategory?: ModelCategory
  personalModel?: boolean
  status?: string
  enabled: boolean
  ownerId?: string
  scope?: 'organization' | 'personal' | 'shared'
  detail?: string
  connection?: AdminConnection
}
const rows = computed<Row[]>(() => {
  switch (mode.value) {
    case 'workbenches': return platform.workbenches.map(item => {
      const plugin = management.pluginFor(item.id)
      const enabled = item.status === 'active'
      return { ...item, enabled, status: adminEnabledStatus(enabled),
        detail: plugin ? `v${plugin.version} · ${plugin.loadStatus}` : '未关联插件' }
    })
    case 'assistants': return platform.assistants.map(item => ({ ...item, ownerId: platform.assistantOwner(item), enabled: true }))
    case 'skills': return management.skills.map(item => ({ ...item, ownerId: platform.skillOwner(item), enabled: item.status !== '停用' }))
    case 'models': return management.models.map(item => {
      const connection = platform.organizationConnections.find(connection => connection.id === capabilityConnectionId(item))
      const status = item.status === '可用' && connection && connection.status !== '正常' ? '未连接' : item.status
      if (item.scope !== 'organization') {
        return { id: item.id, name: item.name, description: '', ownerId: item.ownerId, modelCategory: item.modelCategory,
          status, enabled: item.status !== '停用', personalModel: true }
      }
      return { ...item, status, enabled: item.status !== '停用', connection }
    })
    case 'tools': return management.tools.map(item => ({ ...item, enabled: item.status !== '停用',
      status: item.status === '可用' ? '已启用' : item.status === '停用' ? '已停用' : '暂不可用', detail: item.risk ?? '常规' }))
    case 'connectors': return management.connectors.map(item => ({ ...item, description: management.pluginFor(item.id)?.description ?? '',
      enabled: item.status !== '已停用', detail: item.type, connection: item }))
    default: return []
  }
})
const owner = (id?: string) => platform.users.find(user => user.id === id)
const filtered = computed(() => rows.value.filter(row => {
  const term = query.value.trim().toLowerCase()
  const user = owner(row.ownerId)
  return (!managedOwnership.value || (row.scope === 'organization') === (ownership.value === 'organization'))
    && (!term || [row.name, row.description, user?.name, row.connection?.endpoint, mode.value === 'tools' ? row.id : undefined].some(value => value?.toLowerCase().includes(term)))
    && (!hasEnabledStatus.value || !statusFilter.value || adminEnabledStatus(row.enabled) === statusFilter.value)
    && (mode.value !== 'models' || modelMatchesCategory(row, modelCategory.value))
}))

const visible = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize))
if (managedOwnership.value) {
  page.value = Math.min(Math.max(1, Number.parseInt(String(route.query.page), 10) || 1), Math.max(1, Math.ceil(filtered.value.length / pageSize)))
}
const selectedIds = ref<string[]>([])
const selection = computed(() => visible.value.filter(row => selectedIds.value.includes(row.id)))
const permissionId = ref('')
const permissionOpen = ref(false)
const summary = ref<Row>()
const summaryAssistant = computed(() => platform.assistants.find(item => item.id === summary.value?.id))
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
const transferIds = ref<string[]>([])
const recipient = ref('')
const retain = ref(true)
const bundleOpen = ref(false)
const skillImportOpen = ref(false)
const bundle = ref('')
const overwrite = ref(true)
const bundleError = ref('')
const bundleScope = ref<'organization' | 'personal'>('organization')
const initialEditor = ref('')
const activeMembers = computed(() => platform.users.filter(user => user.status !== 'disabled'))
const bundlePlan = computed(() => {
  if (!bundle.value.trim()) return []
  try { return management.previewPackage(bundle.value, bundleScope.value) } catch { return [] }
})
const example = JSON.stringify({
  resources: [
    { key: 'brief', type: '助理', name: '会议纪要助理', instructions: '整理讨论要点和待办事项。', resourceIds: ['summary'] },
    { key: 'summary', type: '技能', name: '要点提取', description: '提取结论和待办。' },
  ],
}, null, 2)
const editor = ref<'connector' | 'model' | 'workbench' | 'plugin'>()
const editingId = ref<string>()
const editorError = ref('')
const connectorTypes = ['业务系统', '业务 API', 'MCP', '企业消息'] as const
const connectorLabels = { 业务系统: '业务系统', '业务 API': 'API', MCP: '公共 MCP', 企业消息: '消息渠道' } as const
const fresh = () => ({
  name: '', description: '', endpoint: '', type: '业务系统' as AdminConnection['type'], version: '1.0.0', file: '', connectionId: '',
  modelCategory: 'chat' as ModelCategory,
  credentialMode: 'none' as NonNullable<AdminConnection['credentialMode']>, credentialValue: '', credentialMemberId: '', dependencies: [] as string[],
})
const form = ref(fresh())
const modelConnections = computed(() => platform.organizationConnections.filter(item => item.type === '模型'))
const modelConnectionOpen = ref(false)
const modelConnectionId = ref('')
const bulk = computed(() => canOperate.value && (mode.value === 'skills' || (mode.value === 'assistants' && ownership.value === 'personal')))

watch(() => props.module, () => {
  query.value = ''
  statusFilter.value = ''
  modelCategory.value = 'chat'
  ownership.value = 'organization'
  permissionOpen.value = false
  summary.value = undefined
  editor.value = undefined
  modelConnectionOpen.value = false
  bundleOpen.value = false
  transferIds.value = []
})
watch(() => platform.currentUser.id, () => { permissionOpen.value = false })
watch([query, statusFilter, modelCategory, ownership, () => props.module], () => {
  page.value = 1
  selectedIds.value = []
})
watch(page, () => { selectedIds.value = [] })
watch(() => filtered.value.length, count => { page.value = Math.min(page.value, Math.max(1, Math.ceil(count / pageSize))) })
watch(() => [route.params.id, route.query.tab, props.module], () => {
  if ((!canOperate.value && !admin.canViewCapabilities && !canEditConnectors.value) || typeof route.params.id !== 'string') return
  const id = route.params.id
  const row = rows.value.find(item => item.id === id)
  if (!row) return
  if (managedOwnership.value) ownership.value = row.scope === 'organization' ? 'organization' : 'personal'
  if (mode.value === 'models') {
    modelCategory.value = modelCategoryOf(row)
    if (row.personalModel) return
  }
  if (route.query.tab === 'configuration' && mode.value === 'workbenches') openEditor('workbench', row)
  else if (platform.canDistributeResource(row.id) && (route.query.tab === 'sharing' || route.query.tab === 'members')) openPermissions(row)
  else summary.value = row
}, { immediate: true })
watch(() => route.query.connection, value => {
  if (mode.value !== 'models' || typeof value !== 'string' || !canOperate.value || !modelConnections.value.some(item => item.id === value)) return
  openEditor('model')
  form.value.connectionId = value
  void router.replace({ name: props.module })
}, { immediate: true })
watch(() => [route.query.modelConnection, props.module] as const, ([id]) => {
  if (mode.value !== 'models' || !admin.canManagePlatform || typeof id !== 'string') return
  openModelConnection(id === 'new' ? '' : id)
  void router.replace({ name: props.module, params: route.params, query: { ...route.query, modelConnection: undefined } })
}, { immediate: true })
function openModelConnection(id = '') {
  modelConnectionId.value = id
  modelConnectionOpen.value = true
}

function selectSavedModelConnection(id: string) {
  if (editor.value === 'model') form.value.connectionId = id
}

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

function openPermissions(row: Row) {
  if (!platform.canDistributeResource(row.id)) return
  permissionId.value = row.id
  permissionOpen.value = true
}

function permissionLabel(row: Row) {
  return managedOwnership.value ? '权限分配'
    : mode.value === 'models' && (row.personalModel || !isPortalModel(row)) ? '查看权限' : '分配权限'
}

function resourceDirectoryQuery() {
  return { ownership: ownership.value, q: query.value || undefined, page: page.value > 1 ? page.value : undefined }
}

function assistantConfiguration(row: Row) {
  return { name: 'admin-assistant-configuration', params: { id: row.id }, query: resourceDirectoryQuery() }
}

function skillConfiguration(row: Row) {
  return { name: 'admin-skill-configuration', params: { id: row.id }, query: resourceDirectoryQuery() }
}

function managedResourceDetail(row: Row) {
  return mode.value === 'assistants' ? assistantConfiguration(row)
    : { name: 'admin-skill-detail', params: { id: row.id }, query: resourceDirectoryQuery() }
}

function assistantConversation(row: Row) {
  return { path: '/work/chat', query: { assistant: row.id } }
}

function openTransfer(ids: string[]) {
  recipient.value = platform.currentUser.id
  retain.value = true
  transferIds.value = ids
}

function transfer() {
  if (!management.transfer(transferIds.value, recipient.value, retain.value)) {
    ElMessage.error('请选择启用的用户作为新归属人。')
    return
  }
  transferIds.value = []
  ElMessage.success('已变更归属人')
}

function openBundle() {
  bundle.value = ''
  bundleScope.value = ownership.value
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
    const count = management.importPackage(bundle.value, overwrite.value, bundleScope.value, initialEditor.value || undefined)
    ElMessage.success(`已导入 ${count} 项资源`)
    bundleOpen.value = false
    if (count) { ownership.value = bundleScope.value; query.value = ''; page.value = 1 }
  } catch (error) {
    bundleError.value = error instanceof SyntaxError ? '请输入有效的 JSON 资源包。' : (error as Error).message
  }
}

function openEditor(kind: NonNullable<typeof editor.value>, row?: Row) {
  form.value = fresh()
  if (kind === 'model') form.value.modelCategory = row ? modelCategoryOf(row) : modelCategory.value
  editingId.value = row?.id
  editorError.value = ''
  if (row) {
    const connector = row.connection
    Object.assign(form.value, {
      name: row.name, description: row.description, endpoint: connector?.endpoint ?? '', type: connector?.type ?? form.value.type,
      connectionId: connector?.id ?? '', credentialMode: connector?.credentialMode ?? 'environment',
      dependencies: [...(platform.workbenches.find(item => item.id === row.id)?.dependencyIds ?? [])],
      version: management.pluginFor(row.id)?.version ?? '1.0.0',
    })
  }
  editor.value = kind
}

function saveEditor() {
  const fields = form.value
  const id = editingId.value
  let saved = false
  if (editor.value === 'connector') saved = management.saveConnector(fields, id)
  else if (editor.value === 'model') saved = management.savePublicModel(fields, id)
  else if (editor.value === 'workbench' && id) saved = admin.saveWorkbenchConfiguration(id, { ...fields, dependencyIds: fields.dependencies })
  else if (editor.value === 'plugin') saved = mode.value === 'connectors'
    ? management.installConnectorPlugin({ ...fields, targetId: id ?? (fields.connectionId || undefined) })
    : management.installPlugin({ ...fields, kind: 'workbench', targetId: id })
  if (!saved) {
    editorError.value = '请检查必填项、名称是否重复及关联配置。'
    return
  }
  if (!id && (editor.value === 'connector' || editor.value === 'model'
    || (editor.value === 'plugin' && !fields.connectionId))) query.value = fields.name.trim()
  if (!id && editor.value === 'model' && !modelMatchesCategory(fields, modelCategory.value)) modelCategory.value = fields.modelCategory
  fields.credentialValue = ''
  editor.value = undefined
  clearDetail()
  ElMessage.success('已保存')
}

function test(row: Row) {
  if (!admin.testConnection(row.id)) {
    ElMessage.error('请先启用连接器并检查目标地址。')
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
}

function toggle(items: Row[], enabled: boolean) {
  const failures = items.filter(item => !management.toggle(item.id, enabled))
  if (failures.length) ElMessage.error(`以下资源无法操作，请检查依赖：${failures.map(item => item.name).join('、')}`)
  else ElMessage.success(enabled ? '已启用' : '已停用')
}

async function remove(row: Row) {
  try {
    await ElMessageBox.confirm(`确认删除「${row.name}」？关联授权将同时移除。`,
      '删除资源', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' })
  } catch { return }
  if (management.remove(row.id)) {
    selectedIds.value = []
    ElMessage.success('已删除')
  }
}

const editorTitle = computed(() => {
  if (editor.value === 'plugin') return editingId.value ? '升级插件' : `安装${title.value}插件`
  if (editor.value === 'workbench') return '配置工作台'
  if (editor.value === 'model') return editingId.value ? '编辑公共模型' : '接入公共模型'
  return editingId.value ? '编辑连接器' : '新建连接器'
})
const dependentResources = computed(() => platform.resources.filter(item => item.scope === 'organization'))
function discoveryOpen(id: string) {
  return mode.value === 'connectors' ? platform.connectorIsDiscoverable(id)
    : isAssetDiscoverable(platform.resources.find(item => item.id === id) ?? platform.workbenches.find(item => item.id === id) ?? { id })
}

function toggleSelection(id: string, checked: boolean) {
  selectedIds.value = checked ? [...selectedIds.value, id] : selectedIds.value.filter(value => value !== id)
}

function modelUsageLabel(id: string) {
  const { count, tokens } = management.modelCalls(id)
  return `${count} 次 · ${tokens.toLocaleString()} Token`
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
        <el-button v-if="canOperate && managedOwnership" type="primary" :icon="Plus" @click="openBundle">导入多资源包</el-button>
        <el-button v-if="canOperate && mode === 'skills'" type="primary" :icon="Plus" @click="skillImportOpen = true">导入技能</el-button>
        <el-button v-if="mode === 'models' && admin.canManagePlatform" @click="openModelConnection()">模型连接</el-button>
        <el-button v-if="canOperate && mode === 'models'" type="primary" :icon="Plus" @click="openEditor('model')">接入公共模型</el-button>
      </template>
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar">
        <FilterTabs v-if="managedOwnership" :model-value="ownership" :options="ownershipTabs" label="资源归属"
          @update:model-value="ownership = $event === 'organization' ? 'organization' : 'personal'" />
        <FilterTabs v-if="hasEnabledStatus" v-model="statusFilter" label="状态"
          :options="adminEnabledStatusOptions" />
        <FilterTabs v-if="mode === 'models'" v-model="modelCategory" label="模型类型" :options="modelCategoryOptions" />
        <el-input v-model="query" class="filter-field admin-list-search" :prefix-icon="Search" :aria-label="`搜索${title}`"
          :placeholder="mode === 'tools' ? '搜索工具名称或标识' : `搜索${title}`" clearable />
        <span v-if="mode === 'tools'" class="admin-list-count" role="status">{{ filtered.length }} 项工具</span>
      </div>
    </PageHeader>
    <div class="page-body list-column">
      <div class="resource-management list-column">
        <div v-if="bulk && selection.length" class="resource-management-selection">
          <strong>已选 {{ selection.length }} 项</strong>
          <el-button v-if="ownership === 'personal'" @click="openTransfer(selection.map(item => item.id))">批量变更归属人</el-button>
          <el-dropdown v-if="mode !== 'assistants'" trigger="click" @command="toggle(selection, $event === 'enable')">
            <el-button>批量启停</el-button>
            <template #dropdown><el-dropdown-menu><el-dropdown-item command="enable">启用</el-dropdown-item><el-dropdown-item command="disable">停用</el-dropdown-item></el-dropdown-menu></template>
          </el-dropdown>
        </div>

        <div v-if="visible.length" class="admin-resource-grid list-scroll" :aria-label="`${title}目录`">
          <AdminResourceCard v-for="row in visible" :key="row.id" :name="row.name" :icon="mode === 'tools' ? toolPresentation(row.id).icon : cardIcon" :compact="mode === 'tools'"
            :status="row.status === '可用' ? undefined : row.status"
            :description="mode !== 'connectors' && !row.personalModel ? row.description : undefined"
            :detail="managedOwnership ? managedResourceDetail(row) : undefined" :open-on-card="managedOwnership"
            :data-selected="bulk && selectedIds.includes(row.id)">
            <template v-if="mode === 'workbenches' || mode === 'connectors' || mode === 'models'" #subtitle>
              <small v-if="mode === 'workbenches'" class="muted">{{ row.detail }}</small>
              <ModelCategoryTag v-else-if="mode === 'models'" :model-category="row.modelCategory" class="model-card-category" />
              <small v-else-if="row.connection && row.connection.type !== '模型'" class="muted">{{ connectorLabels[row.connection.type] }}</small>
            </template>
            <template v-if="bulk" #selection>
              <el-checkbox :model-value="selectedIds.includes(row.id)" :aria-label="`选择 ${row.name}`"
                @change="toggleSelection(row.id, Boolean($event))" />
            </template>

            <dl class="resource-card-facts">
              <div v-if="managedOwnership || row.personalModel">
                <dt>{{ row.personalModel ? '接入人' : '归属' }}</dt>
                <dd v-if="row.scope === 'organization'">企业组织</dd>
                <dd v-else>{{ owner(row.ownerId)?.name ?? '—' }}<span v-if="owner(row.ownerId)?.department" class="muted"> · {{ owner(row.ownerId)?.department }}</span></dd>
              </div>
              <template v-if="mode === 'connectors' && row.connection">
                <div><dt>目标地址</dt><dd>{{ row.connection.endpoint }}</dd></div>
                <div><dt>凭据</dt><dd class="resource-credential">
                  <i :class="{ ready: row.connection.status === '正常' }" aria-hidden="true" />{{ connectionCredentialLabel(row.connection) }}
                </dd></div>
              </template>
              <div v-if="row.personalModel"><dt>调用统计</dt><dd>{{ modelUsageLabel(row.id) }}</dd></div>
              <div v-else-if="mode === 'models'"><dt>模型连接</dt><dd>{{ row.connection?.name ?? '—' }}</dd></div>
              <div v-if="!row.personalModel && (mode !== 'models' || isPortalModel(row))">
                <dt>已授权</dt><dd>{{ scopeLabel(row.id) }}</dd>
              </div>
              <div v-if="mode === 'tools'"><dt>风险</dt><dd :class="{ 'tool-risk': row.detail === '高敏' }">{{ row.detail }}</dd></div>
            </dl>

            <template #actions>
              <template v-if="managedOwnership">
                <el-button v-if="platform.canDistributeResource(row.id)" link type="primary" :aria-label="`权限分配：${row.name}`" @click="openPermissions(row)">权限分配</el-button>
                <RouterLink v-if="row.scope === 'organization' && platform.canEditResourceConfiguration(row.id)"
                  :to="mode === 'skills' ? skillConfiguration(row) : assistantConfiguration(row)"
                  class="el-button el-button--primary is-link" :aria-label="`${mode === 'skills' ? '编辑' : '配置'}：${row.name}`">{{ mode === 'skills' ? '编辑' : '配置' }}</RouterLink>
                <RouterLink v-else :to="managedResourceDetail(row)" class="el-button el-button--primary is-link"
                  :aria-label="`查看：${row.name}`">查看</RouterLink>
                <RouterLink v-if="mode === 'assistants' && platform.visibleAssistants.some(item => item.id === row.id)" :to="assistantConversation(row)"
                  class="el-button el-button--primary is-link" :aria-label="`在工作门户对话：${row.name}`">在工作门户对话</RouterLink>
              </template>
              <template v-else-if="canOperate || canEditConnectors || platform.canDistributeResource(row.id)">
                <el-button v-if="mode === 'workbenches' && canOperate" link type="primary" @click="openEditor('workbench', row)">配置与升级</el-button>
                <el-button v-else-if="mode === 'connectors'" link type="primary" :disabled="!row.enabled" @click="test(row)">测试连接</el-button>
                <el-button v-else-if="mode === 'models' && !row.personalModel && canOperate" link type="primary" @click="openEditor('model', row)">编辑</el-button>
                <el-button v-if="platform.canDistributeResource(row.id)" link type="primary" @click="openPermissions(row)">{{ permissionLabel(row) }}</el-button>
              </template>
            </template>
            <template v-if="canOperate || canEditConnectors" #more>
              <el-dropdown-item v-if="canOperate && !row.personalModel && mode !== 'tools' && (mode !== 'models' || isPortalModel(row))" @click="platform.setAssetDiscoverable(row.id, !discoveryOpen(row.id))">
                {{ discoveryOpen(row.id) ? '停止开放申请' : '开放申请' }}
              </el-dropdown-item>
              <el-dropdown-item v-if="mode === 'connectors'" @click="openEditor('connector', row)">编辑</el-dropdown-item>
              <el-dropdown-item v-if="managedOwnership && row.scope !== 'organization'" @click="openTransfer([row.id])">变更归属人</el-dropdown-item>
              <el-dropdown-item v-if="canEditConnectors" @click="toggleConnector(row)">{{ row.enabled ? '停用' : '启用' }}</el-dropdown-item>
              <el-dropdown-item v-else-if="row.personalModel" @click="toggle([row], !row.enabled)">{{ row.enabled ? '强制停用' : '恢复' }}</el-dropdown-item>
              <el-dropdown-item v-else-if="mode !== 'assistants'" @click="toggle([row], !row.enabled)">{{ row.enabled ? '停用' : '启用' }}</el-dropdown-item>
              <el-dropdown-item v-if="canOperate && (managedOwnership || mode === 'connectors' || row.personalModel)" divided class="resource-card-danger"
                @click="remove(row)">删除</el-dropdown-item>
            </template>
          </AdminResourceCard>
        </div>
        <el-empty v-else :description="`暂无匹配的${title}`" :image-size="80" />
        <el-pagination v-if="filtered.length > pageSize" v-model:current-page="page" :page-size="pageSize" :total="filtered.length"
          :pager-count="5" layout="total, prev, pager, next" class="resource-management-pages" />
      </div>
    </div>

    <ToolPermissionDialog v-if="mode === 'tools'" :open="permissionOpen" :resource-id="permissionId"
      @update:open="value => { permissionOpen = value; if (!value) clearDetail() }" />
    <ResourcePermissionDialog v-else :open="permissionOpen" :resource-id="permissionId" via="admin"
      @update:open="value => { permissionOpen = value; if (!value) clearDetail() }" />
    <el-drawer :model-value="!!summary" :title="summary?.name ?? '配置摘要'" size="min(520px, 100vw)"
      @update:model-value="(value: boolean) => { if (!value) { summary = undefined; clearDetail() } }">
      <template v-if="summary">
        <el-descriptions :column="1" border>
          <el-descriptions-item v-if="summary.status" label="状态">{{ summary.status }}</el-descriptions-item>
          <el-descriptions-item v-if="summary.ownerId" label="归属">{{ summary.scope === 'organization' ? '企业组织' : owner(summary.ownerId)?.name ?? '—' }}</el-descriptions-item>
          <el-descriptions-item v-if="mode === 'models'" label="模型类型">{{ modelCategories[modelCategoryOf(summary)].label }}</el-descriptions-item>
          <el-descriptions-item label="用途">{{ summary.description || '—' }}</el-descriptions-item>
          <el-descriptions-item v-if="mode !== 'models' || isPortalModel(summary)" label="使用范围">{{ scopeLabel(summary.id) }}</el-descriptions-item>
          <el-descriptions-item v-if="mode === 'assistants'" label="资源绑定">
            {{ summaryBindings.join('、') || '未绑定资源' }}
          </el-descriptions-item>
          <el-descriptions-item v-if="instructionPreview" label="指令摘要">{{ instructionPreview }}</el-descriptions-item>
          <el-descriptions-item v-if="summary.connection" label="连接">{{ summary.connection.name }} · {{ summary.connection.status }}</el-descriptions-item>
        </el-descriptions>
        <div v-if="canOperate || canEditConnectors || platform.canDistributeResource(summary.id)" class="resource-editor-actions">
          <el-button v-if="platform.canDistributeResource(summary.id)" type="primary" @click="openPermissions(summary)">{{ permissionLabel(summary) }}</el-button>
          <el-button v-if="canOperate && managedOwnership && summary.scope !== 'organization' && summary.ownerId !== platform.currentUser.id" @click="openTransfer([summary.id])">变更归属人</el-button>
          <RouterLink v-if="mode === 'assistants' && summary.scope === 'organization' && platform.canEditResourceConfiguration(summary.id)"
            :to="assistantConfiguration(summary)" class="el-button">配置</RouterLink>
          <RouterLink v-if="mode === 'assistants' && platform.visibleAssistants.some(item => item.id === summary?.id)"
            :to="assistantConversation(summary)" class="el-button">在工作门户对话</RouterLink>
          <RouterLink v-if="mode === 'skills' && summary.scope === 'organization' && platform.canEditResourceConfiguration(summary.id)"
            :to="skillConfiguration(summary)" class="el-button">编辑</RouterLink>
          <el-button v-if="mode === 'workbenches' && canOperate" @click="openEditor('workbench', summary)">配置与升级</el-button>
          <el-button v-if="canEditConnectors" @click="openEditor('connector', summary)">编辑连接器</el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog :model-value="!!transferIds.length" title="变更归属人" width="min(480px, 92vw)"
      @update:model-value="(value: boolean) => { if (!value) transferIds = [] }">
      <el-form label-position="top">
        <el-form-item label="新归属人" required>
          <el-select v-model="recipient" filterable aria-label="新归属人">
            <el-option v-for="user in platform.users.filter(item => item.status !== 'disabled')" :key="user.id" :value="user.id" :label="user.name + ' · ' + user.department" />
          </el-select>
        </el-form-item>
        <el-checkbox v-model="retain">为原归属人保留使用权</el-checkbox>
        <p class="muted">移交后由新归属人管理授权。资源标识和已有授权继续有效。</p>
        <p class="muted">原归属人的个人模型不会随助理移交，将按使用者本人的默认模型回退。技能和连接器仍需检查新归属人的授权与身份。</p>
      </el-form>
      <template #footer><el-button @click="transferIds = []">取消</el-button><el-button type="primary" @click="transfer">确认移交</el-button></template>
    </el-dialog>

    <el-dialog v-model="bundleOpen" title="导入多资源包" width="min(620px, 94vw)" destroy-on-close>
      <el-form label-position="top">
        <el-form-item label="导入归属">
          <el-radio-group v-model="bundleScope" @change="bundleError = ''">
            <el-radio-button value="organization">企业组织</el-radio-button>
            <el-radio-button value="personal">个人成员</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="bundleScope === 'organization' && (!bundlePlan.length || bundlePlan.some(item => !item.existing))" label="初始编辑者" required>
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
    <SkillImportDialog v-if="canOperate && mode === 'skills'" v-model="skillImportOpen" via="admin" :initial-scope="ownership"
      @imported="scope => { ownership = scope; query = ''; page = 1 }" />

    <el-dialog :model-value="!!editor" :title="editorTitle" width="min(550px, 94vw)" destroy-on-close
      @update:model-value="(value: boolean) => { if (!value) { editor = undefined; form.credentialValue = ''; clearDetail() } }">
      <el-form label-position="top" @submit.prevent="saveEditor">
        <el-form-item :label="editor === 'plugin' ? '插件名称' : '名称'" required>
          <el-input v-model="form.name" maxlength="60" placeholder="输入名称" />
        </el-form-item>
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
        <template v-if="editor === 'model' || editor === 'workbench'">
          <el-form-item v-if="editor === 'model'" label="模型类型" required>
            <el-select v-model="form.modelCategory" aria-label="模型类型" :disabled="!!editingId">
              <el-option v-for="option in modelCategoryOptions" :key="option.value" :label="option.label" :value="option.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="用途说明"><el-input v-model="form.description" type="textarea" :rows="3" maxlength="400" /></el-form-item>
          <el-form-item v-if="editor === 'model'" label="模型连接" required>
            <el-select v-model="form.connectionId" filterable placeholder="选择模型服务">
              <el-option v-for="item in modelConnections" :key="item.id" :value="item.id" :label="item.name + ' · ' + item.status" />
            </el-select>
            <el-button link type="primary" class="resource-connection-link" @click="openModelConnection(form.connectionId)">配置模型连接</el-button>
          </el-form-item>
          <el-form-item v-else label="依赖资源">
            <el-select v-model="form.dependencies" filterable multiple clearable placeholder="选择依赖资源">
              <el-option v-for="item in dependentResources" :key="item.id" :value="item.id" :label="item.type + ' · ' + item.name" />
            </el-select>
          </el-form-item>
          <el-button v-if="editor === 'workbench'" @click="editingId && openEditor('plugin', rows.find(row => row.id === editingId))">上传插件版本</el-button>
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
      :connection-id="modelConnectionId" @saved="selectSavedModelConnection" />
  </section>
</template>

<style scoped>
.model-card-category { margin-top: 4px; }
.resource-management { container-type: inline-size; gap: 14px; }
.resource-management-selection, .resource-editor-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.resource-card-facts .tool-risk { color: #855518; }
.resource-management-selection { padding: 8px 12px; border-radius: 8px; background: var(--el-color-primary-light-9); }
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
.resource-credential { display: inline-flex; align-items: center; gap: 6px; }
.resource-credential i { width: 6px; height: 6px; flex: none; border-radius: 50%; background: var(--el-color-info); }
.resource-credential i.ready { background: var(--el-color-success); }
.resource-connection-link { margin-top: 4px; color: var(--el-color-primary); }
</style>
