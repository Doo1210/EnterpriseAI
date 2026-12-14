<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronDown, ChevronRight, Search } from 'lucide-vue-next'
import { matchesMember, scopeKey, type GrantDirectory, type GrantScope, type GrantSelection } from '@/grantMembers'
import FilterTabs from './FilterTabs.vue'
import DepartmentPathTooltip from './DepartmentPathTooltip.vue'

const props = defineProps<{
  directory: GrantDirectory
  existing: ReadonlySet<string>
  pending: ReadonlySet<string>
  removed: ReadonlySet<string>
  ownerId?: string
  workspace?: boolean
  organizationOnly?: boolean
  allowEveryone: boolean
  membersOnly: boolean
}>()
const emit = defineEmits<{ choose: [selection: GrantSelection] }>()
const tabs = [{ value: 'org', label: '组织树' }, { value: 'groups', label: '用户分组' }] as const
const tab = ref<'org' | 'groups'>('org')
const query = ref('')
const term = computed(() => query.value.trim().toLocaleLowerCase())
const collapsed = ref(new Set<string>())
const list = ref<HTMLElement>()
watch(tab, () => { query.value = '' })
watch([term, tab], () => { if (list.value) list.value.scrollTop = 0 })

interface Node {
  key: string; depth: number; name: string; detail?: string; status?: string
  groupId?: string; departmentPath?: string
  scope?: GrantScope; ids: string[]; checked: boolean; partial?: boolean; open?: boolean
}
const rows = computed(() => {
  const { directory, ownerId, pending, existing } = props
  const existingLabel = props.workspace ? '已加入' : '已授权'
  const out: Node[] = []
  const matching = new Set(directory.people.filter(person => matchesMember(person, term.value)).map(person => person.id))
  const eligible = (id: string) => id !== ownerId && directory.byId.get(id)?.user.status !== 'disabled' && !existing.has(id)
  function addPerson(id: string, depth: number, group?: string, disabled = false) {
    const person = directory.byId.get(id)
    if (!person) return
    const status = person.user.status === 'disabled' ? '停用' : id === ownerId ? (props.workspace ? '创建者' : '归属人')
      : props.removed.has(id) ? (props.workspace ? '待移除' : '待撤回')
      : existing.has(id) ? existingLabel : disabled ? '分组停用' : undefined
    out.push({ key: (group || 'org') + ':member:' + id, depth, name: person.name, groupId: group,
      detail: group ? person.login + ' · ' + person.department : person.login,
      departmentPath: group ? person.path : undefined,
      status, ids: status ? [] : [id], checked: !status && pending.has(id) })
  }
  function addScope(scope: GrantScope, name: string, depth: number, disabled = false) {
    const key = scopeKey(scope)
    const groupMatch = scope.subject === 'group' && name.toLocaleLowerCase().includes(term.value)
    const members = (directory.scopes.get(key) ?? []).filter(id => groupMatch || matching.has(id))
    if (!members.length && (props.membersOnly || (term.value && !name.toLocaleLowerCase().includes(term.value)))) return
    const ids = disabled || props.membersOnly ? [] : members.filter(eligible)
    const selected = ids.filter(id => pending.has(id)).length
    const open = scope.subject === 'everyone' || !members.length ? undefined : !!term.value || !collapsed.value.has(key)
    const status = disabled ? '已停用' : !members.length ? '暂无成员' : !ids.length && !props.membersOnly
      ? members.every(id => existing.has(id)) ? existingLabel : '无可选成员' : undefined
    out.push({ key, name, depth, detail: String(members.length), scope, ids, status, open,
      checked: !!ids.length && selected === ids.length, partial: selected > 0 && selected < ids.length })
    return { open, members }
  }
  if (tab.value === 'groups' && !props.membersOnly) {
    for (const group of directory.groups) {
      const result = addScope({ subject: 'group', id: group.id }, group.name, 0, !group.enabled)
      if (result?.open) for (const id of result.members) addPerson(id, 1, group.id, !group.enabled)
    }
  } else {
    if (props.allowEveryone && !term.value) addScope({ subject: 'everyone', id: '*' }, '全员', 0)
    let hiddenBelow = Infinity
    for (const row of directory.rows) {
      if (row.depth > hiddenBelow) continue
      hiddenBelow = Infinity
      if (row.subject === 'member') {
        if (matching.has(row.id)) addPerson(row.id, row.depth)
      } else {
        const branch = addScope({ subject: 'department', id: row.id }, row.name, row.depth)
        if (!branch?.open) hiddenBelow = row.depth
      }
    }
  }
  return out
})

function toggle(key: string) {
  if (collapsed.value.has(key)) collapsed.value.delete(key)
  else collapsed.value.add(key)
}
function choose(row: Node, checked: boolean) {
  if (!row.ids.length) return
  // 分组仅用来选人。整组选取、筛选后选取和逐人选取都保留相同的来源。
  const groupId = row.scope?.subject === 'group' ? row.scope.id : row.groupId
  emit('choose', { ids: row.ids, checked, groupId: props.workspace ? undefined : groupId,
    scope: props.workspace || term.value || groupId ? undefined : row.scope })
}
</script>

