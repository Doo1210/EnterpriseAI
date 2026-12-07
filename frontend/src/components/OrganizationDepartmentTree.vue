<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, ElTree } from 'element-plus'
import { Building2, FolderTree, Pencil, Plus, Search, UserRound, UsersRound } from 'lucide-vue-next'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { buildDepartmentTree, type OrganizationDepartment } from '@/stores/organizationAdminData'

const props = defineProps<{ selectedId?: string; includeMembers?: boolean; selectedMemberId?: string }>()
const emit = defineEmits<{ select: [id: string]; selectMember: [id: string] }>()
const keyword = ref('')
const organization = useOrganizationAdminStore()
type DepartmentNode = ReturnType<typeof buildDepartmentTree>[number]
interface TreeNode {
  id: string
  key: string
  name: string
  parentId?: string
  member?: boolean
  children?: TreeNode[]
}
const tree = computed(() => {
  const departments = buildDepartmentTree(organization.visibleDepartments)
  const membersByDepartment = new Map<string, TreeNode[]>()
  if (props.includeMembers) {
    const departmentIds = new Set(organization.visibleDepartments.map(item => item.id))
    for (const user of organization.visibleMembers) {
      const departmentId = user.departmentId && departmentIds.has(user.departmentId) ? user.departmentId : ''
      const members = membersByDepartment.get(departmentId) ?? []
      members.push({ id: user.id, key: `member:${user.id}`, name: user.name, member: true })
      membersByDepartment.set(departmentId, members)
    }
  }
  function toTreeNode(department: DepartmentNode): TreeNode {
    return { id: department.id, key: `department:${department.id}`, name: department.name, parentId: department.parentId,
      children: [...department.children.map(toTreeNode), ...(membersByDepartment.get(department.id) ?? [])] }
  }
  return [...departments.map(toTreeNode), ...(membersByDepartment.get('') ?? [])]
})
const counts = computed(() => {
  const result = new Map<string, number>()
  for (const member of organization.visibleMembers) if (member.departmentId) result.set(member.departmentId, (result.get(member.departmentId) ?? 0) + 1)
  return result
})
const selected = computed(() => organization.visibleDepartments.find(department => department.id === props.selectedId))
const members = computed(() => selected.value ? organization.visibleMembers.filter(member => member.departmentId === selected.value?.id) : [])
const leader = computed(() => members.value.find(member => member.id === selected.value?.leaderId))
const parent = computed(() => organization.visibleDepartments.find(department => department.id === selected.value?.parentId))
const editing = ref(false)
const editingId = ref('')
const draft = reactive({ name: '', parentId: '', leaderId: '' })
const parentOptions = computed(() => organization.departments.filter(department => {
  for (let candidate: OrganizationDepartment | undefined = department; candidate; ) {
    if (candidate.id === editingId.value) return false
    const parentId: string | undefined = candidate.parentId
    candidate = organization.departments.find(item => item.id === parentId)
  }
  return true
}))
const leaderOptions = computed(() => organization.visibleMembers.filter(member =>
  member.departmentId === editingId.value && member.status !== 'disabled'))

function selectNode(item: TreeNode) {
  if (item.member) emit('selectMember', item.id)
  else if (props.includeMembers) treeRef.value?.setCurrentKey(currentKey.value, false)
  else emit('select', item.id)
}

function edit(department?: OrganizationDepartment) {
  editingId.value = department?.id ?? ''
  Object.assign(draft, { name: department?.name ?? '', parentId: department ? department.parentId ?? '' : selected.value?.id ?? '', leaderId: department?.leaderId ?? '' })
  editing.value = true
}

function save() {
  if (!organization.saveDepartment(draft, editingId.value || undefined)) {
    ElMessage.warning('请检查部门名称、上级部门及负责人')
    return
  }
  if (!editingId.value) {
    const added = organization.departments.find(department => department.name === draft.name.trim())
    if (added) emit('select', added.id)
  }
  editing.value = false
  ElMessage.success(editingId.value ? '部门信息已更新' : '已新建部门')
}

const treeRef = ref<InstanceType<typeof ElTree>>()
const currentKey = computed(() => props.includeMembers && props.selectedMemberId ? `member:${props.selectedMemberId}`
  : props.selectedId ? `department:${props.selectedId}` : null)
