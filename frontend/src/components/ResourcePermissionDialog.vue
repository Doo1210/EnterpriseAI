<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElDialog, ElDrawer, ElInputNumber, ElMessage, ElMessageBox, ElSwitch, ElTabPane, ElTabs } from 'element-plus'
import { ChevronDown, ChevronRight } from 'lucide-vue-next'
import { isConversationModel, isPortalModel } from '@/modelConfiguration'
import {
  isMemberGrantScope, managedPermissionLabels, managedPermissionLevel, memberGrantPermissions, memberGrantPolicy,
  type GrantSubject, type ManagedResourcePermission, type MemberGrantPolicy,
  type MemberGrantScope, type ResourceGrant,
} from '@/resourceGovernance'
import { usePlatformStore } from '@/stores/platform'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import AdminResourceGrantSummary from './AdminResourceGrantSummary.vue'
import ResourceGrantPicker from './ResourceGrantPicker.vue'
import ResourceGrantPermissionSelect from './ResourceGrantPermissionSelect.vue'

const props = defineProps<{ resourceId: string; open: boolean; via: 'portal' | 'admin' }>()
const emit = defineEmits<{ 'update:open': [value: boolean]; saved: [] }>()
const platform = usePlatformStore()
const tab = ref<'organization' | 'groups'>('organization')
const showPicker = ref(false)
type Recipient = Pick<ResourceGrant, 'subject' | 'id'>
type Choice = Recipient & MemberGrantPolicy
const editingScope = ref<{ subject: MemberGrantScope; id: string; policy: MemberGrantPolicy; startIndividual?: boolean }>()
const grantKey = ({ subject, id }: Recipient) => `${subject}:${id}`
const search = ref('')
const draft = ref<ResourceGrant[]>([])
const snapshot = ref('')
const revision = ref('')
const editorIds = computed(() => platform.resourceEditorIds(props.resourceId))
const selectedGrantKeys = ref<string[]>([])
const dirty = computed(() => props.open && JSON.stringify(draft.value) !== snapshot.value)
const { beforeClose, confirmDiscard } = useUnsavedChanges(dirty)
const collapsed = ref<string[]>([])
const target = computed(() => platform.sharingTarget(props.resourceId))
const personalModel = computed(() => target.value?.kind === 'model' && target.value.item.scope !== 'organization')
const readOnlyModel = computed(() => target.value?.kind === 'model' && (personalModel.value || !isPortalModel(target.value.item)))
const showGrantSummary = computed(() => props.open && props.via === 'admin' && !!target.value
  && ['assistant', 'skill', 'model', 'extension'].includes(target.value.kind))
const isExtension = computed(() => target.value?.kind === 'extension')
const extensionUsesDefaults = computed(() => target.value?.kind === 'extension' && target.value.item.grants === undefined)
const isAssistant = computed(() => target.value?.kind === 'assistant')
const isSkill = computed(() => target.value?.kind === 'skill')
const managedSharing = computed(() => isAssistant.value || isSkill.value)
const useOnly = computed(() => target.value?.kind === 'assistant')
const canDistributeEditors = computed(() => platform.canDistributeEditors(props.resourceId, props.via))
const canManageSharing = computed(() => props.via === 'admin' ? platform.canDistributeResource(props.resourceId) : canDistributeEditors.value)
const isOrganization = computed(() => (target.value?.kind === 'assistant' || target.value?.kind === 'skill')
  && target.value.item.scope === 'organization')
const canShareWithEveryone = computed(() => !!target.value && !managedSharing.value)
const canAssignToSelf = computed(() => !!target.value && !managedSharing.value)
const skillImpact = computed(() => isSkill.value && props.open && canManageSharing.value && dirty.value
  ? platform.skillGrantImpact(props.resourceId, draft.value) : [])