<template>
  <aside class="grant-picker" :aria-label="organizationOnly ? '选择组员' : workspace ? '新增成员' : '新增授权'">
    <strong v-if="organizationOnly">组织树</strong>
    <FilterTabs v-else-if="!membersOnly" v-model="tab" :options="tabs" :label="workspace ? '新增成员来源' : '新增授权对象类型'" />
    <el-input v-model="query" :prefix-icon="Search" :aria-label="organizationOnly ? '搜索组织成员' : workspace ? '搜索新增成员' : '搜索新增授权用户'"
      :placeholder="tab === 'groups' ? '搜索分组或成员' : organizationOnly ? '搜索姓名、用户名或部门' : '搜索组织成员'" clearable />
    <small v-if="!workspace && tab === 'groups'" class="muted">可整组或逐人勾选。保存后增减组员不影响已有授权。</small>
    <div ref="list" class="grant-tree" role="group" :aria-label="tab === 'groups' ? '用户分组列表' : '组织树列表'">
      <div v-for="row in rows" :key="row.key" class="grant-node" :class="{ picked: row.checked, branch: row.scope }"
        :style="{ '--depth': Math.min(row.depth, 7) }">
        <button v-if="row.open !== undefined" type="button" class="tree-arrow" :aria-expanded="row.open"
          :disabled="!!term" :aria-label="(row.open ? '收起' : '展开') + row.name" @click="toggle(row.key)">
          <component :is="row.open ? ChevronDown : ChevronRight" :size="15" />
        </button>
        <span v-else class="tree-arrow" />
        <label>
          <span class="tree-name">
            <span>{{ row.name }}</span>
            <DepartmentPathTooltip v-if="row.departmentPath" :path="row.departmentPath">
              <small>{{ row.detail }}</small>
            </DepartmentPathTooltip>
            <small v-else>{{ row.detail }}</small>
          </span>
          <small v-if="row.status" class="tree-status">{{ row.status }}</small>
          <input v-else-if="row.ids.length" type="checkbox" :checked="row.checked" :indeterminate.prop="row.partial"
            :aria-label="'选中 ' + row.name" @change="choose(row, ($event.target as HTMLInputElement).checked)" />
        </label>
      </div>
      <p v-if="!rows.length" class="muted">没有匹配的{{ tab === 'groups' ? '分组或成员' : '成员' }}</p>
    </div>
  </aside>
</template>

<style scoped>
.grant-picker { display: flex; flex-direction: column; gap: 8px; min-width: 0; min-height: 0;
  border-inline-end: 1px solid var(--line); padding-inline-end: 14px; }
.grant-picker :deep(.page-segments) { flex: none; width: 100%; padding: 0; gap: 18px; border-radius: 0;
  border-bottom: 1px solid var(--line); background: transparent; }
.grant-picker :deep(.page-segment) { font-size: 14px; border: 0; padding: 4px 2px 7px; border-radius: 0; }
.grant-picker :deep(.page-segment:has(input:checked)) { color: var(--accent); box-shadow: inset 0 -2px var(--accent); }
.grant-tree { min-height: 0; overflow: auto; overscroll-behavior: contain; }
.grant-tree p { text-align: center; padding: 14px 0; }
.grant-node { --indent: clamp(14px, 1.6vw, 20px); display: flex; align-items: center; min-height: 31px;
  padding: 1px 5px 1px min(calc(var(--depth) * var(--indent)), 38%); border-radius: 5px; font-size: 13px; }
.grant-node:has(input):hover { background: var(--surface-muted); }
.grant-node.picked { background: var(--soft); }
.tree-arrow { flex: 0 0 24px; display: grid; place-items: center; height: 26px; padding: 0; color: var(--muted);
  background: transparent; border: 0; border-radius: 4px; }
button.tree-arrow:enabled { cursor: pointer; }
button.tree-arrow:enabled:hover { color: var(--accent); background: var(--surface-muted); }
.grant-node label { flex: 1; min-width: 0; min-height: 29px; display: flex; align-items: center; gap: 6px; justify-content: space-between; }
.grant-node label:has(input) { cursor: pointer; }
.tree-name { display: flex; align-items: baseline; flex-wrap: wrap; min-width: 0; column-gap: 7px; overflow-wrap: anywhere; }
.branch .tree-name > span { font-weight: 600; }
.grant-node small { font-size: 12px; color: var(--muted); }
.tree-status { white-space: nowrap; }
@container authorization (max-width: 630px) {
  .grant-picker { border: 0; border-bottom: 1px solid var(--line); padding: 0 0 7px; gap: 5px; }
}
</style>
