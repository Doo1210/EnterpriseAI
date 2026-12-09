<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronDown, ChevronRight } from 'lucide-vue-next'
import { usePlatformStore, type User } from '@/stores/platform'
import {
  formatGrantMemberDetail, isMemberGrantScope, managedPermissionLevel,
  type GrantSubject, type ManagedResourcePermission, type MemberGrantPolicy, type MemberGrantScope,
} from '@/resourceGovernance'
import FilterTabs from './FilterTabs.vue'
import ResourceGrantPermissionSelect from './ResourceGrantPermissionSelect.vue'

type Identity = { subject: GrantSubject; id: string; groupId?: string }
type Choice = Pick<Identity, 'subject' | 'id'> & MemberGrantPolicy
interface Row extends Identity {
  name: string
  detail?: string
  depth: number
  expandable?: boolean
  disabled?: boolean
}

const props = defineProps<{
  existing: ReadonlyMap<string, string>; useOnly?: boolean; excludeId?: string
  memberPolicies?: boolean; allowEveryone?: boolean; memberIds?: readonly string[]
  editingScope?: { subject: MemberGrantScope; id: string; policy: MemberGrantPolicy; startIndividual?: boolean }
}>()
const emit = defineEmits<{ close: []; add: [choices: Choice[]] }>()
const platform = usePlatformStore()
const tabs = [{ value: 'organization', label: '组织树' }, { value: 'groups', label: '用户分组' }] as const
const tab = ref<'organization' | 'groups'>(props.editingScope?.subject === 'group' ? 'groups' : 'organization')
const search = ref('')
const collapsed = ref(new Set<string>())
const expandedGroups = ref(new Set<string>())
const individualScopes = ref(new Map<string, Identity>())
const pendingMembers = ref(new Set<string>())
const keyOf = (row: Identity) => row.groupId ? `group:${row.groupId}:member:${row.id}` : `${row.subject}:${row.id}`
const dialogTitle = computed(() => props.editingScope
  ? `调整成员权限 · ${platform.resourceAssignmentSubject({ ...props.editingScope, permission: 'use' }).name}`
  : '新增授权')
const searchLabel = computed(() => props.editingScope ? '搜索成员' : tab.value === 'organization' ? '搜索部门或成员' : '搜索分组或成员')
const choices = ref(new Map<string, Choice>(props.editingScope
  ? [[keyOf(props.editingScope), { subject: props.editingScope.subject, id: props.editingScope.id,
    permissions: [...props.editingScope.policy.permissions],
    members: props.editingScope.policy.members?.map(member => ({ id: member.id, permissions: [...member.permissions] })),
  }]] : []))
const active = computed(() => platform.users.filter(user => user.status !== 'disabled' && user.id !== props.excludeId
  && (!props.memberIds || props.memberIds.includes(user.id))))
const normalized = computed(() => search.value.trim().toLocaleLowerCase())
const permitted = computed(() => choices.value.size > 0 && [...choices.value.values()].every(choice =>
  choice.permissions.length > 0 || choice.members?.some(member => member.permissions.length > 0)))

const groupUsers = (id: string, users: User[]) => {
  const ids = platform.organizationGroups.find(group => group.id === id)?.memberIds ?? []
  return users.filter(user => ids.includes(user.id))
}