const lastChange = computed(() => platform.organizationChanges.find(item => item.targetId === props.resourceId && /权限|授权/.test(item.action)))
const canSaveManaged = computed(() => canManageSharing.value && dirty.value && !showPicker.value)
const activeUsers = computed(() => platform.users.filter(user => user.status !== 'disabled'))
const dismissedMembers = computed(() => {
  const item = target.value
  if (item?.kind === 'assistant') return platform.users.filter(user => item.item.dismissedMemberIds?.includes(user.id))
  if (item?.kind === 'skill') return platform.users.filter(user => user.removedSkillIds?.includes(item.item.id))
  return []
})
const normalized = computed(() => search.value.trim().toLocaleLowerCase())
const match = (text: string) => text.toLocaleLowerCase().includes(normalized.value)
const departments = computed(() => {
  const tree: { id: string; name: string; depth: number }[] = []
  const seen = new Set<string>()
  function visit(parentId?: string, depth = 0) {
    for (const item of platform.organizationDepartments.filter(department => (department.parentId || undefined) === parentId)) {
      if (seen.has(item.id)) continue
      seen.add(item.id)
      if (match(item.name) || activeUsers.value.some(user => user.departmentId === item.id && match(user.name + ' ' + user.loginName))) {
        tree.push({ id: item.id, name: item.name, depth })
      }
      if (normalized.value || !collapsed.value.includes(item.id)) visit(item.id, depth + 1)
    }
  }
  visit()
  return tree
})
const groups = computed(() => platform.organizationGroups.filter(group => match(group.name + ' ' + group.description)))
const owner = computed(() => {
  const item = target.value
  const id = item?.kind === 'assistant' ? platform.assistantOwner(item.item)
    : item?.kind === 'skill' ? platform.skillOwner(item.item) : item?.ownerId
  return platform.users.find(user => user.id === id)
})
function permissionText(permissions: ManagedResourcePermission[], mixed = false) {
  if (mixed) return '各自授权'
  const level = managedPermissionLevel(permissions)
  return level ? managedPermissionLabels[level] : '无授权'
}
const permissionKey = managedPermissionLevel

function grantProfile(grant: ResourceGrant | undefined) {
  if (!grant || !isMemberGrantScope(grant.subject)) {
    const level = grant?.permission
    const permissions: ManagedResourcePermission[] = level ? [level] : []
    return { permissions, mixed: false, base: undefined }
  }
  const base = memberGrantPermissions(grant)
  const group = grant.subject === 'group' ? platform.organizationGroups.find(item => item.id === grant.id) : undefined
  const members = activeUsers.value.filter(user => user.id !== owner.value?.id
    && (group ? group.memberIds.includes(user.id) : platform.memberInGrantScope(grant, user.id)))
  const permissions = members[0] ? memberGrantPermissions(grant, members[0].id) : base
  return { permissions, mixed: members.some(user => permissionKey(memberGrantPermissions(grant, user.id)) !== permissionKey(permissions)), base }
}

const managedRows = computed(() => {
  if (!managedSharing.value) return []
  const saved = new Map(platform.resourceAssignments(props.resourceId).map(grant => [grantKey(grant), grant]))
  const pending = new Map(draft.value.map(grant => [grantKey(grant), grant]))
  const subjects = [...saved.values(), ...pending.values()]
  return [...new Map(subjects.map(subject => [grantKey(subject), subject])).values()].map(subject => {
    const key = grantKey(subject)
    const original = saved.get(key)
    const grant = pending.get(key)
    const before = grantProfile(original)
    const current = grantProfile(grant)
    const locked = !canDistributeEditors.value && (before.permissions.includes('edit') || current.permissions.includes('edit') || [original, grant].some(item => {
      const policy = memberGrantPolicy(item)
      return policy?.permissions.includes('edit') || policy?.members?.some(user => user.permissions.includes('edit'))
    }))
    const originalMembers = memberGrantPolicy(original)?.members ?? []
    const currentMembers = memberGrantPolicy(grant)?.members ?? []
    return {
      ...subject, key, ...platform.resourceAssignmentSubject({ ...subject, permission: 'use' }),
      current, grant,
      wasActive: !!original || !!before.permissions.length,
      active: !!grant || !!current.permissions.length,
      changed: permissionKey(before.base ?? before.permissions) !== permissionKey(current.base ?? current.permissions)
        || JSON.stringify(originalMembers) !== JSON.stringify(currentMembers),
      locked,
      canDelete: !locked && (!!grant || current.permissions.length > 0),
    }
  })
})
const changeCount = computed(() => managedRows.value.filter(row => row.changed).length)
const currentRows = computed(() => managedRows.value.filter(row => row.active))
const deletableRows = computed(() => currentRows.value.filter(row => row.canDelete))
const selectedRows = computed(() => deletableRows.value.filter(row => selectedGrantKeys.value.includes(row.key)))
const selectAllGrants = computed(() => Boolean(deletableRows.value.length) && selectedRows.value.length === deletableRows.value.length)
const partialGrantSelection = computed(() => selectedRows.value.length > 0 && !selectAllGrants.value)
const pickerExisting = computed(() => new Map(currentRows.value.map(row => [
  row.key, permissionText(row.current.permissions, row.current.mixed),
])))
const allOpen = computed(() => selected('everyone', '*'))
const legacyRoles = computed(() => [...new Map(activeUsers.value.flatMap(user => platform.legacyCapabilityRoles(props.resourceId, user.id)).map(role => [role.id, role])).values()])
const effectiveUsers = computed(() => activeUsers.value.filter(user => !dismissedMembers.value.some(member => member.id === user.id)))
const effectiveCount = computed(() => effectiveUsers.value.filter(user => owner.value?.id === user.id || target.value?.item.defaultAccess
  || editorIds.value.includes(user.id) || platform.legacyCapabilityRoles(props.resourceId, user.id).length
  || draft.value.some(grant => platform.assignmentMatches(grant, user.id))).length)

