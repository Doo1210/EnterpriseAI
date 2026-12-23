<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, ElTree } from 'element-plus'
import { Building2, FolderTree, Move, Pencil, Plus, Search, Trash2, UsersRound } from 'lucide-vue-next'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { buildDepartmentTree, type OrganizationDepartment } from '@/stores/organizationAdminData'
import DepartmentSelectField from './DepartmentSelectField.vue'

const props = defineProps<{ selectedId?: string; pickerCounts?: ReadonlyMap<string, number> }>()
const emit = defineEmits<{ select: [id: string] }>()
const keyword = ref('')
const organization = useOrganizationAdminStore()
const tree = computed(() => buildDepartmentTree(organization.visibleDepartments))
const counts = computed(() => {
  if (props.pickerCounts) return props.pickerCounts
  const result = new Map<string, number>()
  for (const member of organization.visibleMembers) if (member.departmentId) result.set(member.departmentId, (result.get(member.departmentId) ?? 0) + 1)
  return result
})
const selected = computed(() => organization.visibleDepartments.find(department => department.id === props.selectedId))
const isMovable = computed(() => !!selected.value && selected.value.id !== 'department-hq')
type DepartmentAction = 'create' | 'edit' | 'move'
const action = ref<DepartmentAction>('create')
const editing = ref(false)
const target = ref<OrganizationDepartment>()
const draft = reactive({ name: '', parentId: '' })
const title = computed(() => action.value === 'move' ? '移动部门 · ' + draft.name : action.value === 'edit' ? '编辑部门' : '新建部门')
const canSave = computed(() => action.value === 'move'
  ? !!draft.parentId && draft.parentId !== target.value?.parentId
  : !!draft.name.trim())
const parentOptions = computed(() => {
  if (action.value !== 'move') return tree.value
  // 排除要移动的整棵子树。
  function excludeBranch(nodes: typeof tree.value): typeof tree.value {
    return nodes.filter(node => node.id !== target.value?.id)
      .map(node => ({ ...node, children: excludeBranch(node.children) }))
  }
  return excludeBranch(tree.value)
})

function openDialog(mode: DepartmentAction) {
  if (mode === 'move' && !isMovable.value) return
  const department = mode === 'create' ? undefined : selected.value
  if (mode !== 'create' && !department) return
  action.value = mode
  target.value = department
  draft.name = department?.name ?? ''
  draft.parentId = department ? department.parentId ?? '' : selected.value?.id ?? 'department-hq'
  editing.value = true
}

async function save() {
  if (!canSave.value) return
  const department = target.value
  const moving = action.value === 'move'
  const fields = department
    ? { ...department, ...(moving ? { parentId: draft.parentId } : { name: draft.name }) }
    : draft
  const savedId = organization.saveDepartment(fields, department?.id)
  if (!savedId) {
    ElMessage.warning(organization.departmentNameConflict(fields, department?.id)
      || (moving ? '无法移动部门，请检查所选上级部门和操作权限' : '请检查部门名称和操作权限'))
    return
  }
  editing.value = false
  if (moving && department) {
    keyword.value = ''
    await nextTick()
    treeRef.value?.setCurrentKey(department.id, true)
    await nextTick()
    treeScroll.value?.querySelector('.is-current > .el-tree-node__content')?.scrollIntoView({ block: 'nearest' })
    ElMessage.success('部门已移动')
  } else if (!department) {
    keyword.value = ''
    emit('select', savedId)
    ElMessage.success('已新建部门')
  } else ElMessage.success('部门信息已更新')
}

async function removeDepartment() {
  const department = selected.value
  if (!department) return
  const issue = organization.departmentDeletionIssue(department.id)
  if (issue) {
    ElMessage.warning(issue)
    return
  }
  try {
    await ElMessageBox.confirm('确定删除空部门「' + department.name + '」吗？', '删除部门', {
      type: 'warning', confirmButtonType: 'danger', confirmButtonText: '确认删除', cancelButtonText: '取消',
    })
  } catch { return }
  if (!organization.deleteDepartment(department.id)) {
    ElMessage.warning(organization.departmentDeletionIssue(department.id))
    return
  }
  keyword.value = ''
  emit('select', department.parentId ?? '')
  ElMessage.success('部门已删除')
}

