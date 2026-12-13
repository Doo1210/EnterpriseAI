<script setup lang="ts">
import FilterTabs from '@/components/FilterTabs.vue'
import PageHeader from '@/components/PageHeader.vue'
import { adminDetailLocation, useAdminDetailDialog } from '@/adminDetailDialog'
import { useAdminListQuery } from '@/adminListQuery'
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElCheckboxGroup, ElPagination, ElMessage, ElMessageBox, ElTable, ElTableColumn } from 'element-plus'
import { Plus, Search, ShieldCheck } from 'lucide-vue-next'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { managementPermissions, permissionsForRole, roleRequiresDepartmentScope, type ManagementPermission, type OrganizationRole } from '@/stores/organizationRoles'
import AdminObjectChanges from '@/components/AdminObjectChanges.vue'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import { changedSelections } from '@/editProtection'

const organization = useOrganizationAdminStore()
const route = useRoute()
const { field } = useAdminListQuery()
const { detailId, showDetail, closeDetail } = useAdminDetailDialog()
const router = useRouter()
const keyword = field('q', '')
const status = field('status', '')
const selected = computed(() => organization.roles.find(role => role.id === detailId.value))
const detailTab = computed(() => route.query.tab === 'members' || route.query.tab === 'changes' ? route.query.tab : 'permissions')
function setDetailTab(tab: string) {
  void router.replace({ query: { ...route.query, tab: tab === 'permissions' ? undefined : tab } })
}
const roles = computed(() => organization.roles.filter(role => (!status.value || String(role.enabled) === status.value)
  && `${role.name} ${role.description}`.toLowerCase().includes(keyword.value.trim().toLowerCase())))
const page = computed(() => Math.min(Math.max(1, Math.trunc(Number(route.query.page)) || 1), Math.max(1, Math.ceil(roles.value.length / 20))))
const pageRoles = computed(() => roles.value.slice((page.value - 1) * 20, page.value * 20))
const membersOf = (id: string) => organization.visibleMembers.filter(member => organization.memberRoles(member.id).some(role => role.id === id))
const members = computed(() => selected.value ? membersOf(selected.value.id) : [])
const permissions = computed(() => organization.capabilities.filter(item => selected.value?.capabilityIds.includes(item.id)))
const editorOpen = ref(false)
const editingId = ref('')
const draft = reactive({ name: '', description: '', managementPermissions: [] as ManagementPermission[] })
const originalPermissions = ref<ManagementPermission[]>([])
const bulkChange = computed(() => editorOpen.value && changedSelections(originalPermissions.value, draft.managementPermissions).size >= 2)
const { beforeClose, confirmDiscard } = useUnsavedChanges(bulkChange, ['detail'])
watch(detailId, () => { editorOpen.value = false })
async function cancelEditor() { if (await confirmDiscard()) editorOpen.value = false }
function configuredPermissions(role: OrganizationRole) {
  return managementPermissions.filter(item => permissionsForRole(role).includes(item.id))
}

function permissionSummary(role: OrganizationRole) {
  if (role.kind === 'business') return `${role.capabilityIds.length} 项资源使用权`
  if (role.systemRole === 'admin') return '全组织管理'
  return configuredPermissions(role).map(item => item.name).join('、') || '工作门户'
}

const permissionSummaries = computed(() => new Map(roles.value.map(role => [role.id, permissionSummary(role)])))

const fullAdminEditor = computed(() => organization.roles.some(role => role.id === editingId.value && role.systemRole === 'admin'))

