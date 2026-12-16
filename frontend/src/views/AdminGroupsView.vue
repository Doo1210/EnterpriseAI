<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElSwitch } from 'element-plus'
import { Pencil, Plus, Search, Trash2 } from 'lucide-vue-next'
import FilterTabs from '@/components/FilterTabs.vue'
import ListPagination from '@/components/ListPagination.vue'
import PageHeader from '@/components/PageHeader.vue'
import GroupEditorDialog from '@/components/GroupEditorDialog.vue'
import GroupActionDialog from '@/components/GroupActionDialog.vue'
import { adminDetailLocation, useAdminDetailDialog } from '@/adminDetailDialog'
import { useAdminListQuery } from '@/adminListQuery'
import type { GroupAction, GroupDecision } from '@/groupGrants'
import { useListPaging } from '@/useListPaging'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import type { OrganizationGroup } from '@/stores/organizationAdminData'
import { usePlatformStore } from '@/stores/platform'

const organization = useOrganizationAdminStore()
const platform = usePlatformStore()
const route = useRoute()
const { field } = useAdminListQuery()
const { detailId, showDetail, closeDetail } = useAdminDetailDialog()
const query = field('q')
const status = field('status')
const groups = computed(() => {
  const term = query.value.trim().toLowerCase()
  const matches = new Set(organization.visibleMembers.filter(member =>
    (member.name + ' ' + (member.loginName || member.id)).toLowerCase().includes(term)).map(member => member.id))
  return organization.userGroups.filter(group => (!status.value || String(group.enabled) === status.value)
    && (!term || (group.name + ' ' + group.description).toLowerCase().includes(term) || group.memberIds.some(id => matches.has(id))))
})
const paging = useListPaging({
  directory: 'AdminGroups', rows: true, routePage: true,
  total: () => groups.value.length, filters: () => [query.value, status.value],
})
const pageGroups = computed(() => paging.slice(groups.value))
const creating = ref(false)
const action = ref<{ group: OrganizationGroup; type: GroupAction }>()

function closeEditor() {
  creating.value = false
  if (detailId.value) closeDetail()
}

function confirmAction(decision: GroupDecision, hasGrants: boolean) {
  if (!action.value) return
  const { group, type } = action.value
  if (platform.applyGroupAction(group.id, type, decision)) {
    const result = decision === 'keep' ? '原有权限已保留' : '本组授权已撤回'
    ElMessage.success((type === 'delete' ? '分组已删除' : '分组已停用') + (hasGrants ? '，' + result : ''))
  } else ElMessage.warning('分组已变更或无操作权限，请重新核对')
  action.value = undefined
}

function toggle(group: OrganizationGroup) {
  if (group.enabled) action.value = { type: 'disable', group }
  else if (organization.saveGroup({ ...group, enabled: true }, group.id)) ElMessage.success('分组已启用')
  else ElMessage.warning('分组已变更，请重新操作')
}
</script>

<template>
  <div v-if="organization.canManageGroups" class="page page-surface page-with-control-inset list-page">
    <PageHeader title="用户分组">
      <template #actions><el-button type="primary" class="new-group" :icon="Plus" @click="creating = true">新建分组</el-button></template>
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar">
        <FilterTabs v-model="status" label="按分组状态筛选"
          :options="[{ value: '', label: '全部状态' }, { value: 'true', label: '已启用' }, { value: 'false', label: '已停用' }]" />
        <el-input v-model="query" class="filter-field admin-list-search" :prefix-icon="Search" aria-label="搜索分组"
          placeholder="搜索分组名称、说明或成员" clearable />
        <span class="admin-list-count" role="status">{{ groups.length }} 个分组</span>
      </div>
    </PageHeader>
    <div class="page-body list-column">
      <template v-if="pageGroups.length">
        <div :ref="paging.bind" class="group-list list-scroll">
          <table aria-label="用户分组列表">
            <thead><tr><th>分组名称</th><th>说明</th><th>用户数</th><th>启用</th><th>操作</th></tr></thead>
            <tbody>
              <tr v-for="group in pageGroups" :key="group.id">
                <td>
                  <RouterLink class="group-list-name" :to="adminDetailLocation('admin-groups', group.id, route.query)" replace>
                    <strong>{{ group.name }}</strong>
                  </RouterLink>
                </td>
                <td class="muted">{{ group.description || '—' }}</td>
                <td class="group-count">{{ group.memberIds.length }}</td>
                <td>
                  <ElSwitch :model-value="group.enabled" :aria-label="(group.enabled ? '停用' : '启用') + group.name" @change="toggle(group)" />
                </td>
                <td>
                  <div class="organization-list-actions group-actions">
                    <el-button link type="primary" :icon="Pencil" :aria-label="'编辑' + group.name" @click="showDetail(group.id)">编辑</el-button>
                    <el-button link type="danger" :icon="Trash2" :aria-label="'删除' + group.name" @click="action = { type: 'delete', group }">删除</el-button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <ListPagination :paging="paging" />
      </template>
      <el-empty v-else :description="query || status ? '没有符合条件的分组' : '暂无用户分组'" />
    </div>
    <GroupEditorDialog v-if="creating || detailId" :key="detailId" :group-id="detailId" @close="closeEditor" />
    <GroupActionDialog v-if="action" :group="action.group" :action="action.type" @confirm="confirmAction" @close="action = undefined" />
  </div>
</template>

<style scoped>
.new-group.el-button :deep(.el-icon) { display: inline-flex; margin-inline-end: 5px; }
.new-group.el-button :deep(.el-icon + span) { margin-inline-start: 0; }
.group-list { border: 1px solid var(--admin-stroke); border-radius: var(--admin-card-radius); background: var(--surface); }
table { width: 100%; border-spacing: 0; table-layout: fixed; font-size: 13px; line-height: 1.6; text-align: left; }
th, td { padding: 11px 14px; overflow-wrap: anywhere; }
th { background: var(--admin-header-surface); color: var(--muted); font-size: 12px; }
td { border-top: 1px solid var(--admin-stroke); }
th:first-child { width: 25%; }
:is(th, td):nth-child(3), :is(th, td):nth-child(4) { width: 84px; text-align: center; font-variant-numeric: tabular-nums; }
th:last-child { width: 136px; text-align: right; }
tbody tr:hover { background: var(--admin-row-hover); }
.group-list-name { color: inherit; }
.group-list-name:hover { color: var(--accent); }
@container (max-width: 820px) {
  th, td { padding-inline: 9px; }
  :is(th, td):nth-child(3), :is(th, td):nth-child(4) { width: 62px; }
}
@container (max-width: 670px) {
  table, tbody { display: block; }
  thead { display: none; }
  tr { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 5px 10px; padding: 10px 12px; }
  tr + tr { border-top: 1px solid var(--admin-stroke); }
  tr td:nth-child(n) { padding: 0; width: auto; border: 0; text-align: left; }
  td:nth-child(2) { grid-row: 2; grid-column: 1 / -1; }
  td:nth-child(4) { grid-area: 1 / 2; justify-self: end; }
  td:last-child { grid-row: 3; grid-column: 2; }
  .group-count { grid-row: 3; white-space: nowrap; }
  .group-count::before { content: '用户数 '; color: var(--muted); }
}
</style>
