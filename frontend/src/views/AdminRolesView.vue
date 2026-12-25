<script setup lang="ts">
import { useListPaging } from '@/useListPaging'
import ListPagination from '@/components/ListPagination.vue'
import FilterTabs from '@/components/FilterTabs.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useAdminDetailDialog } from '@/adminDetailDialog'
import { useAdminListQuery } from '@/adminListQuery'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElSwitch, ElMessage, ElMessageBox } from 'element-plus'
import { Pencil, Plus, Search, Trash2 } from 'lucide-vue-next'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { configuredAdminMenus, configuredPortalMenus, hasDevelopmentMenu, type OrganizationRole } from '@/stores/organizationRoles'
import RoleDetails from '@/components/RoleDetails.vue'
import RoleEditorDialog from '@/components/RoleEditorDialog.vue'
import RoleTransferDialog from '@/components/RoleTransferDialog.vue'

const organization = useOrganizationAdminStore()
const route = useRoute()
const { field } = useAdminListQuery()
const { detailId, showDetail, closeDetail } = useAdminDetailDialog()
const router = useRouter()
const keyword = field('q', '')
const status = field('status', '')
const selected = computed(() => organization.roles.find(role => role.id === detailId.value))
const showMembers = computed(() => route.query.tab === 'members')
function openMembers(id: string) {
  void router.replace({ query: { ...route.query, detail: id, tab: 'members' } })
}
const roles = computed(() => organization.roles.filter(role => (!status.value || String(role.enabled) === status.value)
  && `${role.name} ${role.description}`.toLowerCase().includes(keyword.value.trim().toLowerCase())))
const paging = useListPaging({
  directory: 'AdminRoles', rows: true, routePage: true,
  total: () => roles.value.length,
  filters: () => [keyword.value, status.value],
})
const pageRoles = computed(() => paging.slice(roles.value))
const membersOf = organization.roleMembers
const members = computed(() => selected.value ? membersOf(selected.value.id) : [])
const editorOpen = ref(false)
const editing = ref<OrganizationRole>()
const pendingAction = ref<{ role: OrganizationRole; action: 'disable' | 'delete' }>()
watch(detailId, () => { editorOpen.value = false; pendingAction.value = undefined })

function adminSummary(role: OrganizationRole) {
  if (role.systemRole === 'admin') return '全部后台菜单'
  const menus = configuredAdminMenus(role, organization.menuGroups).filter(menu => !menu.paused)
  return organization.menuGroups.flatMap(group => {
    const available = group.menus.filter(item => !item.paused)
    const granted = available.filter(item => menus.some(menu => menu.id === item.id))
    if (!granted.length) return []
    if (granted.length === available.length) return [group.name]
    return [granted.length === 1 ? granted[0]!.name : group.name + ' ' + granted.length + '/' + available.length]
  }).join('、')
}
function permissionSummary(role: OrganizationRole) {
  if (role.kind === 'business') return role.capabilityIds.length + ' 项资源使用权'
  const portal = configuredPortalMenus(hasDevelopmentMenu(role)).map(menu => menu.name).join('、')
  const admin = adminSummary(role)
  return admin ? portal + ' · ' + admin : portal
}
const permissionSummaries = computed(() => new Map(roles.value.map(role => [role.id, permissionSummary(role)])))

function openEditor(role?: OrganizationRole) {
  if (!organization.canManageRoles || (role && (!organization.canEditRole(role) || role.kind !== 'management'))) return
  editing.value = role
  editorOpen.value = true
}

async function toggleRole(role: OrganizationRole) {
  if (!organization.canEditRole(role)) return
  if (role.kind === 'management' && role.enabled && membersOf(role.id).length) {
    pendingAction.value = { role, action: 'disable' }
    return
  }
  const action = role.enabled ? '停用' : '启用'
  if (role.kind === 'business') {
    try {
      await ElMessageBox.confirm('关联用户的历史资源使用权将随角色状态变化。', action + '「' + role.name + '」？',
        { type: 'warning', confirmButtonText: '确认', cancelButtonText: '取消' })
    } catch { return }
  }
  if (organization.setRoleEnabled(role.id, !role.enabled)) ElMessage.success('已' + action + '「' + role.name + '」')
  else ElMessage.warning('请核对该角色的关联用户和启用状态')
}
</script>