watch([treeRef, keyword, tree], ([instance, value]) => instance?.filter(value), { flush: 'post' })
watch([treeRef, currentKey], ([instance, key]) => instance?.setCurrentKey(key))
</script>
<template>
  <aside class="organization-tree-panel" :aria-label="includeMembers ? '用户目录' : '部门目录'">
    <header v-if="!includeMembers" class="tree-heading"><h2>组织架构</h2><div v-if="organization.isAdmin"><el-button text :icon="Plus" aria-label="新增部门" title="新增部门" @click="edit()" /><el-button text :icon="Pencil" aria-label="编辑当前部门" title="编辑当前部门" :disabled="!selected" @click="edit(selected)" /></div></header>
    <el-input v-model="keyword" class="filter-field" :prefix-icon="Search" :aria-label="includeMembers ? '搜索部门或用户' : '搜索部门'" :placeholder="includeMembers ? '搜索部门或用户' : '搜索部门'" clearable />
    <button type="button" class="all-members" :class="{ selected: !currentKey }" :aria-pressed="!currentKey"
      @click="includeMembers ? emit('selectMember', '') : emit('select', '')">
      <UsersRound :size="16" /><span>全部用户</span><small>{{ organization.visibleMembers.length }}</small>
    </button>
    <div class="tree-scroll">
      <el-tree :data="tree" node-key="key" :props="{ label: 'name' }" :current-node-key="currentKey ?? undefined" :default-expanded-keys="tree.map(node => node.key)" :indent="16"
        :filter-node-method="(value, data) => String(data.name).toLocaleLowerCase().includes(value.trim().toLocaleLowerCase())" highlight-current :expand-on-click-node="includeMembers" @node-click="selectNode" ref="treeRef">
        <template #default="{ data }"><span class="department-node"><component :is="data.member ? UserRound : data.parentId ? FolderTree : Building2" :size="14" /><span :title="data.name">{{ data.name }}</span><small v-if="!data.member && counts.has(data.id)">{{ counts.get(data.id) }}</small></span></template>
      </el-tree>
    </div>
    <p v-if="selected && !includeMembers" class="tree-footnote">上级 · {{ parent?.name ?? '—' }}<br />负责人 · {{ leader?.name ?? '未指定' }}</p>
    <el-dialog v-if="!includeMembers" v-model="editing" :title="editingId ? '编辑部门' : '新建部门'" width="min(440px, calc(100vw - 32px))" append-to-body>
      <el-form label-position="top" @submit.prevent="save">
        <el-form-item label="部门名称" required><el-input v-model="draft.name" aria-label="部门名称" maxlength="50" /></el-form-item>
        <el-form-item label="上级部门">
          <el-select v-model="draft.parentId" aria-label="上级部门" placeholder="直属部门" clearable>
            <el-option v-for="item in parentOptions" :key="item.id" :value="item.id" :label="item.name" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="editingId" label="部门负责人">
          <el-select v-model="draft.leaderId" aria-label="部门负责人" placeholder="未指定" clearable>
            <el-option v-for="item in leaderOptions" :key="item.id" :value="item.id" :label="item.name" />
          </el-select>
        </el-form-item>
        <div class="page-toolbar-controls">
          <el-button @click="editing = false">取消</el-button>
          <el-button type="primary" native-type="submit" :disabled="!draft.name.trim()">保存部门</el-button>
        </div>
      </el-form>
    </el-dialog>
  </aside>
</template>

<style scoped>
.organization-tree-panel { min-width: 0; padding: 12px; border: 1px solid var(--admin-stroke); border-radius: var(--admin-card-radius); background: var(--surface); }
.tree-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
.tree-heading h2 { margin: 0; font-size: 14px; }
.tree-heading > div { display: flex; gap: 5px; }
.tree-heading .el-button { width: 28px; height: 28px; padding: 0; margin: 0; border: 1px solid var(--admin-stroke); border-radius: 6px; background: var(--admin-panel-tint); }
.tree-heading .el-button:not(:disabled):hover { background: var(--soft); color: var(--accent); }
.all-members { display: flex; align-items: center; gap: 7px; width: 100%; min-height: 34px; padding: 7px 9px; border: 1px solid transparent; border-radius: 7px; background: var(--admin-panel-tint); font-size: 13px; color: var(--muted); margin: 10px 0 4px; text-align: left; }
.all-members.selected { border-color: #d8e2fa; background: var(--soft); color: var(--accent); font-weight: 600; }
.all-members span { flex: 1; }
.all-members small, .department-node small { padding: 1px 5px; border-radius: var(--radius-pill); background: var(--admin-header-surface); color: var(--muted); font-size: 11px; }
.tree-scroll { max-height: min(58vh, 520px); overflow: auto; }
.organization-tree-panel :deep(.el-tree) { background: transparent; }
.organization-tree-panel :deep(.el-tree-node__content) { min-height: 32px; border-radius: 6px; font-size: 13px; }
.organization-tree-panel :deep(.el-tree-node__content:hover) { background: var(--admin-row-hover); }
.organization-tree-panel :deep(.el-tree-node.is-current > .el-tree-node__content) { color: var(--accent); background: var(--soft); }
.department-node { display: flex; align-items: center; gap: 6px; min-width: 0; width: 100%; padding-right: 8px; }.department-node > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.department-node svg { flex: none; color: var(--muted); }.department-node small { margin-left: auto; color: var(--muted); }
.tree-footnote { font-size: 11px; line-height: 1.8; color: var(--muted); padding: 7px 3px 0; border-top: 1px solid var(--line); margin: 10px 0 0; }
</style>