function restoreDismissed(memberId: string) {
  if (dirty.value) return
  const restored = target.value?.kind === 'skill' ? platform.restoreDismissedSkill(props.resourceId, memberId, props.via)
    : platform.restoreDismissedAssistant(props.resourceId, memberId, props.via)
  if (restored) ElMessage.success('已恢复该成员的授权')
  else ElMessage.warning('该成员当前没有可恢复的授权，请重新分配')
}

watch(() => [props.open, props.resourceId], () => {
  if (!props.open) return
  draft.value = platform.resourceAssignments(props.resourceId).map(grant => ({ ...grant }))
  snapshot.value = JSON.stringify(draft.value)
  revision.value = JSON.stringify(platform.resourceAssignments(props.resourceId))
  selectedGrantKeys.value = []
  showPicker.value = false
  editingScope.value = undefined
  tab.value = 'organization'
  search.value = ''
  collapsed.value = []
}, { immediate: true })
function selected(subject: GrantSubject, id: string) {
  return draft.value.some(grant => grant.subject === subject && grant.id === id)
}

function select(subject: GrantSubject, id: string, checked: boolean) {
  if (checked && !selected(subject, id)) draft.value.push({ subject, id, permission: 'use' })
  if (!checked) draft.value = draft.value.filter(grant => grant.subject !== subject || grant.id !== id)
}

function updatePermissions(subject: Recipient, permissions: ManagedResourcePermission[], members?: MemberGrantPolicy['members']) {
  if (!canManageSharing.value) return
  const key = grantKey(subject)
  const level = managedPermissionLevel(permissions)
  const next = level === 'edit' ? undefined : level
  const index = draft.value.findIndex(grant => grantKey(grant) === key)
  const overrides = members?.flatMap(member => {
    const memberLevel = managedPermissionLevel(member.permissions)
    return memberLevel === level ? [] : [{ id: member.id, permissions: memberLevel ? [memberLevel] : [] }]
  }).sort((a, b) => a.id.localeCompare(b.id))
  const policy: MemberGrantPolicy | undefined = isMemberGrantScope(subject.subject) && (level === 'edit' || overrides?.length)
    ? { permissions: level ? [level] : [], ...(overrides?.length ? { members: overrides } : {}) } : undefined
  if (next || policy) {
    const saved = platform.resourceAssignments(props.resourceId)
    const original = draft.value[index] ?? saved.find(grant => grantKey(grant) === key)
    const row: ResourceGrant = { ...original, subject: subject.subject, id: subject.id, permission: next ?? 'use' }
    if (subject.subject === 'group') row.groupPolicy = policy
    if (subject.subject === 'department') row.departmentPolicy = policy
    if (index < 0) {
      draft.value.push(row)
      const order = new Map(saved.map((grant, position) => [grantKey(grant), position]))
      draft.value.sort((a, b) => (order.get(grantKey(a)) ?? order.size) - (order.get(grantKey(b)) ?? order.size))
    } else draft.value[index] = row
  } else if (index >= 0) draft.value.splice(index, 1)
}

