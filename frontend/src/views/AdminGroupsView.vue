<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElSwitch } from 'element-plus'
import { Check, Pencil, Plus, Search, Trash2, UserRoundPlus, UsersRound, X } from 'lucide-vue-next'
import FilterTabs from '@/components/FilterTabs.vue'
import ListPagination from '@/components/ListPagination.vue'
import PageHeader from '@/components/PageHeader.vue'
import GroupMembersDialog from '@/components/GroupMembersDialog.vue'
import GroupActionDialog from '@/components/GroupActionDialog.vue'
import { adminDetailLocation, useAdminDetailDialog } from '@/adminDetailDialog'
import { useAdminListQuery } from '@/adminListQuery'
import { useListPaging } from '@/useListPaging'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import type { OrganizationGroup } from '@/stores/organizationAdminData'

const organization = useOrganizationAdminStore()
const route = useRoute()
const router = useRouter()
const { field } = useAdminListQuery()
const { detailId, showDetail, closeDetail } = useAdminDetailDialog()
const query = field('q')
const status = field('status')
const selected = computed(() => organization.userGroups.find(group => group.id === detailId.value))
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
const editorOpen = ref(false)
const editing = ref<OrganizationGroup>()
const draft = reactive({ name: '', description: '' })
const duplicate = computed(() => organization.userGroups.some(group => group.id !== editing.value?.id
  && group.name.toLowerCase() === draft.name.trim().toLowerCase()))
const unchanged = computed(() => editing.value && editing.value.name === draft.name.trim()
  && editing.value.description === draft.description.trim())
const action = ref<{ group: OrganizationGroup; type: 'disable' | 'delete' }>()

function edit(group?: OrganizationGroup) {
  editing.value = group
  draft.name = group?.name ?? ''
  draft.description = group?.description ?? ''
  editorOpen.value = true
}

function save() {
  const group = editing.value
  if (duplicate.value || unchanged.value) return
  const id = organization.saveGroup({ ...draft, enabled: group?.enabled ?? true, memberIds: group?.memberIds ?? [] }, group?.id)
  if (!id) return ElMessage.warning('请核对分组名称和成员状态')
  editorOpen.value = false
  ElMessage.success(group ? '分组信息已保存' : '分组已创建，可以继续添加成员')
  if (!group) void router.replace(adminDetailLocation('admin-groups', id))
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
      <template #actions><el-button type="primary" class="new-group" :icon="Plus" @click="edit()">新建分组</el-button></template>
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
                    <el-button link type="primary" :icon="UsersRound" :aria-label="'管理' + group.name + '成员'" @click="showDetail(group.id)">管理</el-button>
                    <el-button link :icon="Pencil" :aria-label="'编辑' + group.name" @click="edit(group)">编辑</el-button>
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
    <el-dialog v-model="editorOpen" :title="editing ? '编辑分组' : '新建分组'" width="min(480px, calc(100vw - 24px))"
      class="organization-dialog" align-center append-to-body :close-on-click-modal="false">
      <el-form id="group-editor-form" label-position="top" @submit.prevent="save">
        <el-form-item label="分组名称" required :error="duplicate ? '已有同名分组，请修改名称' : ''">
          <el-input v-model="draft.name" aria-label="分组名称" maxlength="60" placeholder="例如，设备检验员组" />
        </el-form-item>
        <el-form-item label="分组说明">
          <el-input v-model="draft.description" type="textarea" :rows="3" aria-label="分组说明" maxlength="240" placeholder="选填，说明适用人员" />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="organization-dialog-actions">
          <el-button :icon="X" @click="editorOpen = false">取消</el-button>
          <el-button type="primary" :icon="editing ? Check : UserRoundPlus" native-type="submit" form="group-editor-form"
            :disabled="!draft.name.trim() || duplicate || unchanged">{{ editing ? '保存修改' : '创建并添加成员' }}</el-button>
        </div>
      </template>
    </el-dialog>
    <GroupMembersDialog v-if="detailId" :key="detailId" :group="selected" @close="closeDetail" />
    <GroupActionDialog v-if="action" :group="action.group" :action="action.type" @close="action = undefined" />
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
th:last-child { width: 180px; text-align: right; }
tbody tr:hover { background: var(--admin-row-hover); }
.group-list-name { color: inherit; }
.group-list-name:hover { color: var(--accent); }
.group-actions .el-button:nth-child(2):not(:hover) { color: var(--muted); }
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
@container (max-width: 315px) {
  td:last-child { grid-row: 4; grid-column: 1 / -1; }
}
</style>
