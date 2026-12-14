<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, ElTree, ElTreeSelect } from 'element-plus'
import { Building2, FolderInput, FolderTree, Pencil, Plus, Search, Trash2, UsersRound } from 'lucide-vue-next'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { buildDepartmentTree, type OrganizationDepartment } from '@/stores/organizationAdminData'

const props = defineProps<{ selectedId?: string }>()
const emit = defineEmits<{ select: [id: string] }>()
const keyword = ref('')
const organization = useOrganizationAdminStore()
const tree = computed(() => buildDepartmentTree(organization.visibleDepartments))
const counts = computed(() => {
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
const draft = reactive({ name: '', parentId: '', leaderId: '' })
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
const leaderOptions = computed(() => organization.visibleMembers.filter(member =>
  member.departmentId === target.value?.id && member.status !== 'disabled'))

function openDialog(mode: DepartmentAction) {
  if (mode === 'move' && !isMovable.value) return
  const department = mode === 'create' ? undefined : selected.value
  if (mode !== 'create' && !department) return
  action.value = mode
  target.value = department
  Object.assign(draft, { name: department?.name ?? '', parentId: department ? department.parentId ?? '' : selected.value?.id ?? 'department-hq', leaderId: department?.leaderId ?? '' })
  editing.value = true
}

async function save() {
  if (!canSave.value) return
  const department = target.value
  const moving = action.value === 'move'
  const fields = moving && department ? { ...department, parentId: draft.parentId } : draft
  if (!organization.saveDepartment(fields, department?.id)) {
    ElMessage.warning(moving ? '无法移动部门，请检查所选上级部门和操作权限' : '请检查部门名称、上级部门及负责人')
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
    const added = organization.departments.find(department => department.name === draft.name.trim())
    keyword.value = ''
    if (added) emit('select', added.id)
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
      type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消',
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
  <aside class="organization-tree-panel" aria-label="部门目录">
    <header class="tree-heading">
      <h2>组织架构</h2>
      <div v-if="organization.canManageUsers">
        <el-button text :icon="Plus" aria-label="新增部门" title="新增部门" @click="openDialog('create')" />
        <el-button text :icon="Pencil" aria-label="编辑当前部门" title="编辑当前部门" :disabled="!selected" @click="openDialog('edit')" />
        <el-button text :icon="FolderInput" aria-label="移动部门" title="移动部门" :disabled="!isMovable" @click="openDialog('move')" />
        <el-button text :icon="Trash2" aria-label="删除当前部门" title="删除当前部门" :disabled="!isMovable" @click="removeDepartment" />
      </div>
    </header>
    <el-input v-model="keyword" class="filter-field" :prefix-icon="Search" aria-label="搜索部门" placeholder="搜索部门" clearable />
    <button type="button" class="all-members" :class="{ selected: !currentKey }" :aria-pressed="!currentKey" @click="emit('select', '')">
      <UsersRound :size="16" /><span>全部用户</span><small>{{ organization.visibleMembers.length }}</small>
    </button>
    <div ref="treeScroll" class="tree-scroll">
      <el-tree :data="tree" node-key="id" :props="{ label: 'name' }" :current-node-key="currentKey ?? undefined" :default-expanded-keys="tree.map(node => node.id)" :indent="16"
        :filter-node-method="(value, data) => String(data.name).toLocaleLowerCase().includes(value.trim().toLocaleLowerCase())" highlight-current :expand-on-click-node="false" @node-click="node => emit('select', node.id)" ref="treeRef">
        <template #default="{ data }"><span class="department-node"><component :is="data.parentId ? FolderTree : Building2" :size="14" /><span :title="data.name">{{ data.name }}</span><small v-if="counts.has(data.id)">{{ counts.get(data.id) }}</small></span></template>
      </el-tree>
    </div>
    <el-dialog v-model="editing" :title="title" width="min(440px, calc(100vw - 32px))" append-to-body destroy-on-close>
      <el-form label-position="top" @submit.prevent="save">
        <el-form-item v-if="action !== 'move'" label="部门名称" required><el-input v-model="draft.name" aria-label="部门名称" maxlength="50" /></el-form-item>
        <el-form-item v-if="action !== 'edit'" label="上级部门" :required="action === 'move'">
          <ElTreeSelect v-model="draft.parentId" :data="parentOptions" node-key="id" :props="{ label: 'name' }" check-strictly filterable
            :render-after-expand="false" :default-expanded-keys="parentOptions.map(node => node.id)" :clearable="action === 'create'"
            aria-label="上级部门" :placeholder="action === 'move' ? '请选择上级部门' : '顶级部门'" />
        </el-form-item>
        <el-form-item v-if="action === 'edit'" label="部门负责人">
          <el-select v-model="draft.leaderId" aria-label="部门负责人" placeholder="未指定" clearable>
            <el-option v-for="item in leaderOptions" :key="item.id" :value="item.id" :label="item.name" />
          </el-select>
        </el-form-item>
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
.tree-heading .el-button:not(:disabled):hover { background: var(--soft); color: var(--accent); }
.all-members { display: flex; align-items: center; gap: 7px; width: 100%; min-height: 34px; padding: 7px 9px; border: 1px solid transparent; border-radius: 7px; background: var(--admin-panel-tint); font-size: 13px; color: var(--muted); margin: 10px 0 4px; text-align: left; }
.all-members.selected { border-color: #d8e2fa; background: var(--soft); color: var(--accent); font-weight: 600; }
.all-members span { flex: 1; }
.all-members small, .department-node small { padding: 1px 5px; border-radius: var(--radius-pill); background: var(--admin-header-surface); color: var(--muted); font-size: 11px; }
.tree-scroll { overflow: auto; overscroll-behavior-y: contain; }
@media (max-width: 780px) {
  .tree-scroll { max-height: min(13dvh, 120px); }
}
.organization-tree-panel :deep(.el-tree) { background: transparent; }
.organization-tree-panel :deep(.el-tree-node__content) { min-height: 32px; border-radius: 6px; font-size: 13px; }
.organization-tree-panel :deep(.el-tree-node__content:hover) { background: var(--admin-row-hover); }
.organization-tree-panel :deep(.el-tree-node.is-current > .el-tree-node__content) { color: var(--accent); background: var(--soft); }
.department-node { display: flex; align-items: center; gap: 6px; min-width: 0; width: 100%; padding-right: 8px; }.department-node > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.department-node svg { flex: none; color: var(--muted); }.department-node small { margin-left: auto; color: var(--muted); }
</style>