<template>
  <section class="page page-surface page-with-control-inset list-page roles-page" aria-label="角色与权限">
    <PageHeader title="角色与权限">
      <template #actions>
        <el-button v-if="organization.canManageRoles" type="primary" :icon="Plus" @click="openEditor()">新建角色</el-button>
      </template>
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar">
        <FilterTabs v-model="status" label="角色状态"
          :options="[{ value: '', label: '全部状态' }, { value: 'true', label: '已启用' }, { value: 'false', label: '已停用' }]" />
        <el-input v-model="keyword" class="filter-field admin-list-search" :prefix-icon="Search" aria-label="搜索角色" placeholder="搜索角色名称或描述" clearable />
        <span class="admin-list-count" role="status">{{ roles.length }} 个角色</span>
      </div>
    </PageHeader>
    <div class="page-body list-column">
      <div :ref="paging.bind" class="role-table-wrap list-scroll">
        <table class="roles-table" aria-label="组织角色列表">
          <thead><tr><th>角色名称</th><th>角色描述</th><th>菜单权限</th><th>用户数</th><th>状态</th><th>操作</th></tr></thead>
          <tbody>
            <tr v-for="row in pageRoles" :key="row.id" data-list-item>
              <td><div class="role-identity">
                <strong>{{ row.name }}</strong>
                <el-tag v-if="row.builtin" size="small" type="info" effect="plain">内置</el-tag>
              </div></td>
              <td class="role-description">{{ row.description || '—' }}</td>
              <td>
                <button class="role-link" type="button" aria-haspopup="dialog" :aria-label="'查看' + row.name + '的菜单权限'"
                  @click="showDetail(row.id)">{{ permissionSummaries.get(row.id) }}</button>
              </td>
              <td>
                <button class="role-link member-count" type="button" aria-haspopup="dialog" :aria-label="'查看' + row.name + '的关联用户'"
                  @click="openMembers(row.id)">{{ membersOf(row.id).length }}<span class="mobile-users"> 名用户</span></button>
              </td>
              <td>
                <label class="role-state">
                  <ElSwitch :model-value="row.enabled" :disabled="!organization.canEditRole(row)" :aria-label="'角色状态：' + row.name" @change="toggleRole(row)" />
                  {{ row.enabled ? '启用' : '停用' }}
                </label>
              </td>
              <td>
                <div v-if="row.kind === 'management' && organization.canEditRole(row)" class="organization-list-actions role-actions">
                  <el-button link type="primary" :icon="Pencil" :aria-label="'编辑' + row.name" @click="openEditor(row)">编辑</el-button>
                  <el-button link type="danger" :icon="Trash2" :aria-label="'删除' + row.name" aria-haspopup="dialog"
                    @click="pendingAction = { role: row, action: 'delete' }">删除</el-button>
                </div>
                <span v-else-if="!row.builtin && row.kind === 'management'" class="no-action" title="不能修改自己所属的角色">当前角色</span>
                <span v-else class="no-action" aria-label="不可编辑">—</span>
              </td>
            </tr>
          </tbody>
        </table>
        <el-empty v-if="!roles.length" description="没有符合条件的角色" :image-size="60" />
      </div>
      <ListPagination :paging="paging" />
    </div>
    <RoleDetails v-if="selected && !editorOpen" :role="selected" :show-members="showMembers" :members="members" @close="closeDetail" />
    <el-dialog v-else-if="detailId && !selected" :model-value="true" :before-close="closeDetail" title="角色详情"
      width="min(500px, calc(100vw - 24px))" class="organization-dialog" align-center append-to-body>
      <el-empty description="角色不存在或已不可访问" :image-size="60" />
    </el-dialog>
    <RoleEditorDialog v-if="editorOpen" :role="editing" :members="editing ? membersOf(editing.id).length : 0" @close="editorOpen = false" />
    <RoleTransferDialog v-if="pendingAction" :role="pendingAction.role" :action="pendingAction.action" @close="pendingAction = undefined" />
  </section>
</template>

