<script setup lang="ts">
import FilterTabs from '@/components/FilterTabs.vue'
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElPagination, ElSwitch } from 'element-plus'
import { Plus, Search } from 'lucide-vue-next'
import PageHeader from '@/components/PageHeader.vue'
import AdminObjectChanges from '@/components/AdminObjectChanges.vue'
import AdminGroupAccessImpact from '@/components/AdminGroupAccessImpact.vue'
import { useAdminListQuery } from '@/adminListQuery'
import { resourceModules } from '@/resourceGovernance'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { usePlatformStore } from '@/stores/platform'
import { adminDetailLocation, useAdminDetailDialog } from '@/adminDetailDialog'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import type { OrganizationGroup } from '@/stores/organizationAdminData'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import { changedSelections } from '@/editProtection'

const organization = useOrganizationAdminStore()
const management = useResourceManagementStore()
const platform = usePlatformStore()
const resourceKinds = {
  workbench: ['工作台', 'admin-workbenches'], connector: ['连接器', 'admin-connectors'], assistant: ['助理', 'admin-assistants'],
  skill: ['技能', 'admin-skills'], model: ['模型', 'admin-models'], tool: [resourceModules['admin-tools'], 'admin-tools'],
  extension: ['能力扩展', 'admin-extensions'], knowledge: ['知识', 'admin-knowledge'],
} as const
const resourceLink = (item: ReturnType<typeof management.grantsForGroup>[number]) => item.kind === 'extension'
  ? { name: resourceKinds.extension[1], query: { q: item.name } }
  : { name: resourceKinds[item.kind][1], params: { id: item.id } }
const route = useRoute()
const router = useRouter()
const { field } = useAdminListQuery()
const { detailId, showDetail, closeDetail } = useAdminDetailDialog()
const query = field('q')
const status = field('status')
const selected = computed(() => organization.userGroups.find(group => group.id === detailId.value))
const detailTab = ref('members')
const groups = computed(() => organization.userGroups.filter(group =>
  (!status.value || String(group.enabled) === status.value)
  && `${group.name} ${group.description}`.toLowerCase().includes(query.value.trim().toLowerCase())))
const page = computed(() => Math.min(Math.max(1, Math.trunc(Number(route.query.page)) || 1), Math.max(1, Math.ceil(groups.value.length / 20))))
const pageGroups = computed(() => groups.value.slice((page.value - 1) * 20, page.value * 20))
const members = computed(() => organization.visibleMembers.filter(member => selected.value?.memberIds.includes(member.id)))
const grants = computed(() => selected.value ? management.grantsForGroup(selected.value.id) : [])

const editorOpen = ref(false)
const editingId = ref('')
const draft = reactive({ name: '', description: '', enabled: true, memberIds: [] as string[] })
const original = ref({ ...draft })
const department = ref('')
const memberSearch = ref('')
const changedMembers = computed(() => changedSelections(original.value.memberIds, draft.memberIds).size)
const dirty = computed(() => editorOpen.value && (changedMembers.value > 0 || draft.name !== original.value.name
  || draft.description !== original.value.description || draft.enabled !== original.value.enabled))
const { beforeClose, confirmDiscard } = useUnsavedChanges(computed(() => editorOpen.value && changedMembers.value >= 2), ['detail'])
const candidates = computed(() => organization.visibleMembers.filter(member =>
  (!department.value || platform.departmentContains(department.value, member.departmentId))
  && (member.status !== 'disabled' || draft.memberIds.includes(member.id))
  && `${member.name} ${member.department}`.toLowerCase().includes(memberSearch.value.trim().toLowerCase())))
const impact = computed(() => organization.previewGroupUpdate(editingId.value, draft))
watch(detailId, () => {
  detailTab.value = 'members'
  editorOpen.value = false
})

function edit(group?: OrganizationGroup) {
  editingId.value = group?.id ?? ''
  Object.assign(draft, { name: group?.name ?? '', description: group?.description ?? '', enabled: group?.enabled ?? true, memberIds: [...(group?.memberIds ?? [])] })
  department.value = ''
  memberSearch.value = ''
  original.value = { ...draft, memberIds: [...draft.memberIds] }
  editorOpen.value = true
}

function toggleMember(id: string, checked: unknown) {
  draft.memberIds = checked ? [...draft.memberIds, id] : draft.memberIds.filter(member => member !== id)
}

async function cancel() {
  if (await confirmDiscard()) editorOpen.value = false
}

function save() {
  const id = organization.saveGroup(draft, editingId.value || undefined)
  if (!id) {
    ElMessage.warning('请核对分组名称是否重复及成员状态')
    return
  }
  editorOpen.value = false
  ElMessage.success(editingId.value ? '用户分组已更新' : '用户分组已创建')
}
</script>

