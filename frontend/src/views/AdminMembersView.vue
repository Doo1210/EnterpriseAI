<script setup lang="ts">
import { useListPaging } from '@/useListPaging'
import ListPagination from '@/components/ListPagination.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useAdminListQuery } from '@/adminListQuery'
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox, ElSwitch } from 'element-plus'
import { ChevronDown, Eye, PanelLeftClose, PanelLeftOpen, Pencil, Search, Trash2, Upload, UserPlus } from 'lucide-vue-next'
import { useAdminDetailDialog } from '@/adminDetailDialog'
import { capabilityResponsibilities, useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { organizationRoleLabels } from '@/stores/organizationAdminData'
import { usePlatformStore, type User } from '@/stores/platform'
import OrganizationDepartmentTree from '@/components/OrganizationDepartmentTree.vue'
import DepartmentPathTooltip from '@/components/DepartmentPathTooltip.vue'
import AdminObjectChanges from '@/components/AdminObjectChanges.vue'
import AdminUserDialog from '@/components/AdminUserDialog.vue'
import AdminOrganizationImportDialog from '@/components/AdminOrganizationImportDialog.vue'
import DeleteByNameDialog, { type DeleteTarget } from '@/components/DeleteByNameDialog.vue'
import type { OrganizationImportKind } from '@/organizationImport'

const organization = useOrganizationAdminStore()
const platform = usePlatformStore()
const route = useRoute()
const { field } = useAdminListQuery()
const { detailId, showDetail, closeDetail } = useAdminDetailDialog()
const router = useRouter()
const query = field('q', '')
const department = ref('')
const roleFilter = field('role', '')
const statusFilter = field('status', '')
const roles = computed(() => organization.roles.filter(role => role.kind === 'management'))
const treeCollapsed = ref(window.matchMedia('(max-width: 780px)').matches)
const detailMember = computed(() => organization.visibleMembers.find(member => member.id === detailId.value))
const detailTab = ref('profile')
const canEditMember = computed(() => !!detailMember.value && organization.canManageMember(detailMember.value))
const canViewMemberResources = computed(() => organization.canVisitAdmin('admin-member-resources'))
const departments = computed(() => organization.visibleDepartments)
const selectedDepartment = computed(() => departments.value.find(item => item.id === department.value))
const newUserDepartment = computed(() => selectedDepartment.value?.id
  ?? departments.value.find(item => item.id === platform.currentUser.departmentId)?.id
  ?? (departments.value.length === 1 ? departments.value[0]?.id : undefined))
const groupsByMember = computed(() => {
  const groups = new Map<string, string[]>()
  for (const group of organization.userGroups) {
    for (const id of group.memberIds) groups.set(id, [...(groups.get(id) ?? []), group.name + (group.enabled ? '' : ' · 停用')])
  }
  return groups
})
const members = computed(() => {
  const search = query.value.trim().toLowerCase()
  return organization.visibleMembers.filter(member => (!department.value || member.departmentId === department.value)
    && (!roleFilter.value || organization.managementRoleFor(member)?.id === roleFilter.value)
    && (!statusFilter.value || (member.status ?? 'active') === statusFilter.value)
    && [member.name, member.loginName, member.mobile, member.email, member.department].some(value => value?.toLowerCase().includes(search)))
})
const paging = useListPaging({
  directory: 'AdminMembers', rows: true, routePage: true,
  total: () => members.value.length,
  filters: () => [query.value, route.query.department, roleFilter.value, statusFilter.value],
})
const pageMembers = computed(() => paging.slice(members.value))
const tableViewport = computed(() => paging.viewport)
const hasColumnsLeft = ref(false)
const hasColumnsRight = ref(false)

function updateColumnShadows() {
  const viewport = tableViewport.value
  if (!viewport) return
  hasColumnsLeft.value = viewport.scrollLeft > 1
  hasColumnsRight.value = viewport.scrollLeft + viewport.clientWidth < viewport.scrollWidth - 1
}

watch(tableViewport, (viewport, _, onCleanup) => {
  if (!viewport) return
  const observer = new ResizeObserver(updateColumnShadows)
  observer.observe(viewport)
  observer.observe(viewport.querySelector('table')!)
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })

const profileOpen = ref(false)
const profileMember = ref<User>()
const importOpen = ref(false)
const importKind = ref<OrganizationImportKind>('user')
watch(() => route.query.department, id => {
  if (route.name === 'admin-members') department.value = typeof id === 'string' && departments.value.some(item => item.id === id) ? id : ''
}, { immediate: true })
watch(detailId, () => {
  detailTab.value = 'profile'
  profileOpen.value = false
})
function editProfile(member: User) {
  if (!organization.canManageMember(member)) return
  profileMember.value = member
  profileOpen.value = true
}

function addMember() {
  profileMember.value = undefined
  profileOpen.value = true
}

function openImport(kind: OrganizationImportKind) {
  importKind.value = kind
  importOpen.value = true
}

function resourceLocation(id: string) {
  return { name: 'admin-member-resources', params: { id }, query: { ...route.query, detail: undefined, tab: undefined } }
}

function disableWarning(member: User) {
  const message = '停用后该用户将无法访问平台，原有授权和分组保留。'
  const leader = departments.value.some(item => item.leaderId === member.id) ? '该用户的部门负责人身份将被解除。' : ''
  if (!organization.isAdmin) return message + leader
  const shared = (id: string) => platform.effectiveAssignmentMembers(id, platform.resourceAssignments(id)).some(user => user.id !== member.id)
  const duties = new Set([
    ...organization.capabilities.filter(item => capabilityResponsibilities(item, member.id)).map(item => item.name),
    ...platform.assistants.filter(item => platform.assistantOwner(item) === member.id && shared(item.id)).map(item => item.name),
    ...platform.resources.filter(item => item.type === '技能' && platform.skillOwner(item) === member.id && shared(item.id)).map(item => item.name),
  ])
  return message + leader + (duties.size ? '请留意该用户维护或共享的资源（' + [...duties].slice(0, 3).join('、') + (duties.size > 3 ? '等' : '') + '）。' : '')
}

function canToggleStatus(member: User) {
  return member.id !== platform.currentUser.id && organization.canManageMember(member)
}

async function setMemberStatus(member: User, enabled: boolean) {
  if (!canToggleStatus(member)) return
  if (!enabled) {
    try {
      await ElMessageBox.confirm(disableWarning(member), `停用账号「${member.name}」`, {
        type: 'warning', confirmButtonText: '确认停用', cancelButtonText: '取消', closeOnClickModal: false,
      })
    } catch { return }
  }
  // 状态筛选可能移除当前行，先让开关完成本次输入事件的同步。
  await nextTick()
  if (organization.setMemberEnabled(member.id, enabled)) ElMessage.success(enabled ? '账号已启用' : '账号已停用')
  else ElMessage.warning('账号状态或操作权限已变化，请重新检查')
}

const deletingMember = ref<DeleteTarget>()

function requestMemberDeletion(member: User) {
  if (!organization.canDeleteMember(member)) return
  deletingMember.value = { id: member.id, name: member.name, loginName: member.loginName || member.id }
}

function setDepartment(id: string) {
  department.value = id
  void router.replace({ query: { ...route.query, department: id || undefined, page: undefined } })
}

</script>

<template>
  <div class="page page-surface page-with-control-inset list-page members-page" aria-label="用户管理">
    <el-dialog :model-value="!!detailId && !profileOpen" :before-close="closeDetail"
      :title="detailMember?.name || '用户详情'" width="min(760px, calc(100vw - 24px))" class="organization-dialog" align-center append-to-body>
      <template v-if="detailMember">
        <div class="page-tabs" role="group" aria-label="成员详情">
          <button class="page-tab" type="button" :aria-pressed="detailTab === 'profile'" @click="detailTab = 'profile'">基本信息</button>
          <button class="page-tab" type="button" :aria-pressed="detailTab === 'changes'" @click="detailTab = 'changes'">变更记录</button>
        </div>
        <section v-if="detailTab === 'profile'" class="dialog-tab-content" aria-label="基本信息">
          <dl class="member-profile">
            <div><dt>姓名</dt><dd>{{ detailMember.name }}</dd></div>
            <div><dt>用户名</dt><dd>{{ detailMember.loginName || '—' }}</dd></div>
            <div><dt>手机号</dt><dd>{{ detailMember.mobile || '—' }}</dd></div>
            <div><dt>邮箱</dt><dd>{{ detailMember.email || '—' }}</dd></div>
            <div><dt>部门</dt>
              <DepartmentPathTooltip :path="organization.departmentPath(detailMember.departmentId)">
                <dd>{{ detailMember.department || '未分配' }}</dd>
              </DepartmentPathTooltip>
            </div>
            <div><dt>角色</dt><dd>{{ organization.managementRoleFor(detailMember)?.name ?? organizationRoleLabels[detailMember.role] }}</dd></div>
            <div v-if="organization.canManageGroups"><dt>用户分组</dt><dd>{{ groupsByMember.get(detailMember.id)?.join('、') || '—' }}</dd></div>
            <div><dt>账号状态</dt><dd>{{ detailMember.status === 'disabled' ? '已停用' : '已启用' }}</dd></div>
          </dl>
        </section>
        <section v-else class="dialog-tab-content" aria-label="成员变更"><AdminObjectChanges :target-id="detailMember.id" /></section>
      </template>
      <el-empty v-else-if="detailId" description="用户不存在或当前账号无权查看" :image-size="58" />
      <template #footer>
        <div class="organization-dialog-actions">
          <el-button @click="closeDetail">关闭</el-button>
          <el-button v-if="detailMember && canViewMemberResources" @click="router.push(resourceLocation(detailMember.id))">查看资源</el-button>
          <el-button v-if="detailMember && canEditMember" type="primary" @click="editProfile(detailMember)">编辑用户</el-button>
        </div>
      </template>
    </el-dialog>

    <PageHeader title="用户管理">
      <template #actions>
        <el-dropdown trigger="click" @command="openImport($event === 'department' ? 'department' : 'user')">
          <el-button :icon="Upload">导入 <ChevronDown :size="14" aria-hidden="true" /></el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="user" :disabled="!organization.canImportUsers">导入用户</el-dropdown-item>
              <el-dropdown-item command="department">导入部门</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <el-button type="primary" :icon="UserPlus" @click="addMember">新增用户</el-button>
      </template>
    </PageHeader>
    <div class="page-body organization-members-layout list-split" :class="{ 'tree-collapsed': treeCollapsed }">
      <OrganizationDepartmentTree v-show="!treeCollapsed" id="user-department-tree" :selected-id="department" @select="setDepartment" />
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar">
        <el-input v-model="query" class="filter-field admin-list-search" :prefix-icon="Search" aria-label="搜索用户" placeholder="姓名、用户名、手机号或邮箱" clearable />
        <el-select v-model="roleFilter" class="filter-field admin-list-select" aria-label="按角色筛选"
          placeholder="全部角色" filterable clearable :value-on-clear="''">
          <el-option v-for="item in roles" :key="item.id" :label="item.name" :value="item.id" />
        </el-select>
        <el-select v-model="statusFilter" class="filter-field admin-list-select" aria-label="按状态筛选" placeholder="全部状态" clearable :value-on-clear="''">
          <el-option label="已启用" value="active" /><el-option label="已停用" value="disabled" />
        </el-select>
      </div>
      <section class="organization-members-content list-column" :class="{ 'with-resource-link': canViewMemberResources }" aria-label="用户列表">
        <div class="member-list-heading">
          <div class="member-list-context">
            <el-button class="department-toggle" :icon="treeCollapsed ? PanelLeftOpen : PanelLeftClose" aria-controls="user-department-tree"
              :aria-label="treeCollapsed ? '展开组织架构' : '收起组织架构'" :aria-expanded="!treeCollapsed" :title="treeCollapsed ? '展开组织架构' : '收起组织架构'"
              @click="treeCollapsed = !treeCollapsed" />
            <h2>{{ selectedDepartment?.name ?? '全部用户' }}</h2>
            <span class="muted member-total">{{ members.length }} 人</span>
          </div>
        </div>
        <div :ref="paging.bind" class="member-table list-scroll" tabindex="0" role="region" aria-label="用户资料列表"
          :class="{ 'scroll-left': hasColumnsLeft, 'scroll-right': hasColumnsRight }" @scroll.passive="updateColumnShadows">
          <table aria-label="用户资料">
            <thead>
              <tr class="member-row member-head">
                <th scope="col" class="member-identity">姓名 / 用户名</th>
                <th scope="col" class="member-department">所属部门</th>
                <th scope="col" class="member-role">角色</th>
                <th v-if="organization.canManageGroups" scope="col" class="member-groups">用户分组</th>
                <th scope="col" class="member-mobile">手机号</th>
                <th scope="col" class="member-email">邮箱</th>
                <th scope="col" class="member-state">状态</th>
                <th scope="col" class="member-operations">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="member in pageMembers" :key="member.id" class="member-row">
                <td class="member-identity">
                  <button class="member-name" type="button" @click="showDetail(member.id)">{{ member.name }}</button>
                  <small class="member-login" :title="member.loginName">{{ member.loginName || '—' }}</small>
                </td>
                <DepartmentPathTooltip :path="organization.departmentPath(member.departmentId)">
                  <td class="member-department">{{ member.department || '—' }}</td>
                </DepartmentPathTooltip>
                <td class="member-role">{{ organization.managementRoleFor(member)?.name ?? organizationRoleLabels[member.role] }}</td>
                <td v-if="organization.canManageGroups" class="member-groups">{{ groupsByMember.get(member.id)?.join('、') || '—' }}</td>
                <td class="member-mobile">{{ member.mobile || '—' }}</td>
                <td class="member-email">{{ member.email || '—' }}</td>
                <td class="member-state">
                  <ElSwitch :model-value="member.status !== 'disabled'" :disabled="!canToggleStatus(member)"
                    :aria-label="`账号状态：${member.name}`"
                    :title="member.id === platform.currentUser.id ? '不能停用当前账号' : member.status === 'disabled' ? '已停用' : '已启用'"
                    @change="setMemberStatus(member, $event === true)" />
                </td>
                <td class="member-operations">
                  <div class="organization-list-actions member-actions">
                    <el-button v-if="organization.canManageMember(member)" link type="primary" :icon="Pencil"
                      :aria-label="'编辑' + member.name" @click="editProfile(member)">编辑</el-button>
                    <RouterLink v-if="canViewMemberResources" class="el-button is-link el-button--primary member-resource-link"
                      :to="resourceLocation(member.id)" :aria-label="`查看资源：${member.name}`">
                      <Eye :size="13" aria-hidden="true" /><span>查看资源</span>
                    </RouterLink>
                    <el-button v-if="organization.canDeleteMember(member)" link type="danger" :icon="Trash2"
                      :aria-label="`删除用户：${member.name}`" aria-haspopup="dialog" @click="requestMemberDeletion(member)">删除</el-button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
          <el-empty v-if="!members.length" :description="query || roleFilter || statusFilter ? '没有符合条件的用户' : '当前范围内暂无用户'" :image-size="72" />
        </div>
        <ListPagination :paging="paging" />
      </section>
    </div>
    <AdminUserDialog v-model="profileOpen" :member="profileMember" :default-department-id="newUserDepartment" />
    <DeleteByNameDialog v-model="deletingMember" kind="用户" :remove="organization.deleteMember" />
    <AdminOrganizationImportDialog v-model="importOpen" :kind="importKind" :default-department-id="newUserDepartment" />
  </div>
</template>

<style scoped>
.organization-members-layout {
  display: grid;
  grid-template-columns: clamp(210px, 23%, 260px) minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr);
  gap: 12px 14px;
}
.organization-members-layout > .organization-tree-panel { grid-row: 1 / -1; }
.organization-members-layout > .admin-list-toolbar { min-height: var(--filter-height); padding: 0; }
.organization-members-layout.tree-collapsed { grid-template-columns: minmax(0, 1fr); }
.organization-members-content { min-width: 0; container-type: inline-size; background: var(--surface); border: 1px solid var(--admin-stroke); border-radius: var(--admin-card-radius); overflow: clip; }
.member-list-heading, .member-list-context { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.member-list-heading { padding: 8px 14px; }
.member-list-context h2 { margin: 0; font-size: 15px; overflow-wrap: anywhere; }
.member-total { padding: 2px 7px; border: 1px solid var(--admin-stroke); border-radius: var(--radius-pill); background: var(--admin-panel-tint); font-size: 12px; font-variant-numeric: tabular-nums; }
.member-list-context .department-toggle { width: 30px; height: 30px; padding: 0; }
.member-profile { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(155px, 100%), 1fr)); gap: 10px; margin: 0; }
.member-profile > div { background: var(--canvas); border-radius: 8px; padding: 12px; overflow-wrap: anywhere; }
.member-profile dt { color: var(--muted); font-size: 12px; margin-bottom: 6px; }
.member-profile dd { margin: 0; font-weight: 600; }
.member-table {
  --name-width: 180px;
  --state-width: 82px;
  --actions-width: 120px;
  --middle-width: calc(100cqi - var(--name-width) - var(--state-width) - var(--actions-width));
  --field-width: clamp(138px, var(--middle-width) / 3, 190px);
  flex: 1 1 0;
  overscroll-behavior-x: contain;
  scroll-padding-top: 40px;
}
.with-resource-link .member-table { --actions-width: 196px; }
.member-table table { width: 100%; table-layout: fixed; border-spacing: 0; text-align: left; font-size: 13px; }
.member-table :is(th, td) { padding: 8px 12px; border-bottom: 1px solid var(--admin-stroke); overflow-wrap: anywhere; }
.member-table th { height: 40px; color: var(--muted); background: var(--admin-header-surface); font-size: 12px; font-weight: 600; }
.member-table td { height: 54px; background: var(--surface); }
.member-table tbody tr:is(:hover, :focus-within) td { background: var(--admin-row-hover); }
.member-table .member-identity { position: sticky; left: 0; z-index: 1; width: var(--name-width); padding-left: 14px; }
.member-login { display: block; margin-top: 4px; color: var(--muted); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.member-department { width: calc(var(--field-width) + 16px); }
.member-role { width: calc(var(--field-width) - 16px); }
.member-groups { width: var(--field-width); }
.member-mobile { width: calc(var(--field-width) - 12px); font-variant-numeric: tabular-nums; }
.member-email { width: calc(var(--field-width) + 12px); }
.member-table .member-state { position: sticky; right: var(--actions-width); z-index: 1; width: var(--state-width); text-align: center; }
.member-table .member-operations { position: sticky; right: 0; z-index: 1; width: var(--actions-width); text-align: right; padding-right: 14px; }
.scroll-left .member-identity { box-shadow: 6px 0 8px -6px #1d335b40; }
.scroll-right .member-state { box-shadow: -6px 0 8px -6px #1d335b40; }
.member-table .el-empty { position: sticky; left: 0; }
.member-name { padding: 0; border: 0; background: transparent; color: inherit; text-align: left; font: inherit; font-weight: 600; cursor: pointer; }
.member-name:hover { color: var(--accent); }
.member-actions .el-button--primary:hover { color: var(--accent-hover); }
@media (max-width: 780px) {
  .organization-members-layout { grid-template-columns: minmax(0, 1fr); }
  .organization-members-layout:not(.tree-collapsed) { grid-template-rows: auto auto minmax(0, 1fr); }
  .organization-members-layout > .organization-tree-panel { grid-row: auto; }
}
@container (min-width: 1280px) {
  .member-table { --field-width: 152px; }
}
@container (max-width: 640px) {
  .member-table { --name-width: 112px; --state-width: 68px; --actions-width: 62px; }
  .with-resource-link .member-table { --actions-width: 90px; }
  .member-table :is(th, td) { padding: 6px 8px; }
  .member-table .member-identity { padding-left: 10px; }
  .member-table .member-operations { padding-right: 8px; text-align: center; }
  .member-actions { flex-direction: column; gap: 0; }
}
@container (max-width: 420px) {
  .member-table { --name-width: 86px; --state-width: 62px; --actions-width: 46px; }
  .with-resource-link .member-table { --actions-width: 68px; }
  .member-table .member-identity { padding-inline: 6px; }
  .member-table .member-state, .member-table .member-operations { padding-inline: 4px; }
  .member-actions :deep(svg), .member-actions :deep(.el-icon) { display: none; }
  .member-table { scroll-snap-type: x proximity; }
  .member-head :is(.member-department, .member-role, .member-groups, .member-mobile, .member-email) {
    width: var(--middle-width);
    scroll-margin-left: var(--name-width);
    scroll-snap-align: none start;
  }
}
</style>