const rows = computed<Row[]>(() => {
  const query = normalized.value
  const match = (text: string) => text.toLocaleLowerCase().includes(query)
  const departments = platform.organizationDepartments
  const organizationName = (user: User) => departments.find(department => department.id === user.departmentId)?.name
    ?? (user.department || '未分配组织')
  const matchesPerson = (user: User) => match(`${user.name} ${user.loginName ?? user.id} ${user.email ?? ''} ${organizationName(user)}`)
  if (props.editingScope) {
    const scope = props.editingScope
    return membersOf(scope).filter(matchesPerson).map(user => ({
      ...memberIdentity(scope, user.id), name: user.name, detail: formatGrantMemberDetail(user), depth: 0,
    }))
  }
  if (tab.value === 'groups') {
    return platform.organizationGroups.flatMap(group => {
      const people = groupUsers(group.id, platform.users)
      const groupMatches = match(group.name + ' ' + group.description)
      const visiblePeople = groupMatches ? people : people.filter(matchesPerson)
      if (!groupMatches && !visiblePeople.length) return []
      const unavailable = !group.enabled
      const groupRow: Row = { subject: 'group', id: group.id, name: group.name, depth: 0,
        detail: group.enabled ? `${people.length} 人` : '已停用', expandable: visiblePeople.length > 0, disabled: unavailable }
      if (!expandedGroups.value.has(group.id)) return [groupRow]
      return [groupRow, ...visiblePeople.map((user): Row => ({
        subject: 'member', id: user.id, groupId: group.id, name: user.name, detail: formatGrantMemberDetail(user), depth: 1,
        disabled: unavailable || user.status === 'disabled' || user.id === props.excludeId,
      }))]
    })
  }
  const departmentIds = new Set(departments.map(department => department.id))
  const personRow = (user: User, depth: number): Row => ({
    subject: 'member', id: user.id, name: user.name, detail: formatGrantMemberDetail(user), depth,
  })
  function branch(parentId: string | undefined, depth: number, parentMatches: boolean): Row[] {
    return departments.filter(department => (department.parentId || undefined) === parentId).flatMap(department => {
      const ownMatch = parentMatches || match(department.name)
      const children = branch(department.id, depth + 1, ownMatch)
      const people = active.value.filter(user => user.departmentId === department.id && (ownMatch || matchesPerson(user)))
      if (props.memberIds && !people.length && !children.length) return []
      if (!ownMatch && !people.length && !children.length) return []
      const row: Row = {
        subject: 'department', id: department.id, name: department.name, depth,
        expandable: !!(children.length || people.length), disabled: !!props.memberIds,
      }
      return query || !collapsed.value.has(department.id) ? [row, ...children, ...people.map(user => personRow(user, depth + 1))] : [row]
    })
  }
  return [
    ...(props.allowEveryone && match('全员 全部启用账号') ? [{ subject: 'everyone' as const, id: '*', name: '全员', detail: '全部启用账号', depth: 0 }] : []),
    ...branch(undefined, 0, false),
    ...active.value.filter(user => (!user.departmentId || !departmentIds.has(user.departmentId)) && matchesPerson(user)).map(user => personRow(user, 0)),
  ]
})

function toggle(row: Row) {
  const set = row.subject === 'group' ? expandedGroups.value : collapsed.value
  if (set.has(row.id)) set.delete(row.id)
  else set.add(row.id)
}

const expanded = (row: Row) => row.subject === 'group' ? expandedGroups.value.has(row.id) : !collapsed.value.has(row.id)

function changeTab(value: typeof tab.value) {
  tab.value = value
  search.value = ''
}

const signature = managedPermissionLevel
const departmentOf = (row: Identity) => row.subject === 'department' ? row.id
  : active.value.find(user => user.id === row.id)?.departmentId

function contains(scope: Identity, row: Identity) {
  if (scope.subject === 'group') return scope.id === (row.subject === 'group' ? row.id : row.groupId)
  return scope.subject === 'department' && row.subject !== 'group' && !row.groupId
    && platform.departmentContains(scope.id, departmentOf(row))
}

function membersOf(row: Identity) {
  if (row.subject === 'group') return groupUsers(row.id, active.value)
  if (row.subject === 'department') return active.value.filter(user => platform.departmentContains(row.id, user.departmentId))
  return active.value.filter(user => user.id === row.id)
}

function memberIdentity(scope: Identity, id: string): Identity {
  return { subject: 'member', id, groupId: scope.subject === 'group' ? scope.id : scope.groupId }
}

function covering(row: Identity) {
  return props.memberPolicies ? [...choices.value.values()].find(choice => contains(choice, row)) : undefined
}

const pendingKey = (scope: Identity, id: string) => `${keyOf(scope)}:member:${id}`

function coveredPermissions(choice: Choice, id: string) {
  return choice.members?.find(member => member.id === id)?.permissions ?? choice.permissions
}

function permissionsFor(row: Identity) {
  const scope = covering(row)
  if (!scope) return choices.value.get(keyOf(row))?.permissions ?? []
  if (row.subject === 'member') return coveredPermissions(scope, row.id)
  const member = membersOf(row)[0]
  return member ? coveredPermissions(scope, member.id) : scope.permissions
}

function mixed(row: Identity) {
  const scope = isMemberGrantScope(row.subject) && covering(row)
  if (!scope) return false
  const first = signature(permissionsFor(row))
  return (!first && individualScopes.value.has(keyOf(row)))
    || membersOf(row).some(member => signature(coveredPermissions(scope, member.id)) !== first)
}

const underIndividualScope = (row: Identity) => [...individualScopes.value.values()].some(scope => contains(scope, row))

function memberSelected(scope: Choice, row: Identity) {
  return !!coveredPermissions(scope, row.id).length || pendingMembers.value.has(pendingKey(scope, row.id))
    || (!underIndividualScope(row) && !scope.members?.some(member => member.id === row.id))
}

function selected(row: Row) {
  if (row.disabled) return false
  if (choices.value.has(keyOf(row))) return true
  const scope = covering(row)
  if (!scope) return false
  if (row.subject === 'member') return memberSelected(scope, row)
  if (underIndividualScope(row)) return mixed(row) || !!permissionsFor(row).length
    || membersOf(row).some(member => pendingMembers.value.has(pendingKey(scope, member.id)))
  return !scope.members?.length || mixed(row) || !!permissionsFor(row).length
}