function openEditor(id?: string) {
  const role = organization.roles.find(item => item.id === id)
  if (id && (!role || role.builtin || role.kind !== 'management')) return
  editingId.value = role?.id ?? ''
  Object.assign(draft, { name: role?.name ?? '', description: role?.description ?? '', managementPermissions: role ? [...permissionsForRole(role)] : [] })
  originalPermissions.value = [...draft.managementPermissions]
  editorOpen.value = true
}
function saveRole() {
  if (!organization.saveRole({ ...draft, kind: 'management', capabilityIds: [] }, editingId.value || undefined)) {
    ElMessage.warning('请核对角色名称和权限')
    return
  }
  editorOpen.value = false
  ElMessage.success('角色已保存')
}
async function toggleRole(role: OrganizationRole) {
  const action = role.enabled ? '停用' : '启用'
  const impact = role.kind === 'business'
    ? (role.enabled ? '该角色的资源使用权将暂停。' : '该角色原有的资源使用权将恢复。')
    : (role.enabled ? '该角色将从用户表单的可选项中移除。' : '该角色将在用户表单中恢复可选。')
  try {
    await ElMessageBox.confirm(`${action}「${role.name}」？${impact}`, `${action}角色`, { type: 'warning', confirmButtonText: '确认', cancelButtonText: '取消' })
  } catch { return }
  if (!organization.setRoleEnabled(role.id, !role.enabled)) ElMessage.warning('请核对该角色的关联用户和启用状态')
}
</script>

