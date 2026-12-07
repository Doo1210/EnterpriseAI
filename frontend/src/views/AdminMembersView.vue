<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import { useAdminListQuery } from '@/adminListQuery'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElPagination } from 'element-plus'
import { ChevronDown, PanelLeftClose, PanelLeftOpen, Search, Upload, UserPlus } from 'lucide-vue-next'
import { adminCapabilityLink } from '@/adminCatalogs'
import { adminDetailLocation, useAdminDetailDialog } from '@/adminDetailDialog'
import { capabilityResponsibilities, useOrganizationAdminStore, type AdminCapability } from '@/stores/organizationAdmin'
import { organizationRoleLabels } from '@/stores/organizationAdminData'
import { usePlatformStore, type User } from '@/stores/platform'
import AdminMemberTransferDialog from '@/components/AdminMemberTransferDialog.vue'
import OrganizationDepartmentTree from '@/components/OrganizationDepartmentTree.vue'
import AdminObjectChanges from '@/components/AdminObjectChanges.vue'
import AdminUserDialog from '@/components/AdminUserDialog.vue'
import AdminOrganizationImportDialog from '@/components/AdminOrganizationImportDialog.vue'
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
const groupFilter = field('group', '')
const treeCollapsed = ref(window.matchMedia('(max-width: 780px)').matches)
const detailMember = computed(() => organization.visibleMembers.find(member => member.id === detailId.value))
const detailTab = ref('profile')
const transferOpen = ref(false)
const canEditMember = computed(() => !!detailMember.value && organization.canManageMember(detailMember.value))
const canViewMemberResources = computed(() => organization.canVisitAdmin('admin-member-resources'))
const detailGrants = computed(() => organization.capabilities.filter(capability => capability.memberIds.includes(detailMember.value?.id ?? '')))
const responsibilities = computed(() => {
  const memberId = detailMember.value?.id
  return memberId ? organization.capabilities.filter(capability => capabilityResponsibilities(capability, memberId)) : []
})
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
    && (!roleFilter.value || organization.memberRoles(member.id).some(role => role.id === roleFilter.value))
    && (!organization.isAdmin || !groupFilter.value || organization.userGroups.some(group => group.id === groupFilter.value && group.memberIds.includes(member.id)))
    && [member.name, member.loginName, member.mobile, member.email, member.department].some(value => value?.toLowerCase().includes(search)))
})
const page = computed(() => Math.min(Math.max(1, Math.trunc(Number(route.query.page)) || 1), Math.max(1, Math.ceil(members.value.length / 20))))
const pageMembers = computed(() => members.value.slice((page.value - 1) * 20, page.value * 20))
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
  transferOpen.value = false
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

function memberReady(item: AdminCapability) { return item.ready && !!detailMember.value && !organization.capabilityIssues(item.id, detailMember.value.id).length }

function setDepartment(id: string) {
  department.value = id
  void router.replace({ query: { ...route.query, department: id || undefined, page: undefined } })
}

</script>

