<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { adminCardStatus } from '@/adminCatalogs'
import { ElDescriptions, ElDescriptionsItem, ElDrawer, ElMessage, ElMessageBox } from 'element-plus'
import { ChevronLeft, ChevronRight, Search } from 'lucide-vue-next'
import AdminAssistantConversation from '@/components/AdminAssistantConversation.vue'
import AdminBundleAuthorizationVersions from '@/components/AdminBundleAuthorizationVersions.vue'
import AssistantCard from '@/components/AssistantCard.vue'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import DeleteByNameDialog, { type DeleteTarget } from '@/components/DeleteByNameDialog.vue'
import FilterTabs from '@/components/FilterTabs.vue'
import ModelCatalogCard from '@/components/ModelCatalogCard.vue'
import PageHeader from '@/components/PageHeader.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import ToolCatalogCard from '@/components/ToolCatalogCard.vue'
import ResourceInfoDialog from '@/components/ResourceInfoDialog.vue'
import ResourceMenuLabel from '@/components/ResourceMenuLabel.vue'
import DetailBlock from '@/components/asset-details/DetailBlock.vue'
import { useMemberResourceCatalog, type MemberResourceSection, type ResourceSummary } from '@/memberResourceCatalog'
import { matchesResourceSearch, memberManagementBreadcrumb } from '@/resourceNavigation'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'
import { useResourceManagementStore } from '@/stores/resourceManagement'

const scopes = [
  { value: 'all', label: '全部' },
  { value: 'owned', label: '自有' },
  { value: 'granted', label: '已获授权' },
] as const
type Scope = (typeof scopes)[number]['value']

const route = useRoute()
const platform = usePlatformStore()
const organization = useOrganizationAdminStore()
const management = useResourceManagementStore()
const catalog = useMemberResourceCatalog()
const member = computed(() => organization.resourceMemberFor(route.params.id))
const sections = computed(() => {
  const id = member.value?.id
  return id ? catalog.sectionsFor(id).map(item => ({ ...item, ...catalog.directoryFor(id, item) })) : []
})
const sectionKey = (item: MemberResourceSection) => item.id ? 'extension:' + item.id : item.type
const categoryNav = useTemplateRef<HTMLElement>('categoryNav')
const selectedKey = ref('助理')
const selected = computed(() => sections.value.find(item => sectionKey(item) === selectedKey.value))
const section = computed(() => selected.value?.type ?? '助理')
const sectionLabel = computed(() => selected.value?.label ?? '助理')
const scope = ref<Scope>('all')
const search = ref('')
const showSources = ref(false)
const permissionId = ref('')
const viewedId = ref('')
const portalAssistantIds = computed(() => new Set(platform.visibleAssistants.map(assistant => assistant.id)))
const transferId = ref('')
const deletingAssistant = ref<DeleteTarget>()
const recipient = ref('')
const retainUse = ref(true)
const hasScope = computed(() => ['助理', '模型', '技能', 'MCP', '知识'].includes(section.value))
const title = computed(() => member.value ? member.value.name + '的资源' : '用户资源')
const parent = computed(() => memberManagementBreadcrumb(route.query))

function selectSection(type: string, nextScope: Scope = 'all', nextSearch = '') {
  showSources.value = false
  const match = sections.value.find(item => sectionKey(item) === type) ?? sections.value[0]
  selectedKey.value = match ? sectionKey(match) : ''
  scope.value = nextScope
  search.value = nextSearch
  permissionId.value = ''
  viewedId.value = ''
  transferId.value = ''
  deletingAssistant.value = undefined
}

const hasPrevious = ref(false)
const hasNext = ref(false)
function updateNavEdges() {
  const nav = categoryNav.value
  if (!nav) return
  hasPrevious.value = nav.scrollLeft > 1
  hasNext.value = nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 1
}

function scrollCategories(direction: number) {
  const nav = categoryNav.value
  if (nav) nav.scrollBy({ left: direction * nav.clientWidth * 0.75 })
}

function revealCategory() {
  categoryNav.value?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  updateNavEdges()
}

watch([selectedKey, sections], revealCategory, { flush: 'post' })
watch(categoryNav, (nav, _, onCleanup) => {
  if (!nav) return
  const observer = new ResizeObserver(revealCategory)
  observer.observe(nav)
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })

watch(selected, item => {
  if (!item && member.value) selectSection('助理')
})

