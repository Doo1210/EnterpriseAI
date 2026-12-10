<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElDescriptions, ElDescriptionsItem, ElDrawer, ElMessage, ElMessageBox } from 'element-plus'
import { Bot, Cpu, Layers3, LayoutGrid, Plug, Puzzle, Search, Wrench, type LucideIcon } from 'lucide-vue-next'
import AdminAssistantConversation from '@/components/AdminAssistantConversation.vue'
import AssistantCard from '@/components/AssistantCard.vue'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import FilterTabs from '@/components/FilterTabs.vue'
import ModelCatalogCard from '@/components/ModelCatalogCard.vue'
import PageHeader from '@/components/PageHeader.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import ToolCatalogCard from '@/components/ToolCatalogCard.vue'
import { isConversationModel, isPortalModel, modelCategories, modelCategoryOf } from '@/modelConfiguration'
import { resourceUnavailableReason } from '@/resourceAvailability'
import { effectivePermissionLabels, formatEffectivePermissions, grantSummaryLabels, managedPermissionLabels } from '@/resourceGovernance'
import { assetTypeIcons, capabilityExtensionIcons, memberManagementBreadcrumb } from '@/resourceNavigation'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { activeConfiguration, capabilityConnectionId } from '@/stores/organizationAdminData'
import { usePlatformStore, type Resource } from '@/stores/platform'
import { useResourceManagementStore } from '@/stores/resourceManagement'

const sections = [
  { label: '助理', icon: Bot, filterOwnership: true },
  { label: '模型', icon: Cpu, filterOwnership: true },
  { label: '技能', icon: Layers3, filterOwnership: true },
  { label: '工具', icon: Wrench },
  { label: '工作台', icon: LayoutGrid },
  { label: '连接器', icon: Plug },
  { label: '能力扩展', icon: Puzzle },
] as const
type ResourceType = (typeof sections)[number]['label']

const scopes = [
  { value: 'all', label: '全部' },
  { value: 'owned', label: '自有' },
  { value: 'granted', label: '已获授权' },
] as const
type Scope = (typeof scopes)[number]['value']

interface ResourceSummary {
  id: string
  name: string
  icon?: string
  organizationAssistant?: boolean
  assistantGrant?: ReturnType<typeof platform.assistantGrantDetails>
  description: string
  reason: string
  metadata: string
  owned?: boolean
  authorizedCount?: number
  status?: string
  iconComponent?: LucideIcon
  model?: Pick<Resource, 'modelCategory' | 'modelIdentifier' | 'modelCapabilities'> & {
    supervision?: { owner: string; usage: { count: number; tokens: number } }
  }
  tool?: Resource
  facts?: { label: string; value: string }[]
}

const route = useRoute()
const platform = usePlatformStore()
const organization = useOrganizationAdminStore()
const management = useResourceManagementStore()
const access = useAssetAccessStore()
const member = computed(() => organization.resourceMemberFor(route.params.id))
const section = ref<ResourceType>('助理')
const scope = ref<Scope>('all')
const search = ref('')
const permissionId = ref('')
const viewedId = ref('')
const portalAssistantIds = computed(() => new Set(platform.visibleAssistants.map(assistant => assistant.id)))
const transferId = ref('')
const recipient = ref('')
const retainUse = ref(true)
const hasScope = computed(() => sections.some(item => item.label === section.value && 'filterOwnership' in item))
const title = computed(() => member.value ? member.value.name + '的资源' : '用户资源')
const parent = computed(() => memberManagementBreadcrumb(route.query))

function selectSection(type: ResourceType, nextScope: Scope = 'all', nextSearch = '') {
  section.value = type
  scope.value = nextScope
  search.value = nextSearch
  permissionId.value = ''
  viewedId.value = ''
  transferId.value = ''
}

function ownedResource(id: string) {
  const target = platform.sharingTarget(id)
  if ((target?.kind === 'assistant' || target?.kind === 'skill') && target.item.scope !== 'organization'
    && member.value && target.ownerId === member.value.id) return target
}

watch(() => [route.params.id, route.query.memberResourceType, route.query.memberResourceId,
  route.query.memberResourceScope, route.query.memberResourceSearch, route.query.memberResourceAction], () => {
  const target = typeof route.query.memberResourceId === 'string' ? ownedResource(route.query.memberResourceId) : undefined
  const type = (target?.kind ?? route.query.memberResourceType) === 'skill' ? '技能' : '助理'
  const nextScope = scopes.find(option => option.value === route.query.memberResourceScope)?.value ?? (target ? 'owned' : 'all')
  const nextSearch = typeof route.query.memberResourceSearch === 'string' ? route.query.memberResourceSearch : target?.item.name ?? ''
  selectSection(type, nextScope, nextSearch)
  if (target && route.query.memberResourceAction === 'permissions' && platform.canDistributeResource(target.item.id)) {
    permissionId.value = target.item.id
  }
}, { immediate: true })