<style scoped>
.role-table-wrap { container-type: inline-size; flex: 1; min-height: 0; border: 1px solid var(--admin-stroke); border-radius: 9px; }
.roles-table { width: 100%; table-layout: fixed; border-spacing: 0; font-size: 13px; line-height: 1.6; text-align: left; }
.roles-table th, .roles-table td { padding: 12px; overflow-wrap: anywhere; border-bottom: 1px solid var(--admin-stroke); }
.roles-table th { position: sticky; top: 0; z-index: 2; color: var(--muted); background: var(--admin-header-surface); font-size: 12px; }
.roles-table th:first-child { width: 16%; }
.roles-table th:nth-child(3) { width: 21%; }
.roles-table :is(th, td):nth-child(4) { width: 76px; text-align: center; }
.roles-table :is(th, td):nth-child(5) { width: 100px; text-align: center; }
.roles-table :is(th, td):last-child { width: 120px; text-align: right; }
.roles-table tbody tr:hover { background: var(--admin-row-hover); }
.role-description { color: var(--muted); text-wrap: pretty; }
.no-action { color: var(--muted); font-size: 12px; }
.role-link { background: transparent; border: 0; min-height: 30px; padding: 0; text-align: start; font: inherit; color: var(--link); cursor: pointer; }
.role-link:hover, .role-link:focus-visible { text-decoration: underline; text-underline-offset: 3px; }
.member-count { min-width: 32px; text-align: center; font-variant-numeric: tabular-nums; }
.mobile-users { display: none; }
@container (min-width: 781px) and (max-width: 940px) {
  .roles-table th, .roles-table td { padding-inline: 8px; }
  .roles-table th:first-child { width: 138px; }
  .roles-table th:nth-child(3) { width: 180px; }
  .roles-table :is(th, td):nth-child(4) { width: 60px; }
  .roles-table :is(th, td):nth-child(5) { width: 90px; }
}
@container (max-width: 780px) {
  .roles-table, .roles-table tbody { display: block; }
  .roles-table thead { display: none; }
  .roles-table tbody tr { display: grid; grid-template-columns: 1fr auto; align-items: center; padding: 11px 12px; gap: 6px; border-bottom: 1px solid var(--admin-stroke); }
  .roles-table tr td:nth-child(n) { display: block; padding: 0; border: 0; width: auto; text-align: start; }
  .roles-table td:nth-child(2) { grid-row: 2; grid-column: 1 / -1; font-size: 12px; }
  .roles-table td:nth-child(3) { grid-row: 3; grid-column: 1 / -1; font-size: 12px; }
  .roles-table td:nth-child(4) { grid-row: 4; grid-column: 1; font-size: 12px; }
  .roles-table td:nth-child(5) { grid-row: 4; grid-column: 2; justify-self: end; }
  .roles-table td:nth-child(6) { grid-row: 1; grid-column: 2; justify-self: end; }
  .mobile-users { display: inline; }
  .no-action { display: none; }
}
.role-identity { display: flex; gap: 8px; align-items: center; }
.role-identity strong { font-weight: 600; }
</style>

<style>
.role-dialog.el-dialog { --line: var(--admin-stroke); --muted: #66738a; --el-dialog-padding-primary: clamp(13px, 3vw, 22px); }
body:has(.app-shell.admin-mode) .role-dialog .el-dialog__footer { background: var(--surface); }
.role-dialog .el-dialog__body { font-size: 14px; color: var(--text); }
.role-dialog .role-hint { display: flex; align-items: center; gap: 6px; font-size: 12px; line-height: 1.7; color: var(--muted); text-align: left; }
.role-dialog .role-hint svg { flex: none; }
.role-dialog .organization-dialog-actions .role-hint { margin: 0 auto 0 0; }
.role-dialog .role-difference { background: var(--admin-panel-tint); padding: 3px 14px; font-size: 13px; margin-top: 16px; border-radius: 9px; }
.role-dialog .role-difference div { display: grid; grid-template-columns: 73px 1fr; gap: 8px; line-height: 1.7; padding: 8px 0; }
.role-dialog .role-difference div + div { border-top: 1px solid var(--line); }
.role-dialog .role-difference strong { color: var(--el-color-success-dark-2); font-weight: 500; }
.role-dialog .role-difference div + div strong { color: var(--el-color-danger); }
.roles-page .role-state { display: inline-flex; align-items: center; gap: 7px; font-size: 12px; color: var(--text); white-space: nowrap; }
@media (max-width: 480px) {
  .role-dialog .organization-dialog-actions .role-hint { flex: 1 0 100%; }
  .role-dialog.role-details .organization-dialog-actions .role-hint { flex: 1 1 150px; }
  .role-dialog .role-difference div { grid-template-columns: 58px 1fr; }
}
</style>