<template>
  <div v-if="organization.canManageGroups" class="page page-surface page-with-control-inset list-page">
    <el-dialog :model-value="!!detailId && !editorOpen" :before-close="closeDetail" :title="selected?.name || '用户分组详情'"
      width="min(700px, calc(100vw - 24px))" class="organization-dialog" align-center append-to-body>
      <template v-if="selected">
        <div class="group-summary">
          <el-tag size="small" :type="selected.enabled ? 'success' : 'info'" effect="plain">{{ selected.enabled ? '已启用' : '已停用' }}</el-tag>
          <span v-if="selected.description">{{ selected.description }}</span>
        </div>
        <div class="page-tabs" role="group" aria-label="用户分组详情">
          <button class="page-tab" type="button" :aria-pressed="detailTab === 'members'" @click="detailTab = 'members'">组内成员 <small>{{ members.length }}</small></button>
          <button class="page-tab" type="button" :aria-pressed="detailTab === 'resources'" @click="detailTab = 'resources'">已分配资源 <small>{{ grants.length }}</small></button>
          <button class="page-tab" type="button" :aria-pressed="detailTab === 'changes'" @click="detailTab = 'changes'">变更记录</button>
        </div>
        <section v-if="detailTab === 'members'" class="dialog-tab-content" aria-label="组内成员">
          <div v-for="member in members" :key="member.id" class="group-row">
            <RouterLink v-if="organization.canManageUsers" :to="adminDetailLocation('admin-members', member.id)">{{ member.name }}</RouterLink>
            <span v-else>{{ member.name }}</span>
            <span class="muted">{{ member.department }}{{ member.status === 'disabled' ? ' · 账号已停用' : '' }}</span>
          </div>
          <el-empty v-if="!members.length" description="暂无成员" :image-size="56" />
        </section>
        <section v-else-if="detailTab === 'resources'" class="dialog-tab-content" aria-label="已分配资源">
          <p v-if="!selected.enabled && grants.length" class="muted">该分组的授权已暂停。</p>
          <div v-for="item in grants" :key="item.id" class="group-row">
            <RouterLink v-if="organization.canVisitAdmin(resourceLink(item).name)" :to="resourceLink(item)"><el-tag effect="plain">{{ resourceKinds[item.kind][0] }} · {{ item.name }}</el-tag></RouterLink>
            <span v-else>{{ resourceKinds[item.kind][0] }} · {{ item.name }}</span>
          </div>
          <el-empty v-if="!grants.length" description="暂无分配。可从资源详情分配使用权。" :image-size="56" />
        </section>
        <section v-else class="dialog-tab-content" aria-label="分组变更记录">
          <AdminObjectChanges :target-id="selected.id" />
        </section>
      </template>
      <el-empty v-else-if="detailId" description="用户分组不存在" :image-size="56" />
      <template #footer>
        <div class="organization-dialog-actions">
          <el-button @click="closeDetail">关闭</el-button>
          <el-button v-if="selected" type="primary" @click="edit(selected)">编辑分组</el-button>
        </div>
      </template>
    </el-dialog>

    <PageHeader title="用户分组">
      <template #actions><el-button type="primary" :icon="Plus" @click="edit()">新建分组</el-button></template>
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar">
        <FilterTabs v-model="status" label="按分组状态筛选"
          :options="[{ value: '', label: '全部状态' }, { value: 'true', label: '已启用' }, { value: 'false', label: '已停用' }]" />
        <el-input v-model="query" class="filter-field admin-list-search" :prefix-icon="Search" aria-label="搜索分组" placeholder="搜索分组名称或说明" clearable />
      </div>
    </PageHeader>
    <div class="page-body list-column">
      <template v-if="pageGroups.length">
        <div class="group-list list-scroll" aria-label="用户分组列表">
          <div class="group-list-row group-list-heading list-head">
            <span>分组</span><span>组内成员</span><span>已分配资源</span><span>状态</span><span>操作</span>
          </div>
          <div v-for="group in pageGroups" :key="group.id" class="group-list-row">
            <RouterLink class="group-list-name" :to="adminDetailLocation('admin-groups', group.id, route.query)" replace>
              <strong>{{ group.name }}</strong><small v-if="group.description" class="muted">{{ group.description }}</small>
            </RouterLink>
            <span>{{ group.memberIds.length }} 人</span>
            <div class="group-resource-tags">
              <RouterLink v-for="item in management.grantsForGroup(group.id)" :key="item.id" :to="resourceLink(item)">
                <el-tag effect="plain" size="small">{{ resourceKinds[item.kind][0] }} · {{ item.name }}</el-tag>
              </RouterLink>
              <span v-if="!group.capabilityIds.length" class="muted">—</span>
            </div>
            <el-tag :type="group.enabled ? 'success' : 'info'" effect="plain">{{ group.enabled ? '已启用' : '已停用' }}</el-tag>
            <div class="organization-list-actions">
              <el-button link type="primary" :aria-label="'查看' + group.name" @click="showDetail(group.id)">查看</el-button>
              <el-button link type="primary" :aria-label="'编辑' + group.name" @click="edit(group)">编辑</el-button>
            </div>
          </div>
        </div>
        <ElPagination v-if="groups.length > 20" class="admin-pagination" :current-page="page" :page-size="20" :total="groups.length" layout="prev, pager, next" @current-change="value => router.replace({ query: { ...route.query, page: value } })" />
      </template>
      <el-empty v-else :description="query || status ? '没有符合条件的分组' : '暂无用户分组'">
        <el-button v-if="query || status" @click="router.replace({ query: {} })">清除筛选</el-button>
      </el-empty>
    </div>
    <el-dialog v-model="editorOpen" :title="editingId ? '编辑分组' : '新建分组'" width="min(660px, calc(100vw - 24px))" class="organization-dialog"
      align-center append-to-body :before-close="beforeClose" :close-on-click-modal="false">
      <el-form id="group-editor-form" label-position="top" class="group-editor" @submit.prevent="save">
        <el-form-item label="分组名称" required><el-input v-model="draft.name" aria-label="分组名称" maxlength="60" /></el-form-item>
        <el-form-item label="分组说明"><el-input v-model="draft.description" aria-label="分组说明" maxlength="240" /></el-form-item>
        <el-form-item label="启用分组"><ElSwitch v-model="draft.enabled" aria-label="启用分组" /></el-form-item>
        <section aria-label="组内成员选择">
          <h3>组内成员 · 已选 {{ draft.memberIds.length }} 人</h3>
          <div class="group-member-filters">
            <FilterTabs v-model="department" label="筛选成员部门"
              :options="[{ value: '', label: '全部部门' }, ...organization.departments.map(item => ({ value: item.id, label: item.name }))]" />
            <el-input v-model="memberSearch" clearable placeholder="搜索成员" aria-label="搜索分组成员" />
          </div>
          <div class="group-member-options">
            <div v-for="member in candidates" :key="member.id" class="group-row">
              <el-checkbox :model-value="draft.memberIds.includes(member.id)" @change="(checked: unknown) => toggleMember(member.id, checked)">{{ member.name }}</el-checkbox>
              <span class="muted">{{ member.department }}{{ member.status === 'disabled' ? ' · 账号已停用' : '' }}</span>
            </div>
            <p v-if="!candidates.length" class="muted">没有符合条件的成员</p>
          </div>
        </section>
        <section v-if="editingId && management.grantsForGroup(editingId).length" class="group-edit-resources">
          <h3>已分配资源</h3>
          <div class="group-resource-tags">
            <RouterLink v-for="item in management.grantsForGroup(editingId)" :key="item.id" :to="resourceLink(item)">
              <el-tag size="small" effect="plain">{{ resourceKinds[item.kind][0] }} · {{ item.name }}</el-tag>
            </RouterLink>
          </div>
        </section>
        <AdminGroupAccessImpact :items="impact" />
      </el-form>
      <template #footer>
        <div class="organization-dialog-actions">
          <el-button @click="cancel">取消</el-button>
          <el-button type="primary" native-type="submit" form="group-editor-form" :disabled="!dirty || !draft.name.trim()">保存分组</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.group-summary, .group-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.group-summary { margin-bottom: 8px; }