<template>
  <div class="page page-surface page-with-control-inset list-page members-page" aria-label="用户管理">
    <el-dialog :model-value="!!detailId && !profileOpen && !transferOpen" :before-close="closeDetail"
      :title="detailMember?.name || '用户详情'" width="min(760px, calc(100vw - 24px))" class="organization-dialog" align-center append-to-body>
      <template v-if="detailMember">
        <div class="page-tabs" role="group" aria-label="成员详情">
          <button class="page-tab" type="button" :aria-pressed="detailTab === 'profile'" @click="detailTab = 'profile'">基本信息</button>
          <button class="page-tab" type="button" :aria-pressed="detailTab === 'roles'" @click="detailTab = 'roles'">角色 <small>{{ organization.memberRoles(detailMember.id).length }}</small></button>
          <button class="page-tab" type="button" :aria-pressed="detailTab === 'grants'" @click="detailTab = 'grants'">使用授权 <small>{{ detailGrants.length }}</small></button>
          <button class="page-tab" type="button" :aria-pressed="detailTab === 'changes'" @click="detailTab = 'changes'">授权与成员变更</button>
          <button class="page-tab" type="button" :aria-pressed="detailTab === 'duties'" @click="detailTab = 'duties'">负责维护 <small>{{ responsibilities.length }}</small></button>
        </div>
        <section v-if="detailTab === 'profile'" class="dialog-tab-content" aria-label="基本信息">
          <dl class="member-profile">
            <div><dt>姓名</dt><dd>{{ detailMember.name }}</dd></div>
            <div><dt>登录名</dt><dd>{{ detailMember.loginName || '—' }}</dd></div>
            <div><dt>手机号</dt><dd>{{ detailMember.mobile || '—' }}</dd></div>
            <div><dt>邮箱</dt><dd>{{ detailMember.email || '—' }}</dd></div>
            <div><dt>部门</dt><dd>{{ detailMember.department || '未分配' }}</dd></div>
            <div v-if="detailMember.title"><dt>岗位</dt><dd>{{ detailMember.title }}</dd></div>
            <div><dt>组织角色</dt><dd>{{ organization.managementRoleFor(detailMember)?.name ?? organizationRoleLabels[detailMember.role] }}</dd></div>
            <div v-if="organization.isAdmin"><dt>用户分组</dt><dd>{{ groupsByMember.get(detailMember.id)?.join('、') || '—' }}</dd></div>
            <div><dt>账号标识</dt><dd>{{ detailMember.id }}</dd></div><div><dt>登录方式</dt><dd>当前浏览器账号</dd></div><div><dt>账号状态</dt><dd>{{ detailMember.status === 'disabled' ? '已停用' : '已启用' }}</dd></div>
            <div v-if="detailMember.role !== 'admin' && organization.hasManagementPermission(detailMember, 'members')">
              <dt>管理范围</dt><dd>{{ departments.filter(item => detailMember?.managementDepartmentIds?.includes(item.id)).map(item => item.name).join('、') || '—' }}</dd>
            </div>
          </dl>
        </section>
        <section v-else-if="detailTab === 'roles'" class="dialog-tab-content" aria-label="成员角色">
          <div v-for="item in organization.memberRoles(detailMember.id)" :key="item.id" class="member-detail-row">
            <div><RouterLink v-if="organization.isAdmin" :to="adminDetailLocation('admin-roles', item.id)"><strong>{{ item.name }}</strong></RouterLink><strong v-else>{{ item.name }}</strong><small>{{ item.description }}</small></div>
            <el-tag size="small" :type="item.enabled ? 'success' : 'info'" effect="plain">{{ item.enabled ? '已分配' : '角色已停用' }}</el-tag>
          </div>
        </section>
        <section v-else-if="detailTab === 'grants'" class="dialog-tab-content" aria-label="使用授权">
          <div v-for="item in detailGrants" :key="item.id" class="member-detail-row">
            <div>
              <RouterLink v-if="organization.canViewCapabilities || organization.canEditCapabilityMembers(item.id)" :to="adminCapabilityLink(item)"><strong>{{ item.name }}</strong></RouterLink>
              <strong v-else>{{ item.name }}</strong>
              <small>{{ item.type }} · {{ organization.grantSources(detailMember.id, item.id).join('、') }}</small>
            </div>
            <el-tag :type="detailMember.status === 'disabled' || !item.enabled ? 'info' : memberReady(item) ? 'success' : 'warning'" effect="plain">{{ detailMember.status === 'disabled' ? '账号已停用' : item.enabled ? (memberReady(item) ? '可使用' : '待就绪') : '未启用' }}</el-tag>
          </div>
          <el-empty v-if="!detailGrants.length" description="暂无使用授权" :image-size="58" />
        </section>
        <section v-else-if="detailTab === 'duties'" class="dialog-tab-content" aria-label="负责维护">
          <div v-for="item in responsibilities" :key="item.id" class="member-detail-row">
            <div>
              <RouterLink v-if="organization.isAdmin" :to="adminCapabilityLink(item)"><strong>{{ item.name }}</strong></RouterLink>
              <strong v-else>{{ item.name }}</strong>
              <small>{{ item.type }}</small>
            </div>
            <span class="muted">{{ capabilityResponsibilities(item, detailMember.id) }}</span>
          </div>
          <el-empty v-if="!responsibilities.length" description="暂无负责维护的对象" :image-size="58" />
        </section>
        <section v-else class="dialog-tab-content" aria-label="成员变更"><AdminObjectChanges :target-id="detailMember.id" /></section>
      </template>
      <el-empty v-else-if="detailId" description="用户不存在或当前账号无权查看" :image-size="58" />
      <template #footer>
        <div class="organization-dialog-actions">
          <el-button @click="closeDetail">关闭</el-button>
          <template v-if="detailMember && canEditMember">
            <el-button v-if="organization.isAdmin && ['profile', 'duties'].includes(detailTab) && detailMember.status !== 'disabled'" @click="transferOpen = true">调岗交接</el-button>
            <el-button v-if="detailTab === 'profile'" type="primary" @click="editProfile(detailMember)">编辑用户</el-button>
          </template>
        </div>
      </template>
    </el-dialog>

    <PageHeader title="用户管理">
      <template #actions>
        <el-dropdown v-if="organization.isAdmin" trigger="click" @command="openImport($event === 'department' ? 'department' : 'user')">
          <el-button :icon="Upload">导入 <ChevronDown :size="14" aria-hidden="true" /></el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="user" :disabled="!organization.canImportUsers">导入用户</el-dropdown-item>
              <el-dropdown-item command="department">导入部门</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <el-button v-else-if="organization.canImportUsers" :icon="Upload" @click="openImport('user')">导入用户</el-button>
        <el-button type="primary" :icon="UserPlus" @click="addMember">新增用户</el-button>
      </template>
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar">
        <el-input v-model="query" class="filter-field admin-list-search" :prefix-icon="Search" aria-label="搜索用户" placeholder="搜索姓名、登录名、手机或邮箱" clearable />
        <el-select v-model="roleFilter" class="filter-field admin-list-select" aria-label="按角色筛选"
          placeholder="全部角色" filterable clearable :value-on-clear="''">
          <el-option v-for="item in organization.roles" :key="item.id" :label="item.name" :value="item.id" />
        </el-select>
        <el-select v-if="organization.isAdmin && organization.userGroups.length" v-model="groupFilter"
          class="filter-field admin-list-select" aria-label="按用户分组筛选" placeholder="全部分组" filterable clearable :value-on-clear="''">
          <el-option v-for="item in organization.userGroups" :key="item.id" :label="item.name" :value="item.id" />
        </el-select>
        <el-button @click="router.replace({ name: 'admin-members', query: { department: department || undefined } })">重置</el-button>
      </div>
    </PageHeader>
    <div class="page-body organization-members-layout list-split" :class="{ 'tree-collapsed': treeCollapsed }">
      <OrganizationDepartmentTree v-show="!treeCollapsed" id="user-department-tree" :selected-id="department" @select="setDepartment" />
      <section class="organization-members-content list-column" :class="{ 'with-groups': organization.isAdmin, 'with-resource-link': canViewMemberResources }" aria-label="用户列表">
        <div class="member-list-heading">
          <div class="member-list-context">
            <el-button class="department-toggle" :icon="treeCollapsed ? PanelLeftOpen : PanelLeftClose" aria-controls="user-department-tree"
              :aria-label="treeCollapsed ? '展开组织架构' : '收起组织架构'" :aria-expanded="!treeCollapsed" :title="treeCollapsed ? '展开组织架构' : '收起组织架构'"
              @click="treeCollapsed = !treeCollapsed" />
            <h2>{{ selectedDepartment?.name ?? '全部用户' }}</h2>
            <span class="muted member-total">{{ members.length }} 人</span>
          </div>
        </div>
        <div class="member-table list-scroll">
          <div class="member-row member-head list-head">
            <span>用户</span><span class="member-department">部门</span><span class="member-role">角色</span><span v-if="organization.isAdmin" class="member-groups">用户分组</span><span class="member-state">状态</span><span>操作</span>
          </div>
          <div v-for="member in pageMembers" :key="member.id" class="member-row">
            <div class="member-identity">
              <span class="member-avatar" aria-hidden="true">{{ member.initials }}</span>
              <div>
                <button class="member-name" type="button" @click="showDetail(member.id)">{{ member.name }}</button>
                <small v-if="member.loginName || member.title">{{ member.loginName || member.title }}</small>
                <small class="member-compact">{{ member.department || '未分配部门' }} · {{ organization.memberRoles(member.id).map(item => item.name).join('、') }}<template v-if="member.status === 'disabled'"> · 已停用</template></small>
                <small v-if="groupsByMember.get(member.id)?.length" class="member-compact">{{ groupsByMember.get(member.id)?.join('、') }}</small>
              </div>
            </div>
            <span class="member-department">{{ member.department || '—' }}</span>
            <span class="member-role member-role-names">{{ organization.memberRoles(member.id).map(item => item.name).join('、') }}</span>
            <span v-if="organization.isAdmin" class="member-groups member-role-names" :title="groupsByMember.get(member.id)?.join('、')">{{ groupsByMember.get(member.id)?.join('、') || '—' }}</span>
            <span class="member-state"><el-tag size="small" effect="plain" :type="member.status === 'disabled' ? 'info' : 'success'">{{ member.status === 'disabled' ? '已停用' : '已启用' }}</el-tag></span>
            <div class="organization-list-actions member-actions">
              <el-button link type="primary" :aria-label="'查看' + member.name" @click="showDetail(member.id)">查看</el-button>
              <el-button v-if="organization.canManageMember(member)" link type="primary" :aria-label="'编辑' + member.name" @click="editProfile(member)">编辑</el-button>
              <RouterLink v-if="canViewMemberResources" class="el-button is-link el-button--primary"
                :to="{ name: 'admin-member-resources', params: { id: member.id }, query: route.query }" :aria-label="`查看用户资源：${member.name}`">查看用户资源</RouterLink>
            </div>
          </div>
        </div>
        <ElPagination v-if="members.length > 20" :current-page="page" :page-size="20" :total="members.length" layout="total, prev, pager, next" class="admin-pagination" @update:current-page="router.replace({ query: { ...route.query, page: $event } })" />
        <el-empty v-if="!members.length" :description="query || roleFilter || groupFilter ? '没有符合条件的用户' : '当前范围内暂无用户'" :image-size="72"><el-button @click="router.replace({ name: 'admin-members' })">查看全部用户</el-button></el-empty>
      </section>
    </div>
    <AdminMemberTransferDialog v-if="detailMember && organization.isAdmin" v-model="transferOpen" :member="detailMember" />

    <AdminUserDialog v-model="profileOpen" :member="profileMember" :default-department-id="newUserDepartment" />
    <AdminOrganizationImportDialog v-model="importOpen" :kind="importKind" :default-department-id="newUserDepartment" />
  </div>
