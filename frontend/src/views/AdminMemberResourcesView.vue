<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Bot, Cpu, Layers3, LayoutGrid, Plug, Puzzle, Search, Wrench } from 'lucide-vue-next'
import AssetCard from '@/components/AssetCard.vue'
import FilterTabs from '@/components/FilterTabs.vue'
import PageHeader from '@/components/PageHeader.vue'
import { capabilityExtensionCatalog, isAssetDiscoverable } from '@/assetAccess'
import { isConversationModel, isPortalModel, type ModelCategory } from '@/modelConfiguration'
import { resourceUnavailableReason } from '@/resourceAvailability'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { activeConfiguration } from '@/stores/organizationAdminData'
import { usePlatformStore } from '@/stores/platform'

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
  description: string
  reason: string
  metadata: string
  owned?: boolean
  modelCategory?: ModelCategory
}

const route = useRoute()
const platform = usePlatformStore()
const organization = useOrganizationAdminStore()
const access = useAssetAccessStore()
const member = computed(() => organization.canVisitAdmin('admin-member-resources')
  ? organization.visibleMembers.find(item => item.id === route.params.id) : undefined)
const section = ref<ResourceType>('助理')
const scope = ref<Scope>('all')
const search = ref('')
const hasScope = computed(() => sections.some(item => item.label === section.value && 'filterOwnership' in item))
const title = computed(() => member.value ? member.value.name + '的资源' : '用户资源')
const parent = computed(() => ({ label: '用户管理', to: { name: 'admin-members', query: route.query } }))

watch(() => route.params.id, () => { section.value = '助理' })
watch([section, () => route.params.id], () => {
  scope.value = 'all'
  search.value = ''
})

function authorizationSummary(id: string, memberId: string, canUse: boolean, canEdit: boolean) {
  const canCopy = section.value === '技能' && platform.matchingAssignments(id, memberId).some(grant => grant.permission === 'copy')
  const permissions = [canUse && (canCopy ? '使用与复制' : '使用'), canEdit && '编辑'].filter(Boolean).join('、')
  const sources = [...new Set(platform.capabilityGrantSources(id, memberId))]
  return [permissions && `权限 · ${permissions}`, ...sources, canEdit && '编辑授权'].filter(Boolean).join(' · ')
}