const pickerRows = computed(() => rows.value.map(row => {
  const showPermissions = selected(row)
  const scope = isMemberGrantScope(row.subject) && covering(row)
  if (!scope || row.disabled) return { row, showPermissions, checked: showPermissions, partial: false }
  const members = membersOf(row)
  if (!members.length) return { row, showPermissions, checked: showPermissions, partial: false }
  const count = members.filter(member => memberSelected(scope, memberIdentity(row, member.id))).length
  return { row, showPermissions, checked: count === members.length, partial: count > 0 && count < members.length }
}))
const selectedCountLabel = computed(() => {
  const scope = props.editingScope
  if (!scope) return `已选 ${choices.value.size} 个对象`
  const choice = choices.value.get(keyOf(scope))
  const count = choice ? membersOf(scope).filter(member => memberSelected(choice, memberIdentity(scope, member.id))).length : 0
  return `已选 ${count} 位成员`
})

function applyToMembers(scope: Choice, ids: string[], permissions: ManagedResourcePermission[], exclude = false) {
  const overrides = new Map(scope.members?.map(member => [member.id, member.permissions]))
  for (const id of ids) {
    if (!exclude && signature(permissions) === signature(scope.permissions)) overrides.delete(id)
    else overrides.set(id, permissions)
  }
  scope.members = [...overrides].map(([id, rights]) => ({ id, permissions: rights }))
}

function choose(row: Row, checked: boolean) {
  const key = keyOf(row)
  const scope = covering(row)
  if (scope && (keyOf(scope) !== key || checked)) {
    const members = membersOf(row).map(member => memberIdentity(row, member.id))
    if (checked) {
      const unchecked = members.filter(member => !memberSelected(scope, member))
      const inherit = unchecked.filter(member => scope.permissions.length && !underIndividualScope(member)).map(member => member.id)
      const pending = unchecked.filter(member => !inherit.includes(member.id)).map(member => member.id)
      applyToMembers(scope, inherit, scope.permissions)
      applyToMembers(scope, pending, [])
      setPending(scope, pending, true)
    } else {
      if (isMemberGrantScope(row.subject)) clearIndividualBranch(row)
      const ids = members.map(member => member.id)
      setPending(scope, ids, false)
      applyToMembers(scope, ids, [], true)
    }
    return
  }
  if (isMemberGrantScope(row.subject)) clearIndividualBranch(row)
  if (!checked) {
    choices.value.delete(key)
    return
  }
  if (props.memberPolicies && row.subject === 'department') {
    for (const [current, choice] of choices.value) {
      if (!contains(row, choice)) continue
      setPending(choice, membersOf(choice).map(member => member.id), false)
      choices.value.delete(current)
    }
  }
  choices.value.set(key, { subject: row.subject, id: row.id, permissions: [] })
}

function setPermissions(row: Row, permissions: ManagedResourcePermission[]) {
  if (isMemberGrantScope(row.subject)) clearIndividualBranch(row)
  const explicit = choices.value.get(keyOf(row))
  if (explicit) {
    explicit.permissions = permissions
    explicit.members = undefined
    return
  }
  const scope = covering(row)
  if (!scope) return
  const isIndividual = underIndividualScope(row)
  if (row.subject === 'member') setPending(scope, [row.id], !permissions.length && isIndividual)
  applyToMembers(scope, membersOf(row).map(member => member.id), permissions, !permissions.length && !isIndividual)
}

function setPending(scope: Identity, ids: string[], pending: boolean) {
  for (const id of ids) {
    const key = pendingKey(scope, id)
    if (pending) pendingMembers.value.add(key)
    else pendingMembers.value.delete(key)
  }
}

function clearIndividualBranch(row: Identity) {
  for (const [key, scope] of individualScopes.value) {
    if (contains(row, scope)) individualScopes.value.delete(key)
  }
  setPending(covering(row) ?? row, membersOf(row).map(member => member.id), false)
}

function selectIndividual(row: Identity) {
  const scope = covering(row)
  if (!scope) return
  const ids = membersOf(row).map(member => member.id)
  clearIndividualBranch(row)
  if (keyOf(scope) === keyOf(row)) {
    scope.permissions = []
    scope.members = undefined
  } else applyToMembers(scope, ids, [])
  individualScopes.value.set(keyOf(row), row)
  setPending(scope, ids, true)
}

if (props.editingScope?.startIndividual) selectIndividual(props.editingScope)
else if (props.editingScope && !props.editingScope.policy.permissions.length) {
  individualScopes.value.set(keyOf(props.editingScope), props.editingScope)
}
</script>