function resourceDetail(item: ResourceSummary) {
  if (!member.value) return
  const query = { ...route.query, memberResourceScope: scope.value, memberResourceSearch: search.value,
    memberResourceAction: undefined, memberResourceId: undefined }
  if (section.value === '助理') {
    return { name: 'admin-member-assistant-detail', params: { memberId: member.value.id, id: item.id },
      query: { ...query, memberResourceType: 'assistant' } }
  }
  if (section.value === '技能' && item.owned) {
    return { name: 'admin-skill-detail', params: { id: item.id },
      query: { ...query, memberResourceOwner: member.value.id, memberResourceType: 'skill' } }
  }
}

async function manageResource(id: string, action: 'transfer' | 'toggle' | 'remove') {
  const target = ownedResource(id)
  if (!organization.isAdmin || !target) return
  if (action === 'transfer') {
    recipient.value = ''
    retainUse.value = true
    transferId.value = id
  } else if (action === 'toggle' && target.kind === 'skill') {
    const enabled = target.item.status === '停用'
    if (management.toggle(id, enabled)) ElMessage.success(enabled ? '已启用' : '已停用')
  } else if (action === 'remove') {
    try {
      await ElMessageBox.confirm(`确认删除「${target.item.name}」？关联授权将同时移除。`,
        '删除资源', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' })
    } catch { return }
    if (ownedResource(id) && management.remove(id)) ElMessage.success('已删除')
  }
}

function transferResource() {
  if (!ownedResource(transferId.value) || !management.transfer([transferId.value], recipient.value, retainUse.value)) {
    ElMessage.error('请选择启用的成员作为新归属人。')
    return
  }
  transferId.value = ''
  ElMessage.success('已变更归属人')
}

function authorizationSummary(id: string, memberId: string, labels: string[]) {
  const permissions = formatEffectivePermissions(labels)
  const sources = [...new Set(platform.capabilityGrantSources(id, memberId))]
  return [permissions && `权限 · ${permissions}`, ...sources].filter(Boolean).join(' · ')
}

const entries = computed<ResourceSummary[]>(() => {
  const user = member.value
  if (!user) return []
  const memberId = user.id
  const inactive = user.status === 'disabled'
  if (section.value === '助理') {
    return platform.assistants.flatMap(item => {
      const owned = item.scope !== 'organization' && platform.assistantOwner(item) === memberId
      const canUse = owned || platform.capabilityMemberIds(item.id, item.allowedUserIds).includes(memberId)
      const canEdit = platform.canEditResourceConfiguration(item.id, memberId)
      if (!canUse && !canEdit) return []
      const assistant = item.scope === 'organization' ? activeConfiguration(item) : item
      const reason = inactive ? '账号已停用。' : canUse
        ? platform.conversationAssistantIssue(item.id, memberId) || platform.modelSelectionForMember(memberId, assistant).reason
        : '仅获编辑权限，发起对话需要使用权。'
      return [{ id: item.id, name: assistant.name, description: assistant.description, icon: item.icon, owned, reason,
        organizationAssistant: item.scope === 'organization',
        metadata: '', assistantGrant: owned ? undefined : platform.assistantGrantDetails(item, memberId) }]
    })
  }
  if (section.value === '模型' || section.value === '技能' || section.value === '工具') {
    return platform.resources.flatMap<ResourceSummary>(item => {
      if (item.type !== section.value || (item.type === '模型' && !isPortalModel(item))) return []
      const owned = item.type !== '工具' && item.scope !== 'organization' && item.ownerId === memberId
      const rights = platform.resourceAccess(item.id, memberId)
      if (!owned && !rights.hasUsePermission && !rights.canEdit) return []
      const reason = inactive ? '账号已停用。' : !rights.hasUsePermission ? '仅获编辑权限，调用需要使用权。'
        : !rights.canUse ? rights.unavailableReason || resourceUnavailableReason(item) || '资源的使用条件未满足。'
        : isConversationModel(item) ? platform.modelQuota(item.id, memberId).reason : ''
      const permissions = item.type === '技能' ? grantSummaryLabels('skill', rights) : effectivePermissionLabels(rights)
      const row = {
        id: item.id, name: item.name, description: item.description, owned, reason,
        metadata: owned ? '自有' : authorizationSummary(item.id, memberId, permissions),
      }
      if (item.type === '工具') return [{ ...row, tool: item,
        facts: [{ label: '标识', value: item.toolIdentifier?.trim() || item.id }, { label: '风险', value: item.risk ?? '常规' }] }]
      const authorizedMembers = platform.capabilityMemberIds(item.id, item.allowedUserIds)
      if (item.type === '技能') return [{ ...row, iconComponent: assetTypeIcons.get('技能'), status: item.status,
        authorizedCount: authorizedMembers.length }]

      const model = { modelCategory: item.modelCategory, modelCapabilities: item.modelCapabilities,
        modelIdentifier: item.scope === 'organization' ? item.modelIdentifier : undefined,
        supervision: item.scope === 'organization' ? undefined : {
          owner: [user.name, user.department].filter(Boolean).join(' · '),
          usage: management.modelCalls(item.id),
        },
      }
      const connection = platform.organizationConnections.find(connection => connection.id === capabilityConnectionId(item))
      const status = item.status === '可用' && connection && connection.status !== '正常' ? '未连接' : item.status
      return [{ ...row, description: model.supervision ? '' : row.description, model, status,
        authorizedCount: authorizedMembers.filter(id => id !== item.ownerId).length,
        facts: [{ label: '模型类型', value: modelCategories[modelCategoryOf(item)].label }] }]
    })
  }
  if (section.value === '工作台') {
    return platform.workbenchCatalogItems.flatMap(item => {
      if (!access.hasAccess({ id: item.id, kind: 'workbench' }, memberId)) return []
      const reason = inactive ? '账号已停用。' : item.status !== 'active' ? '工作台已停用。'
        : organization.capabilityIssues(item.id, memberId).length ? '工作台的依赖或接入未就绪。' : ''
      const metadata = authorizationSummary(item.id, memberId, [managedPermissionLabels.use])
      const plugin = management.pluginFor(item.id)
      return [{ id: item.id, name: item.name, description: item.description, reason, metadata,
        status: item.status === 'active' ? undefined : '已停用',
        iconComponent: assetTypeIcons.get('工作台'),
        facts: [{ label: '插件版本', value: plugin ? `v${plugin.version} · ${plugin.loadStatus}` : '未关联插件' }] }]
    })
  }
  if (section.value === '连接器') {
    return access.connectors.flatMap(item => {
      const rights = platform.connectorAccess(item.id, memberId)
      if (!rights.hasUsePermission) return []
      const connection = management.connectors.find(connection => connection.id === item.id)
      return [{ id: item.id, name: connection?.name ?? item.name, description: management.pluginFor(item.id)?.description || item.description,
        reason: inactive ? '账号已停用。' : rights.reason,
        metadata: authorizationSummary(item.id, memberId, [managedPermissionLabels.use]),
        status: connection?.status !== '正常' ? connection?.status : undefined,
        iconComponent: assetTypeIcons.get(item.type === 'MCP' ? 'MCP' : '连接器'),
        facts: [{ label: '连接类型', value: item.type }] }]
    })
  }
  return platform.capabilityExtensions.flatMap(item => {
    if (!access.hasAccess(item, memberId)) return []
    return [{ id: item.id, name: item.name, description: item.description,
      reason: inactive ? '账号已停用。' : '', metadata: authorizationSummary(item.id, memberId, [managedPermissionLabels.use]),
      iconComponent: capabilityExtensionIcons.get(item.id),
      facts: [{ label: '默认状态', value: item.defaultEnabled ? '默认启用' : '默认停用' }] }]
  })
})

const viewed = computed(() => entries.value.find(item => item.id === viewedId.value))
const visible = computed(() => {
  const term = search.value.trim().toLowerCase()
  return entries.value.filter(item => {
    const matchesFilter = hasScope.value
      ? scope.value === 'all' || item.owned === (scope.value === 'owned')
      : !item.reason
    return matchesFilter && [item.name, item.description, item.model?.modelIdentifier, item.tool?.toolIdentifier, item.tool?.id]
      .some(value => value?.toLowerCase().includes(term))
  })
})
const emptyDescription = computed(() => {
  if (search.value.trim()) return '没有符合搜索条件的资源'
  return (hasScope.value ? '当前范围暂无' : '暂无可用的') + section.value
})
</script>

<template>
  <section class="page page-surface page-with-control-inset list-page member-resources" :aria-label="title">
    <PageHeader :title="title" :parent="parent" />
    <div v-if="member" class="page-body list-split member-resource-layout">
      <nav class="member-resource-nav" aria-label="用户资源分类">
        <ul>
          <li v-for="item in sections" :key="item.label">
            <button type="button" :aria-current="section === item.label ? 'true' : undefined"
              aria-controls="member-resource-catalog" @click="section !== item.label && selectSection(item.label)">
              <component :is="item.icon" :size="16" :stroke-width="1.75" aria-hidden="true" />
              {{ item.label }}
            </button>
          </li>
        </ul>
      </nav>
      <section id="member-resource-catalog" class="list-column member-resource-catalog" :aria-label="section">
        <div class="page-toolbar page-tab-toolbar member-resource-toolbar">
          <FilterTabs v-if="hasScope" v-model="scope" :options="scopes" label="资源归属" />
          <el-input v-model="search" class="filter-field admin-list-search" :prefix-icon="Search"
            :aria-label="'搜索' + section" :placeholder="'搜索' + section" clearable />
          <span class="muted member-resource-count" role="status">{{ visible.length }} 项</span>
        </div>
        <div v-if="visible.length" :key="section" class="admin-resource-grid list-scroll member-resource-grid">
          <template v-for="item in visible" :key="item.id">
            <AssistantCard v-if="section === '助理'" :name="item.name" :description="item.description"
              :icon="item.icon" :detail="resourceDetail(item)" :unavailable-reason="item.reason"
              :authorized-count="item.owned ? platform.assistantAuthorizedMemberCount(item.id) : undefined" :grant="item.assistantGrant">
              <template #actions>
                <AssistantCardAction kind="view" text="查看" :name="item.name" :to="resourceDetail(item)" />
                <AssistantCardAction v-if="item.owned && platform.canDistributeResource(item.id)" kind="grant" text="授权" :name="item.name" @click="permissionId = item.id" />
                <AdminAssistantConversation v-if="item.organizationAssistant" :assistant-id="item.id" :name="item.name" icon-only />
                <AssistantCardAction v-else-if="portalAssistantIds.has(item.id)" kind="chat" label="在工作门户对话" :name="item.name"
                  :to="{ path: '/work/chat', query: { assistant: item.id } }" />
              </template>
              <template v-if="item.owned && organization.isAdmin" #more>
                <el-dropdown-item @click="manageResource(item.id, 'transfer')">变更归属人</el-dropdown-item>
                <el-dropdown-item divided @click="manageResource(item.id, 'remove')">删除</el-dropdown-item>
              </template>
            </AssistantCard>
            <ModelCatalogCard v-else-if="item.model" opens-dialog :name="item.name"
              :model-category="item.model.modelCategory" :capabilities="item.model.modelCapabilities"
              :identifier="item.model.modelIdentifier" :supervision="item.model.supervision"
              :status="item.status === '可用' ? undefined : item.status" :unavailable-reason="item.reason"
              :authorized-count="item.authorizedCount" @open="viewedId = item.id">
              <template #actions>
                <AssistantCardAction kind="view" text="查看" label="查看模型" :name="item.name" @click="viewedId = item.id" />
              </template>
            </ModelCatalogCard>
            <ToolCatalogCard v-else-if="item.tool" :tool="item.tool" :unavailable-reason="item.reason">
              <template #actions>
                <AssistantCardAction kind="view" text="查看" label="查看" :name="item.name" @click="viewedId = item.id" />
              </template>
            </ToolCatalogCard>
            <AssistantCard v-else :compact="section !== '技能'" :name="item.name"
              :description="item.description || '暂无用途说明'" :icon-component="item.iconComponent"
              :detail="resourceDetail(item)" :opens-dialog="!resourceDetail(item)"
              :authorized-count="item.authorizedCount"
              :unavailable-reason="item.reason" @open="viewedId = item.id">
              <template v-if="section !== '技能' && item.status" #subtitle><small class="muted">{{ item.status }}</small></template>
              <template #actions>
                <AssistantCardAction kind="view" text="查看" :label="section === '技能' ? '查看技能' : '查看'"
                  :name="item.name" :to="resourceDetail(item)" @click="!resourceDetail(item) && (viewedId = item.id)" />
                <AssistantCardAction v-if="item.owned && platform.canDistributeResource(item.id)"
                  kind="grant" text="授权" :name="item.name" @click="permissionId = item.id" />
              </template>
              <template v-if="item.owned && organization.isAdmin" #more>
                <el-dropdown-item @click="manageResource(item.id, 'transfer')">变更归属人</el-dropdown-item>
                <el-dropdown-item @click="manageResource(item.id, 'toggle')">{{ item.status === '停用' ? '启用' : '停用' }}</el-dropdown-item>
                <el-dropdown-item divided @click="manageResource(item.id, 'remove')">删除</el-dropdown-item>
              </template>
            </AssistantCard>
          </template>
        </div>
        <el-empty v-else :description="emptyDescription" :image-size="72">
          <el-button v-if="search.trim()" @click="search = ''">清除搜索</el-button>
        </el-empty>
      </section>
    </div>
    <el-empty v-else description="用户不存在或当前账号无权查看" :image-size="72" />
    <ElDrawer :model-value="!!viewed" :title="viewed?.name ?? '资源摘要'" size="min(520px, 100vw)"
      @update:model-value="(value: boolean) => { if (!value) viewedId = '' }">
      <ElDescriptions v-if="viewed" :column="1" border>
        <ElDescriptionsItem v-if="viewed.description" label="用途">{{ viewed.description }}</ElDescriptionsItem>
        <ElDescriptionsItem v-for="fact in viewed.facts" :key="fact.label" :label="fact.label">{{ fact.value }}</ElDescriptionsItem>
        <ElDescriptionsItem label="当前可用状态">{{ viewed.reason ? '不可用' : '可用' }}</ElDescriptionsItem>
        <ElDescriptionsItem v-if="viewed.reason" label="不可用原因">{{ viewed.reason }}</ElDescriptionsItem>
        <ElDescriptionsItem label="该用户的授权">{{ viewed.metadata || '—' }}</ElDescriptionsItem>
        <ElDescriptionsItem v-if="viewed.authorizedCount !== undefined" label="已授权人数">{{ viewed.authorizedCount }} 人</ElDescriptionsItem>
      </ElDescriptions>
    </ElDrawer>
    <ResourcePermissionDialog v-if="member" :open="!!permissionId" :resource-id="permissionId" via="admin"
      @update:open="value => { if (!value) permissionId = '' }" />
    <el-dialog :model-value="!!transferId" title="变更归属人" width="min(480px, 92vw)"
      @update:model-value="(value: boolean) => { if (!value) transferId = '' }">
      <el-form label-position="top">
        <el-form-item label="新归属人" required>
          <el-select v-model="recipient" filterable aria-label="新归属人">
            <el-option v-for="user in platform.users.filter(item => item.status !== 'disabled' && item.id !== member?.id)"
              :key="user.id" :value="user.id" :label="user.name + ' · ' + user.department" />
          </el-select>
        </el-form-item>
        <el-checkbox v-model="retainUse">为原归属人保留使用权</el-checkbox>
        <p class="muted">移交保留资源标识和现有授权。新归属人需要核对模型和资源依赖。</p>
      </el-form>
      <template #footer>
        <el-button @click="transferId = ''">取消</el-button>
        <el-button type="primary" :disabled="!recipient" @click="transferResource">确认移交</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
.member-resource-layout { display: grid; grid-template-columns: 156px minmax(0, 1fr); gap: 20px; }
.member-resource-nav { min-width: 0; padding: 12px 8px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface-muted); overflow: auto; }
.member-resource-nav ul { display: grid; gap: 2px; margin: 0; padding: 0; list-style: none; }
.member-resource-nav button {
  display: flex; align-items: center; gap: 8px; width: 100%; min-height: 38px; padding: 7px 9px;
  border: 0; border-inline-start: 3px solid transparent; border-radius: 6px; background: transparent;
  color: var(--text-secondary); text-align: start; white-space: nowrap; font-size: 13px; font-weight: 550;
}
.member-resource-nav button:hover { background: var(--surface-hover); color: var(--text); }
.member-resource-nav button:focus-visible { outline-offset: -2px; }
.member-resource-nav button[aria-current] { border-inline-start-color: var(--accent); background: var(--soft); color: var(--accent); font-weight: 650; }
.member-resource-catalog { container-type: inline-size; }
.member-resource-toolbar { margin-bottom: 12px; padding-inline: 0; }
.member-resource-toolbar .admin-list-search { flex: 0 1 280px; min-width: 0; }
.member-resource-count { margin-inline-start: auto; font-size: 13px; white-space: nowrap; }
.member-resource-grid { grid-auto-rows: max-content; }
@container (max-width: 640px) {
  .member-resource-layout { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); gap: 12px; }
  .member-resource-nav { padding: 0; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; background: transparent; }
  .member-resource-nav ul { display: flex; }
  .member-resource-nav li { flex: 1 0 auto; }
  .member-resource-nav button { justify-content: center; min-height: 40px; padding: 6px 9px; border: 0; border-bottom: 2px solid transparent; border-radius: 0; }
  .member-resource-nav button svg { display: none; }
  .member-resource-nav button[aria-current] { border-bottom-color: var(--accent); background: transparent; }
}
</style>