const treeScroll = ref<HTMLElement>()
const treeRef = ref<InstanceType<typeof ElTree>>()
const currentKey = computed(() => props.selectedId || null)
watch([treeRef, keyword, tree], ([instance, value]) => instance?.filter(value), { flush: 'post' })
watch([treeRef, currentKey], ([instance, key]) => instance?.setCurrentKey(key))
</script>
<template>
  <aside class="organization-tree-panel" :class="{ 'picker-tree': pickerCounts }" aria-label="部门目录">
    <header class="tree-heading">
      <h2>组织架构</h2>
      <div v-if="!pickerCounts && organization.canManageUsers">
        <el-button text :icon="Plus" aria-label="新增部门" title="新增部门" @click="openDialog('create')" />
        <el-button text :icon="Pencil" aria-label="编辑当前部门" title="编辑当前部门" :disabled="!selected" @click="openDialog('edit')" />
        <el-button text :icon="Move" aria-label="移动部门" title="移动部门" :disabled="!isMovable" @click="openDialog('move')" />
        <el-button text :icon="Trash2" aria-label="删除当前部门" title="删除当前部门" :disabled="!isMovable" @click="removeDepartment" />
      </div>
    </header>
    <el-input v-model="keyword" class="filter-field" :prefix-icon="Search" aria-label="搜索部门" placeholder="搜索部门" clearable />
    <button type="button" class="all-members" :class="{ selected: !currentKey }" :aria-pressed="!currentKey" @click="emit('select', '')">
      <UsersRound :size="16" /><span>{{ pickerCounts ? '全部组织' : '全部用户' }}</span><small>{{ organization.visibleMembers.length }}</small>
    </button>
    <div ref="treeScroll" class="tree-scroll">
      <el-tree :data="tree" node-key="id" :props="{ label: 'name' }" :current-node-key="currentKey ?? undefined" :default-expanded-keys="tree.map(node => node.id)" :default-expand-all="!!pickerCounts" :indent="16"
        empty-text="没有匹配的部门"
        :filter-node-method="(value, data) => String(data.name).toLocaleLowerCase().includes(value.trim().toLocaleLowerCase())" highlight-current :expand-on-click-node="false" @node-click="node => emit('select', node.id)" ref="treeRef">
        <template #default="{ data }"><span class="department-node"><component :is="data.parentId ? FolderTree : Building2" :size="14" /><span :title="data.name">{{ data.name }}</span><small v-if="counts.has(data.id)">{{ counts.get(data.id) }}</small></span></template>
      </el-tree>
    </div>
    <el-dialog v-model="editing" :title="title" width="min(440px, calc(100vw - 32px))" append-to-body destroy-on-close>
      <el-form label-position="top" @submit.prevent="save">
        <el-form-item v-if="action !== 'move'" label="部门名称" required><el-input v-model="draft.name" aria-label="部门名称" maxlength="50" /></el-form-item>
        <DepartmentSelectField v-if="action !== 'edit'" v-model="draft.parentId" label="上级部门"
          :active="editing" :options="parentOptions" :required="action === 'move'"
          :placeholder="action === 'move' ? '请选择上级部门' : '顶级部门'" />
        <div class="page-toolbar-controls">
          <el-button @click="editing = false">取消</el-button>
          <el-button type="primary" native-type="submit" :disabled="!canSave">{{ action === 'move' ? '确认移动' : '保存部门' }}</el-button>
        </div>
      </el-form>
    </el-dialog>
  </aside>
</template>

<style scoped>
.organization-tree-panel {
  display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto auto minmax(0, 1fr);
  min-width: 0; min-height: 0; padding: 12px; border: 1px solid var(--admin-stroke);
  border-radius: var(--admin-card-radius); background: var(--surface);
}
.tree-heading { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 10px; }
.tree-heading h2 { margin: 0; font-size: 14px; }
.tree-heading > div { display: flex; gap: 4px; }
.tree-heading .el-button { width: 27px; height: 27px; padding: 0; margin: 0; border: 1px solid var(--admin-stroke); border-radius: 6px; background: var(--admin-panel-tint); }
.tree-heading .el-button:not(:disabled):hover { background: var(--surface-hover); color: var(--text); }
.all-members { display: flex; align-items: center; gap: 7px; width: 100%; min-height: 34px; padding: 7px 9px; border: 1px solid transparent; border-radius: 7px; background: var(--admin-panel-tint); font-size: 13px; color: var(--muted); margin: 10px 0 4px; text-align: left; }
.all-members.selected { border-color: transparent; background: var(--soft); color: var(--accent); font-weight: 600; }
.all-members span { flex: 1; }
.all-members small, .department-node small { padding: 1px 5px; border-radius: var(--radius-pill); background: var(--admin-header-surface); color: var(--muted); font-size: 11px; }
.tree-scroll { overflow: auto; overscroll-behavior-y: contain; }
.picker-tree { padding: 0 10px 6px; }
.picker-tree .tree-heading {
  margin: 0 -10px 10px; padding: 0 13px; height: 40px; color: var(--text);
  background: var(--admin-panel-tint); border-bottom: 1px solid var(--admin-stroke); border-radius: var(--admin-card-radius) var(--admin-card-radius) 0 0;
}
.picker-tree .all-members { margin-bottom: 2px; padding: 5px 7px; background: transparent; color: var(--text); }
.picker-tree .all-members.selected { background: var(--soft); border-color: transparent; color: var(--accent); }
.picker-tree .tree-scroll { max-height: none; }
@media (max-width: 780px) {
  .tree-scroll { max-height: min(13dvh, 120px); }
}
.organization-tree-panel :deep(.el-tree) { background: transparent; }
.organization-tree-panel :deep(.el-tree-node__content) { min-height: 32px; border-radius: 6px; font-size: 13px; }
.organization-tree-panel :deep(.el-tree-node__content:hover) { background: var(--admin-row-hover); }
.organization-tree-panel :deep(.el-tree-node.is-current > .el-tree-node__content) { color: var(--accent); background: var(--soft); }
.department-node { display: flex; align-items: center; gap: 6px; min-width: 0; width: 100%; padding-right: 8px; }.department-node > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.department-node svg { flex: none; color: var(--muted); }.department-node small { margin-left: auto; color: var(--muted); }
</style>