function addGrants(choices: Choice[]) {
  for (const choice of choices) {
    if ((editingScope.value && grantKey(choice) === grantKey(editingScope.value)) || !pickerExisting.value.has(grantKey(choice))) {
      updatePermissions(choice, choice.permissions, choice.members)
    }
  }
  closePicker()
}

function openMemberScope(grant: ResourceGrant | undefined, startIndividual = false) {
  if (!grant || !isMemberGrantScope(grant.subject)) return
  editingScope.value = {
    subject: grant.subject, id: grant.id,
    policy: { permissions: memberGrantPermissions(grant), members: memberGrantPolicy(grant)?.members },
    startIndividual,
  }
  showPicker.value = true
}

function closePicker() {
  showPicker.value = false
  editingScope.value = undefined
}

function toggleDepartment(id: string) {
  collapsed.value = collapsed.value.includes(id) ? collapsed.value.filter(value => value !== id) : [...collapsed.value, id]
}

async function cancel() {
  if (await confirmDiscard()) emit('update:open', false)
}

function selectAll(checked: boolean) {
  selectedGrantKeys.value = checked ? deletableRows.value.map(row => row.key) : []
}

async function deleteGrants(rows: { key: string; name: string }[]) {
  if (!rows.length || !canManageSharing.value) return
  const resourceId = props.resourceId
  try {
    await ElMessageBox.confirm(
      rows.length === 1 ? `删除「${rows[0]!.name}」的授权？保存权限后生效。` : `删除选中的 ${rows.length} 项授权？保存权限后生效。`,
      '删除授权', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
  } catch { return }
  if (!props.open || props.resourceId !== resourceId || !canManageSharing.value) return
  const requested = new Set(rows.map(row => row.key))
  const keys = new Set(deletableRows.value.filter(row => requested.has(row.key)).map(row => row.key))
  draft.value = draft.value.filter(grant => !keys.has(grantKey(grant)))
  selectedGrantKeys.value = selectedGrantKeys.value.filter(key => !keys.has(key))
}

function save() {
  if (isExtension.value && !canManageSharing.value) return
  if (managedSharing.value && !canSaveManaged.value) return
  const grants = draft.value.map(grant => ({ ...grant, quota: grant.quota ?? undefined, period: grant.quota ? grant.period ?? 'month' : undefined }))
  if (!platform.saveResourceAssignments(props.resourceId, grants, props.via, { expectedGrants: revision.value })) {
    ElMessage.error(target.value?.kind === 'connector' && target.value.item.status !== '正常'
      ? '通过连接测试后可以新增授权。' : (revision.value !== JSON.stringify(platform.resourceAssignments(props.resourceId))
        ? '授权已更新，请重新打开后检查。' : '请检查授权对象和 Token 限额后重试。'))
    return
  }
  snapshot.value = JSON.stringify(draft.value)
  ElMessage.success('权限已保存并生效')
  emit('saved')
  emit('update:open', false)
}
</script>

<template>
  <component :is="managedSharing ? ElDrawer : ElDialog" :model-value="open"
    :title="`${readOnlyModel ? '查看权限' : '授权'} · ${target?.item.name ?? ''}`"
    v-bind="managedSharing
      ? { size: 'min(660px, 100vw)', direction: 'rtl', class: 'managed-authorization-drawer' }
      : { width: 'min(640px, calc(100vw - 24px))', alignCenter: true, class: 'organization-dialog' }"
    append-to-body destroy-on-close :before-close="beforeClose" :close-on-click-modal="false" :close-on-press-escape="!showPicker"
    @update:model-value="emit('update:open', $event)">
    <el-empty v-if="(managedSharing || isExtension) && !canManageSharing" description="当前账号已无权管理此资源授权" :image-size="66" />
    <template v-else-if="readOnlyModel">
      <AdminResourceGrantSummary v-if="showGrantSummary" :resource-id="resourceId" />
      <p class="resource-authorize-hint">{{ personalModel ? '个人接入模型仅接入人可用。' : '使用范围按接入的业务模块管理。' }}</p>
    </template>
    <div v-else class="resource-authorize" :class="{ 'resource-permission-current': managedSharing }">
      <template v-if="managedSharing">
        <div class="resource-permission-toolbar">
          <div>
            <h2>当前授权</h2>
            <span class="muted">{{ currentRows.length }} 项授权 · {{ effectiveCount }} 人可使用</span>
          </div>
          <div class="permission-toolbar-actions">
            <el-button :disabled="!selectedRows.length" @click="deleteGrants(selectedRows)">批量删除</el-button>
            <el-button type="primary" @click="showPicker = true">新增授权</el-button>
          </div>
        </div>
        <p v-if="legacyRoles.length" class="resource-authorize-hint permission-legacy-note">同时保留历史角色授权 {{ legacyRoles.map(role => role.name).join('、') }}。</p>
        <div class="resource-permission-table" tabindex="0" aria-label="当前授权列表">
          <table>
            <thead><tr>
              <th scope="col" class="permission-checkbox">
                <input type="checkbox" aria-label="全选可删除的授权" :checked="selectAllGrants"
                  :indeterminate.prop="partialGrantSelection" :disabled="!deletableRows.length"
                  @change="selectAll(($event.target as HTMLInputElement).checked)" />
              </th>
              <th scope="col">授权对象</th><th scope="col">权限等级</th><th scope="col">操作</th>
            </tr></thead>
            <tbody>
              <tr v-for="row in currentRows" :key="row.key" :class="{ 'is-selected': selectedGrantKeys.includes(row.key) }">
                <td class="permission-checkbox">
                  <input v-model="selectedGrantKeys" type="checkbox" :value="row.key" :disabled="!row.canDelete"
                    :aria-label="`选择 ${row.name}的授权`" />
                </td>
                <td>
                  <div class="permission-object-title">
                    <strong>{{ row.subject === 'everyone' ? '历史全员授权' : row.name }}</strong>
                    <span v-if="row.changed" class="permission-row-status">
                      {{ row.wasActive ? '待调整' : '待新增' }}
                    </span>
                    <span v-if="row.subject === 'member' && dismissedMembers.some(member => member.id === row.id)" class="permission-row-status">已移除</span>
                  </div>
                  <small class="permission-object-detail">{{ row.detail }}</small>
                </td>
                <td>
                  <ResourceGrantPermissionSelect v-if="!row.locked && row.subject !== 'everyone' && (!useOnly || isMemberGrantScope(row.subject) || row.current.permissions.some(permission => permission !== 'use'))"
                    :model-value="row.current.mixed ? [] : row.current.permissions"
                    :label="`${row.name}的当前权限`" :use-only="useOnly" :mixed="row.current.mixed"
                    :allow-individual="isMemberGrantScope(row.subject)" @individual="openMemberScope(row.grant, true)"
                    @update:model-value="updatePermissions(row, $event)" />
                  <span v-else>{{ permissionText(row.current.permissions, row.current.mixed) }}</span>
                </td>
                <td>
                  <div class="permission-row-actions">
                    <el-button v-if="row.grant && isMemberGrantScope(row.grant.subject) && !row.locked" link type="primary"
                      :aria-label="`调整 ${row.name}的成员权限`" @click="openMemberScope(row.grant)">调整成员</el-button>
                    <el-button v-if="row.canDelete" link type="danger"
                      :aria-label="`删除 ${row.name}的授权`" @click="deleteGrants([row])">删除</el-button>
                    <small v-else>由归属人办理</small>
                    <el-button v-if="row.subject === 'member' && dismissedMembers.some(member => member.id === row.id)" link type="primary"
                      :disabled="dirty" @click="restoreDismissed(row.id)">恢复授权</el-button>
                  </div>
                </td>
              </tr>
              <tr v-for="member in dismissedMembers.filter(user => !currentRows.some(row => row.subject === 'member' && row.id === user.id))" :key="`dismissed:${member.id}`">
                <td />
                <td><strong>{{ member.name }}</strong><small class="permission-object-detail">{{ member.department }}</small></td>
                <td>已移除</td>
                <td><el-button link type="primary" :disabled="dirty" @click="restoreDismissed(member.id)">恢复授权</el-button></td>
              </tr>
              <tr v-if="!currentRows.length && !dismissedMembers.length"><td colspan="4" class="resource-permission-empty">暂无授权</td></tr>
            </tbody>
          </table>
        </div>
      </template>
      <AdminResourceGrantSummary v-if="showGrantSummary && !managedSharing" :resource-id="resourceId" />
      <p v-if="!managedSharing && isOrganization && !showGrantSummary" class="muted">资源归属：企业组织</p>
      <p v-else-if="!managedSharing && !showGrantSummary && owner" class="muted">归属人 {{ owner.name }} · {{ owner.department }}</p>
      <p v-if="lastChange && !managedSharing" class="resource-authorize-hint">最近修改：{{ lastChange.actor }} · {{ new Date(lastChange.at).toLocaleString() }}</p>
      <p v-if="extensionUsesDefaults" class="resource-authorize-hint">保存后按下方授权对象开放，原有默认或临时开通规则结束。</p>
      <p v-if="!managedSharing && legacyRoles.length" class="resource-authorize-hint">保留历史角色授权：{{ legacyRoles.map(role => role.name).join('、') }}。需在后台调整对应来源。</p>
      <div v-if="!managedSharing" class="resource-permission-picker">
        <div v-if="canShareWithEveryone || canAssignToSelf" class="resource-authorize-shortcuts">
          <el-switch v-if="canShareWithEveryone" :model-value="allOpen" aria-label="向全员开放" active-text="向全员开放"
            @change="select('everyone', '*', Boolean($event))" />
          <el-button v-if="canAssignToSelf" :disabled="selected('member', platform.currentUser.id)"
            @click="select('member', platform.currentUser.id, true)">分配给我自己</el-button>
        </div>
        <el-tabs v-model="tab" @tab-change="search = ''">
          <el-tab-pane label="按组织架构" name="organization" />
          <el-tab-pane label="按用户分组" name="groups" />
        </el-tabs>
        <el-input v-model="search" clearable :placeholder="tab === 'organization' ? '搜索部门或成员' : '搜索用户分组'" />
        <div class="resource-authorize-options">
          <template v-if="tab === 'organization'">
            <div v-for="department in departments" :key="department.id" :style="{ paddingInlineStart: `${department.depth * 16}px` }" class="resource-authorize-department">
              <button v-if="!normalized && (activeUsers.some(user => user.departmentId === department.id) || platform.organizationDepartments.some(item => item.parentId === department.id))"
                type="button" class="resource-authorize-toggle" :aria-label="(collapsed.includes(department.id) ? '展开' : '收起') + department.name"
                :aria-expanded="!collapsed.includes(department.id)" @click="toggleDepartment(department.id)">
                <component :is="collapsed.includes(department.id) ? ChevronRight : ChevronDown" :size="14" />
              </button>
              <el-checkbox :model-value="selected('department', department.id)" @change="select('department', department.id, Boolean($event))">
                <strong>{{ department.name }}</strong> <span class="muted">整个部门</span>
              </el-checkbox>
              <div v-if="normalized || !collapsed.includes(department.id)" class="resource-authorize-users">
                <el-checkbox v-for="user in activeUsers.filter(user => user.departmentId === department.id && (match(department.name) || match(user.name + ' ' + user.loginName)))"
                  :key="user.id" :model-value="selected('member', user.id)" @change="select('member', user.id, Boolean($event))">{{ user.name }}</el-checkbox>
              </div>
            </div>
            <el-checkbox v-for="user in activeUsers.filter(user => !user.departmentId && match(user.name))" :key="user.id"
              :model-value="selected('member', user.id)" @change="select('member', user.id, Boolean($event))">{{ user.name }}</el-checkbox>
            <p v-if="!departments.length && normalized" class="muted">没有匹配的部门或成员</p>
          </template>
          <template v-else>
            <div v-for="group in groups" :key="group.id" class="resource-authorize-group">
              <el-checkbox :model-value="selected('group', group.id)" @change="select('group', group.id, Boolean($event))">{{ group.name }}</el-checkbox>
              <span class="muted">{{ group.memberIds.length }} 人 · {{ group.enabled ? '已启用' : '已停用' }}</span>
            </div>
            <p v-if="!groups.length" class="muted">暂无匹配的用户分组</p>
          </template>
        </div>
      </div>
      <template v-if="!managedSharing">
        <h3>授权对象 {{ draft.length }} 项 <small class="muted">覆盖 {{ effectiveCount }} 位启用成员</small></h3>
        <ul v-if="draft.length" class="resource-authorize-grants">
          <li v-for="grant in draft" :key="grant.subject + grant.id">
            <div class="resource-authorize-subject">
              <strong>{{ platform.resourceAssignmentSubject(grant).name }}</strong>
              <small class="muted">{{ platform.resourceAssignmentSubject(grant).detail }}</small>
            </div>
            <span class="muted">使用权</span>
            <div v-if="target?.kind === 'model' && target.item.scope === 'organization' && isConversationModel(target.item)" class="resource-authorize-quota">
              <el-input-number v-model="grant.quota" :min="1" :max="1000000000" :step="1" step-strictly :controls="false" size="small" placeholder="不限额" aria-label="Token 限额" />
              <el-select :model-value="grant.period ?? 'month'" aria-label="限额周期" size="small" @change="grant.period = $event">
                <el-option label="每月" value="month" /><el-option label="每日" value="day" />
              </el-select>
            </div>
            <el-button link type="danger" @click="select(grant.subject, grant.id, false)">移除</el-button>
          </li>
        </ul>
        <p v-else class="muted">暂无分配对象</p>
      </template>
      <details v-if="skillImpact.length" class="permission-impact" aria-label="技能权限变更影响">
        <summary>成员权限影响 <span>{{ skillImpact.length }} 人</span></summary>
        <ul class="permission-check-list" tabindex="0" aria-label="受影响的成员">
          <li v-for="member in skillImpact" :key="member.id">
            <strong>{{ member.name }}</strong><span>{{ member.before }} → {{ member.after }}</span>
          </li>
        </ul>
      </details>
    </div>
    <template #footer>
      <el-button v-if="readOnlyModel || ((managedSharing || isExtension) && !canManageSharing)" @click="cancel">关闭</el-button>
      <div v-else class="resource-authorize-footer">
        <span class="muted">{{ managedSharing ? (changeCount ? `${changeCount} 项变更待保存` : dirty ? '有待保存变更' : '当前授权已生效') : '保存后立即生效' }}</span>
        <div class="organization-dialog-actions">
          <el-button @click="cancel">取消</el-button>
          <el-button type="primary" :disabled="managedSharing && !canSaveManaged" @click="save">保存权限</el-button>
        </div>
      </div>
    </template>
  </component>
  <ResourceGrantPicker v-if="open && showPicker && canManageSharing" :existing="pickerExisting"
    :use-only="useOnly" :exclude-id="owner?.id" :editing-scope="editingScope"
    @close="closePicker" @add="addGrants" />
</template>

<style scoped>
:global(.managed-authorization-drawer .el-drawer__header) { margin-bottom: 0; }
:global(.managed-authorization-drawer .el-drawer__body) { min-height: 0; overflow: hidden; }
.resource-permission-current { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.resource-permission-toolbar h2 { margin: 0 0 3px; font-size: 16px; }
.resource-permission-toolbar .muted { font-size: 12px; }
.resource-permission-toolbar {
  flex: none; display: flex; flex-wrap: wrap; align-items: center;
  justify-content: space-between; gap: 8px; padding-block: 4px 14px; background: var(--surface);
}
.permission-legacy-note { flex: none; }
.resource-permission-table { min-height: 0; overflow: auto; overscroll-behavior: contain; border: 1px solid var(--line); border-radius: 10px; }
.resource-permission-table table { width: 100%; table-layout: fixed; border-spacing: 0; font-size: 13px; }
.resource-permission-table th:nth-child(3) { width: 174px; }
.resource-permission-table th:last-child { width: 112px; }
.resource-permission-table th { position: sticky; top: 0; z-index: 1; background: var(--surface-muted); color: var(--muted); font-size: 12px; }
.resource-permission-table :is(th, td) { padding: 10px 12px; text-align: start; overflow-wrap: anywhere; vertical-align: middle; }
.resource-permission-table td { border-top: 1px solid var(--line); padding-block: 12px; }
.resource-permission-table th:last-child { text-align: end; }
.permission-object-title { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 7px; }
.permission-object-title strong { min-width: 0; font-weight: 600; }
.permission-object-detail { display: block; margin-top: 3px; color: var(--muted); font-size: 12px; line-height: 1.4; }
.permission-row-status { padding: 0 5px; border-radius: 4px; background: var(--el-color-primary-light-9); color: var(--el-color-primary-dark-2); font-size: 11px; white-space: nowrap; }
.resource-permission-table :deep(.grant-permission-select) { max-width: 100%; }
.permission-row-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 2px 9px; color: var(--muted); text-align: end; }
.permission-row-actions .el-button + .el-button { margin-inline-start: 0; }
.resource-permission-table tr.is-selected { background: var(--el-color-primary-light-9); }
.permission-toolbar-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.permission-toolbar-actions .el-button + .el-button { margin-inline-start: 0; }
.resource-permission-table .permission-checkbox { width: 36px; padding-inline: 0; text-align: center; }
.permission-checkbox input { width: 14px; height: 14px; margin: 0; vertical-align: middle; accent-color: var(--accent); cursor: pointer; }
.permission-checkbox input:disabled { cursor: default; }
.resource-permission-table td.resource-permission-empty { padding: 20px 8px; text-align: center; color: var(--muted); }
.permission-impact {
  flex: none; margin-top: 12px; padding: 9px 12px; border: 1px solid var(--line); border-radius: 8px; font-size: 13px;
}
.permission-impact summary { cursor: pointer; }
.permission-impact summary span { margin-inline-start: 5px; color: var(--muted); }
.permission-impact ul { max-height: min(23dvh, 144px); overflow: auto; }
.permission-check-list { display: grid; list-style: none; margin: 5px 0; padding: 0; }
.permission-check-list li {
  display: grid; grid-template-columns: minmax(70px, 0.65fr) minmax(0, 1fr); gap: 3px 8px;
  padding: 4px 0; border-bottom: 1px solid var(--line); color: var(--text-secondary); font-size: 12px; overflow-wrap: anywhere;
}
.permission-check-list li:last-child { border-bottom: 0; }
.permission-check-list strong { color: var(--text); font-weight: 600; }
@media (max-width: 480px) {
  .resource-permission-table .permission-checkbox { width: 28px; }
  .resource-permission-table th:nth-child(3) { width: 94px; }
  .resource-permission-table th:last-child { width: 69px; }
  .resource-permission-table :is(th, td) { padding-inline: 8px; }
  .permission-row-actions { column-gap: 6px; }
}
.resource-authorize h3 { font-size: 14px; margin: 20px 0 10px; }
.resource-authorize-hint { margin: 10px 0; color: var(--text-secondary); font-size: 13px; line-height: 1.6; }
.resource-authorize h3 small { margin-left: 8px; font-weight: 400; }
.resource-authorize-shortcuts, .resource-authorize-footer, .resource-authorize-group { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.resource-authorize-shortcuts, .resource-authorize-footer { flex-wrap: wrap; }
.resource-authorize-footer .organization-dialog-actions { margin-inline-start: auto; }
.resource-authorize-options { margin-top: 8px; padding: 8px 10px; border: 1px solid var(--admin-stroke, var(--el-border-color-light)); border-radius: var(--admin-control-radius, 8px); max-height: 248px; overflow: auto; }
.resource-authorize-department > .el-checkbox { margin-right: 0; }
.resource-authorize-toggle { display: inline-grid; place-items: center; padding: 3px; margin-right: 4px; background: transparent; border: 0; cursor: pointer; vertical-align: middle; color: var(--el-text-color-secondary); }
.resource-authorize-users { padding-left: 24px; }
.resource-authorize-grants { list-style: none; padding: 0; margin: 0; }
.resource-authorize-grants li { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; padding: 10px 0; border-bottom: 1px solid var(--el-border-color-lighter); }
.resource-authorize-subject { display: grid; flex: 1; min-width: 100px; gap: 3px; }
.resource-authorize-quota { display: flex; width: 166px; gap: 4px; }
.resource-authorize-quota > * { min-width: 0; }
</style>