function ownedResource(id: string) {
  const target = platform.sharingTarget(id)
  if ((target?.kind === 'assistant' || target?.kind === 'skill') && target.item.scope !== 'organization'
    && organization.canInspectResource(target.kind === 'assistant' ? '助理' : '技能')
    && member.value && target.ownerId === member.value.id) return target
}

watch(() => [route.params.id, route.query.memberResourceType, route.query.memberResourceId,
  route.query.memberResourceScope, route.query.memberResourceSearch, route.query.memberResourceAction], () => {
  const target = typeof route.query.memberResourceId === 'string' ? ownedResource(route.query.memberResourceId) : undefined
  const kind = target?.kind ?? route.query.memberResourceType
  const type = kind === 'skill' ? '技能' : kind === 'mcp' ? 'MCP' : kind === 'knowledge' ? '知识' : '助理'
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
  if (section.value === '技能') {
    return { name: 'admin-member-skill-detail', params: { memberId: member.value.id, id: item.id },
      query: { ...query, memberResourceType: 'skill' } }
  }
  if (section.value === 'MCP' || section.value === '知识') {
    const kind = section.value === 'MCP' ? 'mcp' : 'knowledge'
    return { name: 'admin-member-asset-detail', params: { memberId: member.value.id, kind, id: item.id },
      query: { ...query, memberResourceType: kind } }
  }
}

async function manageResource(id: string, action: 'transfer' | 'remove') {
  const target = ownedResource(id)
  if (!organization.isAdmin || !target) return
  if (action === 'transfer') {
    recipient.value = ''
    retainUse.value = true
    transferId.value = id
  } else if (action === 'remove') {
    if (target.kind === 'assistant') {
      deletingAssistant.value = { id, name: target.item.name }
      return
    }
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

const entries = computed(() => selected.value?.entries(selected.value.id ? search.value : '') ?? [])
const viewed = computed(() => entries.value.find(item => item.id === viewedId.value))
const references = computed(() => {
  if (!member.value || !viewed.value || !['连接器', '工具'].includes(section.value)) return []
  const connector = section.value === '连接器'
  return platform.portalReferencesFor(member.value.id, viewed.value.id, connector)
    .map(item => `${item.kind} · ${item.name}`)
})
const visible = computed(() => {
  const term = search.value.trim().toLowerCase()
  if (selected.value?.id === 'ontology' || selected.value?.id === 'workflow') return entries.value
  return entries.value.filter(item => {
    const matchesFilter = !hasScope.value || scope.value === 'all' || item.owned === (scope.value === 'owned')
    if (!matchesFilter) return false
    if (section.value === '助理') return [item.name, item.description].some(value => value.toLocaleLowerCase().includes(term))
    return matchesResourceSearch(item.model ?? item.tool ?? item, term)
  })
})
const emptyDescription = computed(() => {
  if (search.value.trim()) return '没有符合搜索条件的资源'
  return '当前范围暂无' + sectionLabel.value
})
</script>

<template>
  <section class="page page-surface page-with-control-inset list-page member-resources" :aria-label="title">
    <PageHeader :title="title" :parent="parent">
      <div v-if="member" class="member-resource-categories">
        <button v-if="hasPrevious" type="button" class="category-scroll previous" aria-label="向左滚动资源分类" @click="scrollCategories(-1)">
          <ChevronLeft :size="17" aria-hidden="true" />
        </button>
        <nav ref="categoryNav" class="page-tabs member-resource-nav" aria-label="用户资源分类" @scroll.passive="updateNavEdges">
          <button v-for="item in sections" :key="sectionKey(item)" type="button" class="page-tab"
            :aria-label="item.label" :aria-description="`共 ${item.count} 项`"
            :aria-pressed="selectedKey === sectionKey(item)" aria-controls="member-resource-catalog"
            @click="selectedKey !== sectionKey(item) && selectSection(sectionKey(item))">
            <component :is="item.icon" :size="17" :stroke-width="1.8" aria-hidden="true" />
            <ResourceMenuLabel :label="item.label" :count="item.count" />
          </button>
        </nav>
        <button v-if="hasNext" type="button" class="category-scroll next" aria-label="向右滚动资源分类" @click="scrollCategories(1)">
          <ChevronRight :size="17" aria-hidden="true" />
        </button>
      </div>
    </PageHeader>
    <section v-if="member && selected" id="member-resource-catalog" class="page-body list-column member-resource-catalog" :aria-label="sectionLabel">
      <div class="page-toolbar page-tab-toolbar member-resource-toolbar">
        <FilterTabs v-if="hasScope" v-model="scope" :options="scopes" label="资源归属" />
        <el-input v-model="search" class="filter-field admin-list-search" :prefix-icon="Search"
          :aria-label="'搜索' + sectionLabel" :placeholder="'搜索' + sectionLabel" clearable />
        <el-button v-if="visible.length" @click="showSources = true">授权来源</el-button>
        <span class="muted member-resource-count" role="status">{{ visible.length }} 项</span>
      </div>
      <div v-if="visible.length" :key="selectedKey" class="admin-resource-grid list-scroll member-resource-grid">
        <template v-for="item in visible" :key="item.id">
          <AssistantCard v-if="section === '助理'" :name="item.name" :description="item.description"
            kind="助理" :detail="resourceDetail(item)" :unavailable-reason="item.reason"
            :metadata="item.metadata" :authorized-count="item.grant ? undefined : item.authorizedCount" :grant="item.grant">
            <template #actions>
              <AssistantCardAction v-if="item.owned && platform.canDistributeResource(item.id)" kind="grant" text="管理授权" :name="item.name" @click="permissionId = item.id" />
              <AssistantCardAction kind="view" text="查看" :secondary="item.owned && platform.canDistributeResource(item.id)" :name="item.name" :to="resourceDetail(item)" />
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
            :description="item.description" :grant="item.grant" :model-category="item.model.modelCategory" :capabilities="item.model.modelCapabilities"
            :identifier="item.model.modelIdentifier"
            :status="adminCardStatus(item.status)" :unavailable-reason="item.reason"
            :owner-label="item.owned ? '本人接入' : undefined" @open="viewedId = item.id" />
          <ToolCatalogCard v-else-if="item.tool" :tool="item.tool" :unavailable-reason="item.reason"
            :current-version="item.bundle?.version" :grant="item.grant" opens-dialog @open="viewedId = item.id" />
          <AssistantCard v-else :compact="section !== '技能' && section !== 'MCP'" :name="item.name"
            :description="item.description || '暂无用途说明'" :kind="section" :icon-component="selected?.id ? selected.icon : undefined"
            :status="adminCardStatus(item.status)"
            :detail="resourceDetail(item)" :opens-dialog="!resourceDetail(item)"
            :metadata="item.metadata" :current-version="section === '连接器' ? undefined : item.bundle?.version"
            :grant="item.grant" :authorized-count="item.grant ? undefined : item.authorizedCount"
            :unavailable-reason="item.reason" @open="viewedId = item.id">
            <template v-if="item.categoryLabel" #subtitle><small class="muted">{{ item.categoryLabel }}</small></template>
            <template v-if="section === '技能'" #actions>
              <AssistantCardAction kind="view" text="查看" label="查看技能" :name="item.name" :to="resourceDetail(item)" />
              <AssistantCardAction v-if="item.owned && platform.canDistributeResource(item.id) && !platform.needsAuthorizationUpgrade(item.id)" kind="grant" text="管理授权" :name="item.name" @click="permissionId = item.id" />
            </template>
            <template v-if="section === '技能' && item.owned && organization.isAdmin" #more>
              <el-dropdown-item @click="manageResource(item.id, 'transfer')">变更归属人</el-dropdown-item>
              <el-dropdown-item divided @click="manageResource(item.id, 'remove')">删除</el-dropdown-item>
            </template>
          </AssistantCard>
        </template>
      </div>
      <el-empty v-else :description="emptyDescription" :image-size="72">
        <el-button v-if="search.trim()" @click="search = ''">清除搜索</el-button>
      </el-empty>
    </section>
    <el-empty v-else :description="member ? '该用户暂无可查看的资源分类' : '用户不存在或当前账号无权查看'" :image-size="72" />
    <el-dialog v-model="showSources" :title="sectionLabel + '授权来源'" width="min(600px, calc(100vw - 24px))" append-to-body align-center destroy-on-close>
      <dl class="source-list">
        <div v-for="item in visible" :key="item.id">
          <dt>{{ item.name }}</dt>
          <dd>{{ item.authorization || (item.owned ? '自有' : '—') }}</dd>
        </div>
      </dl>
    </el-dialog>
    <ResourceInfoDialog v-if="member && viewed?.model" :id="viewed.id"
      :inspection="{ member, model: viewed.model, authorizedCount: viewed.authorizedCount, usage: management.modelCalls(viewed.id) }" @close="viewedId = ''" />
    <ElDrawer v-else :model-value="!!viewed" :title="viewed?.name ?? '资源详情'" destroy-on-close
      size="min(580px, 100vw)"
      @update:model-value="(value: boolean) => { if (!value) viewedId = '' }">
      <ElDescriptions v-if="viewed" :column="1" border>
        <ElDescriptionsItem v-if="viewed.description" label="用途">{{ viewed.description }}</ElDescriptionsItem>
        <ElDescriptionsItem v-for="fact in viewed.facts" :key="fact.label" :label="fact.label">{{ fact.value }}</ElDescriptionsItem>
        <ElDescriptionsItem label="当前可用状态">{{ viewed.reason ? '不可用' : '可用' }}</ElDescriptionsItem>
        <ElDescriptionsItem v-if="viewed.reason" label="不可用原因">{{ viewed.reason }}</ElDescriptionsItem>
        <ElDescriptionsItem label="该用户的授权">{{ viewed.authorization || '—' }}</ElDescriptionsItem>
        <ElDescriptionsItem v-if="viewed.authorizedCount !== undefined" label="已授权人数">{{ viewed.authorizedCount }} 人</ElDescriptionsItem>
        <ElDescriptionsItem v-if="viewed.bundle" label="版本">
          <AdminBundleAuthorizationVersions :current-version="viewed.bundle.version" :authorized-version="viewed.bundle.authorizedVersion" />
        </ElDescriptionsItem>
        <ElDescriptionsItem v-if="references.length" label="配置引用">
          <div v-for="(reference, index) in references" :key="index">{{ reference }}</div>
        </ElDescriptionsItem>
      </ElDescriptions>
      <div v-if="viewed?.sections" :key="viewed.id" class="member-resource-details">
        <DetailBlock v-for="block in viewed.sections" :key="block.title" :section="block" />
      </div>
    </ElDrawer>
    <DeleteByNameDialog v-model="deletingAssistant" kind="助理"
      :remove="(id, name) => ownedResource(id)?.kind === 'assistant' && management.remove(id, name)" />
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
.source-list { max-height: 60dvh; overflow-y: auto; margin: 0; }
.source-list > div { padding: 12px 0; border-bottom: 1px solid var(--line); overflow-wrap: anywhere; }
.source-list dt { font-weight: 600; }
.source-list dd { margin: 5px 0 0; color: var(--muted); }
.member-resource-details { display: grid; gap: 20px; margin-top: 20px; container: asset-detail-main / inline-size; }
.member-resource-categories { position: relative; margin-inline: var(--page-control-inline); box-shadow: inset 0 -1px var(--line); }
.member-resource-nav {
  gap: clamp(14px, 10cqi - 90px, 28px); padding-inline: 0; background: transparent;
  scroll-padding-inline: 36px; overscroll-behavior-inline: contain;
}
.member-resource-nav .page-tab { min-height: 42px; padding-inline: 3px; }
.member-resource-nav .page-tab[aria-pressed="true"] { font-weight: 650; }
@container (max-width: 1040px) {
  .member-resource-nav { gap: clamp(10px, 6cqi - 40px, 20px); }
  .member-resource-nav .page-tab { gap: 4px; padding-inline: 1px; font-size: 13px; }
}
@container (min-width: 641px) and (max-width: 899px) {
  .member-resource-nav .page-tab svg { width: 15px; height: 15px; }
}
.category-scroll {
  position: absolute; inset-block: 0 1px; z-index: 1; width: 36px; display: grid; place-items: center;
  border: 0; color: var(--text-secondary); background: linear-gradient(to var(--edge), transparent, var(--surface) 30%);
}
.category-scroll.previous { --edge: left; left: 0; padding: 0 10px 0 0; }
.category-scroll.next { --edge: right; right: 0; padding: 0 0 0 10px; }
.category-scroll:hover { color: var(--accent); }
.category-scroll:focus-visible { outline-offset: -2px; }
@media (prefers-reduced-motion: no-preference) {
  .member-resource-nav { scroll-behavior: smooth; }
}
.member-resource-catalog { container-type: inline-size; }
.member-resource-toolbar { margin-bottom: 12px; padding-inline: 0; }
.member-resource-toolbar .admin-list-search { flex: 0 1 280px; min-width: 0; }
.member-resource-count { margin-inline-start: auto; font-size: 13px; white-space: nowrap; }
.member-resource-grid { grid-auto-rows: max-content; }
@container (max-width: 640px) {
  .member-resource-nav { gap: 8px; }
  .member-resource-nav .page-tab { flex-direction: column; justify-content: center; gap: 4px; min-width: 56px; min-height: 58px; font-size: 12px; }
}
</style>