</template>

<style scoped>
.organization-members-layout { display: grid; grid-template-columns: clamp(210px, 23%, 260px) minmax(0, 1fr); align-items: start; gap: 14px; }
.organization-members-layout.tree-collapsed { grid-template-columns: minmax(0, 1fr); }
.organization-members-content { min-width: 0; container-type: inline-size; background: var(--surface); border: 1px solid var(--admin-stroke); border-radius: var(--admin-card-radius); overflow: clip; }
.member-list-heading, .member-list-context { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.member-list-heading { padding: 8px 14px; }
.member-list-context h2 { margin: 0; font-size: 15px; }
.member-total { padding: 2px 7px; border: 1px solid var(--admin-stroke); border-radius: var(--radius-pill); background: var(--admin-panel-tint); font-size: 12px; font-variant-numeric: tabular-nums; }
.member-list-context .department-toggle { width: 30px; height: 30px; padding: 0; }
.member-role-names { font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; }
.member-profile { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(155px, 100%), 1fr)); gap: 10px; margin: 0; }
.member-profile > div { background: var(--canvas); border-radius: 8px; padding: 12px; overflow-wrap: anywhere; }
.member-profile dt { color: var(--muted); font-size: 12px; margin-bottom: 6px; }
.member-profile dd { margin: 0; font-weight: 600; }
.page-tab small { color: var(--muted); font-size: 12px; }
.with-resource-link { --member-actions-width: 192px; }
.member-row { display: grid; grid-template-columns: minmax(110px, 1.35fr) minmax(80px, 1fr) minmax(75px, .85fr) 60px var(--member-actions-width, 92px); gap: 10px; align-items: center; min-height: 54px; padding: 8px 14px; border-top: 1px solid var(--admin-stroke); font-size: 13px; }
.with-groups .member-row { grid-template-columns: minmax(110px, 1.35fr) minmax(80px, 1fr) minmax(75px, .85fr) minmax(90px, 1fr) 60px var(--member-actions-width, 92px); }
.member-head > span:last-child { text-align: right; }
.member-row > span { min-width: 0; overflow-wrap: anywhere; }
.member-head { min-height: 38px; border-top: 0; background: var(--admin-header-surface); color: var(--muted); font-size: 12px; font-weight: 600; }
.member-row:not(.member-head):hover { background: var(--admin-row-hover); }
.member-identity { display: flex; align-items: center; gap: 9px; min-width: 0; }
.member-identity > div { min-width: 0; overflow-wrap: anywhere; }
.member-name { padding: 0; border: 0; background: transparent; color: inherit; text-align: left; font: inherit; font-weight: 600; cursor: pointer; }
.member-name:hover { color: var(--accent); }
.member-identity small, .member-detail-row small { display: block; margin-top: 4px; color: var(--muted); font-size: 12px; }
.member-identity .member-compact { display: none; }
.member-avatar { display: grid; place-items: center; flex: 0 0 32px; height: 32px; border: 1px solid #dce6fe; border-radius: 9px; background: var(--soft); color: var(--accent); font-weight: 650; }
.member-actions { flex-wrap: wrap; }
.member-detail-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 13px 16px; border-bottom: 1px solid var(--line); }
.member-detail-row > div { min-width: 0; overflow-wrap: anywhere; }
.member-detail-row a:hover { color: var(--accent); }
@media (max-width: 780px) {
  .organization-members-layout { grid-template-columns: minmax(0, 1fr); }
  .organization-members-layout:not(.tree-collapsed) { grid-template-rows: auto minmax(0, 1fr); }
  .organization-members-layout :deep(.tree-scroll) { max-height: min(13dvh, 120px); }
}
@container (max-width: 700px) {
  .member-row, .with-groups .member-row { grid-template-columns: minmax(0, 1fr) 60px var(--member-actions-width, 92px); gap: 8px; padding-inline: 10px; }
  .member-department, .member-role, .member-groups { display: none; }
  .member-identity .member-compact { display: block; }
}
@container (max-width: 410px) {
  .with-resource-link .member-row { --member-actions-width: 144px; }
  .member-row, .with-groups .member-row { grid-template-columns: minmax(0, 1fr) var(--member-actions-width, 92px); }
  .member-state { display: none; }
}
</style>