<template>
  <section class="page page-surface page-with-control-inset list-page roles-page" aria-label="角色与权限">
    <PageHeader title="角色与权限">
      <template #actions>
        <el-button type="primary" :icon="Plus" @click="openEditor()">新建角色</el-button>
      </template>
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar">
        <FilterTabs v-model="status" label="角色状态"
          :options="[{ value: '', label: '全部状态' }, { value: 'true', label: '已启用' }, { value: 'false', label: '已停用' }]" />
        <el-input v-model="keyword" class="filter-field admin-list-search" :prefix-icon="Search" aria-label="搜索角色" placeholder="搜索角色" clearable />
        <el-button @click="router.replace({ name: 'admin-roles' })">重置</el-button>
        <span class="admin-list-count" role="status">{{ roles.length }} 个角色</span>
      </div>
    </PageHeader>
    <div class="page-body list-column">
      <div class="list-table-slot">
        <el-table :data="pageRoles" height="100%" class="roles-table" aria-label="组织角色列表" @row-click="row => showDetail(row.id)">
          <el-table-column label="角色" min-width="220"><template #default="{ row }"><div class="role-identity"><span class="role-icon"><ShieldCheck :size="18" /></span><div><strong><button class="role-name" type="button" @click.stop="showDetail(row.id)">{{ row.name }}</button> <el-tag v-if="row.builtin" size="small" type="info" effect="plain">内置</el-tag></strong><small>{{ row.description }}</small></div></div></template></el-table-column>
          <el-table-column label="权限" min-width="165"><template #default="{ row }">{{ permissionSummaries.get(row.id) }}</template></el-table-column>
          <el-table-column label="成员" width="75"><template #default="{ row }">{{ membersOf(row.id).length }}</template></el-table-column>
          <el-table-column label="状态" width="85"><template #default="{ row }"><el-tag size="small" :type="row.enabled ? 'success' : 'info'" effect="plain">{{ row.enabled ? '已启用' : '已停用' }}</el-tag></template></el-table-column>
          <el-table-column label="操作" width="112" fixed="right" align="right">
            <template #default="{ row }">
              <div class="organization-list-actions" @click.stop>
                <el-button link type="primary" :aria-label="'查看' + row.name" @click="showDetail(row.id)">查看</el-button>
                <el-button v-if="!row.builtin && row.kind === 'management'" link type="primary" :aria-label="'编辑' + row.name" @click="openEditor(row.id)">编辑</el-button>
              </div>
            </template>
          </el-table-column>
          <template #empty><el-empty description="没有符合条件的角色" :image-size="60" /></template>
        </el-table>
      </div>
      <ElPagination v-if="roles.length > 20" :current-page="page" :page-size="20" :total="roles.length" layout="total, prev, pager, next" class="admin-pagination" @update:current-page="router.replace({ query: { ...route.query, page: $event } })" />
    </div>
    <el-dialog :model-value="!!detailId && !editorOpen" :before-close="closeDetail" :title="selected?.name || '角色详情'"
      width="min(720px, calc(100vw - 24px))" class="organization-dialog" align-center append-to-body>
      <template v-if="selected">
        <div class="page-tabs" role="group" aria-label="角色详情">
          <button class="page-tab" :aria-pressed="detailTab === 'permissions'" @click="setDetailTab('permissions')">权限配置</button>
          <button class="page-tab" :aria-pressed="detailTab === 'members'" @click="setDetailTab('members')">关联用户 <small>{{ members.length }}</small></button><button class="page-tab" :aria-pressed="detailTab === 'changes'" @click="setDetailTab('changes')">变更记录</button>
        </div>
        <section v-if="detailTab === 'permissions'" class="dialog-tab-content" aria-label="角色权限">
          <div class="role-description"><span>{{ selected.kind === 'business' ? '历史资源角色' : selected.builtin ? '内置角色' : '自定义角色' }} · v{{ selected.version }}</span><p>{{ selected.description || '暂无描述' }}</p></div>
          <template v-if="selected.kind === 'business'">
            <div v-for="item in permissions" :key="item.id" class="permission-row"><div><strong>{{ item.name }}</strong><small>{{ item.type }}</small></div><el-tag size="small" effect="plain">{{ item.type === 'AI 员工' ? '联系与交办' : '使用' }}</el-tag></div>
            <el-empty v-if="!permissions.length" description="暂未配置使用权限" :image-size="55" />
            <p class="muted role-note">历史资源使用权按各用户已保存的授权记录生效。</p>
          </template>
          <template v-else>
            <div v-if="selected.systemRole === 'admin'" class="permission-row"><strong>全组织管理</strong><ShieldCheck :size="16" class="muted" /></div>
            <div v-else-if="!configuredPermissions(selected).length" class="permission-row"><span>使用工作门户</span><ShieldCheck :size="16" class="muted" /></div>
            <div v-for="permission in configuredPermissions(selected)" :key="permission.id" class="permission-row"><div><strong>{{ permission.name }}</strong><small>{{ permission.description }}</small></div><ShieldCheck :size="16" class="muted" /></div>
            <p v-if="roleRequiresDepartmentScope(selected)" class="muted role-note">在用户表单中选择此角色时，指定该用户可管理的部门和可分配的能力。</p>
          </template>
        </section>
        <section v-else-if="detailTab === 'members'" class="dialog-tab-content" aria-label="角色成员">
          <div v-for="member in members" :key="member.id" class="role-member-row">
            <RouterLink :to="adminDetailLocation('admin-members', member.id)"><strong>{{ member.name }}</strong><small>{{ member.department }} · {{ member.title }}</small><small v-if="roleRequiresDepartmentScope(selected)">管理 {{ organization.departments.filter(item => member.managementDepartmentIds?.includes(item.id)).map(item => item.name).join('、') || '待指定部门' }}</small></RouterLink>
            <el-tag v-if="member.status === 'disabled'" size="small" type="info">账号已停用</el-tag>
          </div>
          <el-empty v-if="!members.length" description="暂无关联用户" :image-size="60" />
        </section>
        <section v-else class="dialog-tab-content"><AdminObjectChanges :target-id="selected.id" /></section>
      </template>
      <el-empty v-else-if="detailId" description="角色不存在或已不可访问" :image-size="60" />
      <template #footer>
        <div class="organization-dialog-actions">
          <el-button @click="closeDetail">关闭</el-button>
          <template v-if="selected">
            <el-button v-if="!selected.builtin && (selected.kind === 'business' || !members.length)" @click="toggleRole(selected)">{{ selected.enabled ? '停用角色' : '启用角色' }}</el-button>
            <el-button v-if="!selected.builtin && selected.kind === 'management' && detailTab === 'permissions'" type="primary" @click="openEditor(selected.id)">编辑角色</el-button>
          </template>
        </div>
      </template>
    </el-dialog>
    <el-dialog v-model="editorOpen" :before-close="beforeClose" :close-on-click-modal="false" :title="editingId ? '编辑角色' : '新建角色'" width="min(640px, calc(100vw - 24px))" class="organization-dialog" align-center append-to-body>
      <el-form id="role-editor-form" label-position="top" class="role-editor" @submit.prevent="saveRole">
        <el-form-item label="角色名称" required><el-input v-model="draft.name" aria-label="角色名称" placeholder="例如：运行值班" maxlength="40" /></el-form-item>
        <el-form-item label="描述"><el-input v-model="draft.description" aria-label="角色描述" type="textarea" :rows="2" placeholder="说明角色的职责与适用人员" maxlength="180" /></el-form-item>
        <fieldset class="management-options">
          <legend>后台管理权限</legend>
          <el-checkbox-group v-model="draft.managementPermissions" :disabled="fullAdminEditor" aria-label="后台管理权限">
            <el-checkbox v-for="permission in managementPermissions" :key="permission.id" :value="permission.id" :aria-label="permission.name">
              <strong>{{ permission.name }}</strong><small>{{ permission.description }}</small>
            </el-checkbox>
          </el-checkbox-group>
          <p v-if="draft.managementPermissions.includes('members') && !fullAdminEditor" class="muted role-note">在用户表单中选择此角色时，设置可管理部门和可分配能力。</p>
        </fieldset>
      </el-form>
      <template #footer>
        <div class="organization-dialog-actions"><el-button @click="cancelEditor">取消</el-button><el-button type="primary" native-type="submit" form="role-editor-form" :disabled="!draft.name.trim()">保存角色</el-button></div>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