const entries = computed<ResourceSummary[]>(() => {
  const user = member.value
  if (!user) return []
  const memberId = user.id
  const inactive = user.status === 'disabled'
  if (section.value === '助理') {
    return [platform.generalAssistant, ...platform.assistants].flatMap(item => {
      const builtIn = item.id === 'default'
      const owned = !builtIn && item.scope !== 'organization' && platform.assistantOwner(item) === memberId
      const canUse = builtIn || owned || platform.capabilityMemberIds(item.id, item.allowedUserIds).includes(memberId)
      const canEdit = platform.canEditResourceConfiguration(item.id, memberId)
      if (!canUse && !canEdit) return []
      const assistant = item.scope === 'organization' ? activeConfiguration(item) : item
      const reason = inactive ? '账号已停用。' : canUse
        ? platform.conversationAssistantIssue(item.id, memberId) || platform.modelSelectionForMember(memberId, assistant).reason
        : '仅获编辑权限，发起对话需要使用权。'
      const metadata = builtIn ? '平台默认' : owned ? '自有' : authorizationSummary(item.id, memberId, canUse, canEdit)
      return [{ id: item.id, name: assistant.name, description: assistant.description, owned, reason, metadata }]
    })
  }
  if (section.value === '模型' || section.value === '技能' || section.value === '工具') {
    return platform.resources.flatMap(item => {
      if (item.type !== section.value || (item.type === '模型' && !isPortalModel(item))) return []
      const owned = item.type !== '工具' && item.scope !== 'organization' && item.ownerId === memberId
      const rights = platform.resourceAccess(item.id, memberId)
      if (!owned && !rights.hasUsePermission && !rights.canEdit) return []
      const reason = inactive ? '账号已停用。' : !rights.hasUsePermission ? '仅获编辑权限，调用需要使用权。'
        : !rights.canUse ? rights.unavailableReason || resourceUnavailableReason(item) || '资源的使用条件未满足。'
        : isConversationModel(item) ? platform.modelQuota(item.id, memberId).reason : ''
      return [{ id: item.id, name: item.name, description: item.description, modelCategory: item.modelCategory,
        owned, reason, metadata: owned ? '自有' : authorizationSummary(item.id, memberId, rights.hasUsePermission, rights.canEdit) }]
    })
  }
  if (section.value === '工作台') {
    return platform.workbenchCatalogItems.flatMap(item => {
      const authorized = access.hasAccess({ id: item.id, kind: 'workbench' }, memberId)
      const demo = platform.hasDemoWorkbenchShortcut(item, memberId)
      if (!authorized && !demo && !isAssetDiscoverable(item)) return []
      const issues = authorized || demo ? organization.capabilityIssues(item.id, memberId) : []
      const reason = inactive ? '账号已停用。' : item.status !== 'active' ? '工作台已停用。'
        : !authorized && !demo ? '尚未开通。' : issues.length ? '工作台的依赖或接入未就绪。' : ''
      const metadata = authorized ? authorizationSummary(item.id, memberId, true, false) : demo ? '演示开通' : ''
      return [{ id: item.id, name: item.name, description: item.description, reason, metadata }]
    })
  }
  if (section.value === '连接器') {
    return access.connectors.flatMap(item => {
      const rights = platform.connectorAccess(item.id, memberId)
      if (!rights.hasUsePermission && !platform.connectorIsDiscoverable(item.id)) return []
      return [{ id: item.id, name: item.name, description: item.description,
        reason: inactive ? '账号已停用。' : rights.reason,
        metadata: [item.type, ...new Set(rights.sources)].join(' · ') }]
    })
  }
  return capabilityExtensionCatalog.map(item => {
    const available = access.hasAccess(item, memberId)
    const sources = platform.capabilityGrantSources(item.id, memberId)
    return { id: item.id, name: item.name, description: item.description,
      reason: inactive ? '账号已停用。' : available ? '' : access.usesDemoActivation(item) ? '尚未开通。' : '尚未获得使用权。',
      metadata: !available ? '' : sources.length ? authorizationSummary(item.id, memberId, true, false) : '演示开通' }
  })
})

const visible = computed(() => {
  const term = search.value.trim().toLowerCase()
  return entries.value.filter(item => (!hasScope.value || scope.value === 'all' || item.owned === (scope.value === 'owned'))
    && [item.name, item.description].some(value => value.toLowerCase().includes(term)))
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
              aria-controls="member-resource-catalog" @click="section = item.label">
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
        <div v-if="visible.length" :key="section" class="asset-grid list-scroll member-resource-grid">
          <AssetCard v-for="item in visible" :key="item.id" :type="section" :name="item.name"
            :description="item.description" :metadata="item.metadata" :status="item.reason ? '暂不可用' : '可用'"
            :model-category="item.modelCategory">
            <template v-if="item.reason" #notice><p class="member-resource-reason">{{ item.reason }}</p></template>
          </AssetCard>
        </div>
        <el-empty v-else :description="search.trim() ? '没有符合搜索条件的资源' : '当前范围暂无' + section" :image-size="72">
          <el-button v-if="search.trim()" @click="search = ''">清除搜索</el-button>
        </el-empty>
      </section>
    </div>
    <el-empty v-else description="用户不存在或当前账号无权查看" :image-size="72" />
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
.member-resource-catalog { container: asset-catalog / inline-size; --asset-link: var(--accent); }
.member-resource-toolbar { margin-bottom: 12px; }
.member-resource-toolbar .admin-list-search { flex: 0 1 280px; min-width: 0; }
.member-resource-count { margin-inline-start: auto; font-size: 13px; white-space: nowrap; }
.member-resource-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 275px), 1fr)); grid-auto-rows: max-content; gap: 14px; }
.member-resource-reason { margin: 0 0 10px; color: var(--muted); font-size: 13px; line-height: 1.5; }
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