<template>
  <el-dialog :model-value="true" :title="dialogTitle" width="min(640px, calc(100vw - 24px))"
    class="organization-dialog resource-grant-picker" append-to-body align-center :close-on-click-modal="false"
    @update:model-value="(value: boolean) => { if (!value) emit('close') }">
    <FilterTabs v-if="!editingScope && !memberIds" :model-value="tab" label="新增授权对象类型" :options="tabs" @update:model-value="changeTab" />
    <el-input v-model="search" class="picker-search" clearable :aria-label="searchLabel" :placeholder="searchLabel" />
    <div class="picker-list" tabindex="0" aria-label="授权对象">
      <div class="picker-row picker-head"><span>{{ editingScope ? '成员' : '授权对象' }}</span><span>勾选</span><span>权限等级</span></div>
      <div v-for="{ row, showPermissions, checked, partial } in pickerRows" :key="keyOf(row)" class="picker-row"
        :class="{ selected: checked || partial }" :data-group-id="row.groupId ?? (row.subject === 'group' ? row.id : undefined)">
        <div class="picker-identity" :style="{ '--picker-depth': Math.min(row.depth, 4) }">
          <button v-if="row.expandable && (row.subject === 'group' || !normalized)" type="button" class="tree-toggle"
            :aria-label="(expanded(row) ? '收起 ' : '展开 ') + row.name"
            :aria-expanded="expanded(row)" @click="toggle(row)">
            <component :is="expanded(row) ? ChevronDown : ChevronRight" :size="14" aria-hidden="true" />
          </button>
          <span v-else-if="!editingScope" class="tree-spacer" />
          <div class="picker-name"><strong>{{ row.name }}</strong><small v-if="row.detail">{{ row.detail }}</small></div>
        </div>
        <input class="picker-check" type="checkbox" :checked="checked" :indeterminate.prop="partial"
          :disabled="row.disabled || ((!!row.groupId || existing.has(keyOf(row))) && !covering(row))"
          :aria-label="`选中 ${row.name}`" @change="choose(row, ($event.target as HTMLInputElement).checked)" />
        <ResourceGrantPermissionSelect v-if="showPermissions" :model-value="mixed(row) ? [] : permissionsFor(row)" :mixed="mixed(row)"
          :label="`${row.name}的权限`" :use-only="useOnly"
          :allow-individual="memberPolicies && isMemberGrantScope(row.subject)" @individual="selectIndividual(row)" @update:model-value="setPermissions(row, $event)" />
        <small v-else-if="existing.has(keyOf(row))" class="muted">{{ existing.get(keyOf(row)) }}</small>
        <span v-else />
      </div>
      <el-empty v-if="!rows.length" description="没有匹配的授权对象" :image-size="58" />
    </div>
    <template #footer>
      <div class="picker-footer">
        <span class="muted" aria-live="polite">{{ selectedCountLabel }}</span>
        <small v-if="pendingMembers.size" class="muted">权限留空的成员不会获得本次授权。</small>
        <div class="organization-dialog-actions">
          <el-button @click="emit('close')">取消</el-button>
          <el-button type="primary" :disabled="!permitted" @click="emit('add', [...choices.values()])">{{ editingScope ? '保留调整' : '加入待保存' }}</el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.picker-search { margin-block: 10px; }
.picker-list { max-height: min(350px, 48dvh); overflow: auto; border: 1px solid var(--line); border-radius: 8px; }
.picker-row { display: grid; grid-template-columns: minmax(0, 1fr) 34px clamp(108px, 29%, 164px); align-items: center;
  gap: 5px; min-height: 39px; padding: 4px 8px; border-bottom: 1px solid var(--line); font-size: 13px; }
.picker-row:last-child { border-bottom: 0; }
.picker-head { position: sticky; top: 0; z-index: 1; min-height: 32px; background: var(--surface-muted); color: var(--muted); font-size: 12px; }
.picker-row.selected { background: var(--soft); }
.picker-check { justify-self: center; width: 16px; height: 16px; margin: 4px; accent-color: var(--accent); cursor: pointer; }
.picker-check:disabled { cursor: default; }
.picker-row small { font-size: 12px; }
.picker-identity { display: flex; align-items: center; min-width: 0; gap: 4px; padding-inline-start: calc(var(--picker-depth) * clamp(5px, 1.8vw, 12px)); }
.picker-name { min-width: 0; overflow-wrap: anywhere; }
.picker-name small { display: block; color: var(--muted); }
.picker-name strong { font-weight: 600; }
.tree-toggle, .tree-spacer { display: grid; place-items: center; flex: 0 0 20px; width: 20px; height: 24px; }
.tree-toggle { padding: 0; border: 0; border-radius: 4px; background: transparent; color: var(--muted); }
.tree-toggle:hover { background: var(--surface-hover); }
.picker-footer { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
</style>