.roles-table :deep(.el-table__row) { cursor: pointer; }
.roles-table :deep(.el-table__cell) { padding-block: 10px; }
.roles-table :deep(th.el-table__cell) { color: var(--muted); font-size: 12px; }
.role-identity { display: flex; gap: 10px; align-items: center; }.role-icon { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 9px; background: var(--soft); color: var(--accent); flex: none; }
.role-identity small, .permission-row small, .role-member-row small { display: block; color: var(--muted); margin-top: 4px; font-size: 12px; line-height: 1.5; }
.role-identity strong { display: flex; align-items: center; gap: 7px; }
.role-name { border: 0; padding: 0; background: transparent; color: inherit; font: inherit; text-align: start; }
.role-name:hover { color: var(--accent); }
.role-description { margin-bottom: 8px; }.role-description > span { color: var(--muted); font-size: 12px; }.role-description p { margin: 7px 0 14px; font-size: 13px; }
.permission-row { display: flex; justify-content: space-between; gap: 12px; align-items: center; padding: 12px 2px; border-top: 1px solid var(--line); font-size: 13px; }
.role-note { font-size: 12px; line-height: 1.7; margin: 8px 0 0; }
.role-member-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 13px 16px; border-bottom: 1px solid var(--line); }.role-member-row > a { flex: 1; min-width: 140px; }
.role-editor { display: grid; gap: 15px; }.role-editor .el-form-item { margin: 0; }
.management-options { margin: 0; min-width: 0; padding: 0; border: 0; }.management-options legend { margin-bottom: 8px; font-weight: 600; }
.management-options .el-checkbox-group { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 205px), 1fr)); gap: 8px; }
.management-options .el-checkbox { display: flex; align-items: start; height: auto; margin: 0; padding: 10px; border: 1px solid var(--admin-stroke); border-radius: 8px; background: var(--admin-panel-tint); white-space: normal; }
.management-options .el-checkbox.is-checked { border-color: var(--accent); background: var(--soft); }
.management-options strong, .management-options small { display: block; line-height: 1.5; }.management-options small { margin-top: 4px; color: var(--muted); }
</style>