.group-summary > span:last-child { overflow-wrap: anywhere; }
.group-row { justify-content: space-between; min-height: 38px; padding: 5px 0; border-bottom: 1px solid var(--line); }
.group-row a:hover { color: var(--accent); }
.group-list { border: 1px solid var(--admin-stroke); border-radius: var(--admin-card-radius); background: var(--surface); }
.group-resource-tags { display: flex; flex-wrap: wrap; gap: 5px; }
.group-edit-resources { margin-bottom: 14px; }
.group-list-row { display: grid; grid-template-columns: minmax(0, 1fr) 78px minmax(145px, 1fr) 68px 92px; align-items: center; gap: 10px; padding: 12px 14px; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.group-list-row + .group-list-row { border-top: 1px solid var(--admin-stroke); }
.group-list-heading { background: var(--admin-header-surface); color: var(--muted); font-size: 12px; font-weight: 600; }
.group-list-heading > span:last-child { text-align: right; }
.group-list-row:not(.group-list-heading):hover { background: var(--admin-row-hover); }
.group-list-row .el-tag { justify-self: start; }
.group-list-row small { display: block; margin-top: 4px; }
.group-list-name { color: inherit; }
.group-list-name:hover { color: var(--accent); }
.group-member-filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr)); gap: 8px; }
.group-member-options { max-height: 180px; overflow: auto; margin: 8px 0 14px; padding-inline: 10px; border: 1px solid var(--admin-stroke); border-radius: var(--admin-control-radius); }
.group-member-options > .group-row:last-child { border-bottom: 0; }
.group-editor h3 { margin: 0 0 8px; font-size: 14px; }
@container (max-width: 550px) {
  .group-list-row { grid-template-columns: auto minmax(0, 1fr) auto; }
  .group-list-heading { display: none; }
  .group-list-name { grid-column: 1 / 3; }
  .group-list-row .organization-list-actions { grid-column: 3; grid-row: 1; }
}
</style>
