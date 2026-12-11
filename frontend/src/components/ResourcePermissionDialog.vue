<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { ElDrawer, ElInputNumber, ElMessage, ElMessageBox, type InputInstance } from 'element-plus'
import { Search } from '@element-plus/icons-vue'
import { isConversationModel, isPortalModel } from '@/modelConfiguration'
import {
  formatGrantMemberDetail, isMemberGrantScope, managedPermissionLabels, managedPermissionLevel, memberGrantPermissions, memberGrantPolicy,
  type ManagedResourcePermission, type MemberGrantPolicy,
  type MemberGrantScope, type ResourceGrant,
} from '@/resourceGovernance'
import { usePlatformStore, type User } from '@/stores/platform'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import AdminGroupAccessImpact from './AdminGroupAccessImpact.vue'
import AdminResourceGrantSummary from './AdminResourceGrantSummary.vue'
import ResourceGrantPicker from './ResourceGrantPicker.vue'
import ResourceGrantPermissionSelect from './ResourceGrantPermissionSelect.vue'

const props = defineProps<{ resourceId: string; open: boolean; via: 'portal' | 'admin' }>()
const emit = defineEmits<{ 'update:open': [value: boolean]; saved: [] }>()
const platform = usePlatformStore()
const organization = useOrganizationAdminStore()
const showPicker = ref(false)
type Recipient = Pick<ResourceGrant, 'subject' | 'id'>
type Choice = Recipient & MemberGrantPolicy
const editingScope = ref<{ subject: MemberGrantScope; id: string; policy: MemberGrantPolicy; startIndividual?: boolean }>()
const grantKey = ({ subject, id }: Recipient) => `${subject}:${id}`
const draft = ref<ResourceGrant[]>([])
const snapshot = ref('')
const revision = ref('')
const editorIds = computed(() => platform.resourceEditorIds(props.resourceId))
const selectedGrantKeys = ref<string[]>([])
const searchOpen = ref(false)
const searchInput = ref<InputInstance>()
const searchId = useId()
const search = ref('')
const searchTerm = computed(() => search.value.trim().toLocaleLowerCase())
const dirty = computed(() => props.open && JSON.stringify(draft.value) !== snapshot.value)
const { beforeClose, confirmDiscard } = useUnsavedChanges(dirty)
const target = computed(() => platform.sharingTarget(props.resourceId))
const personalModel = computed(() => target.value?.kind === 'model' && target.value.item.scope !== 'organization')
const readOnlyModel = computed(() => target.value?.kind === 'model' && (personalModel.value || !isPortalModel(target.value.item)))
const extensionUsesDefaults = computed(() => target.value?.kind === 'extension' && target.value.item.grants === undefined)
const isSkill = computed(() => target.value?.kind === 'skill')
const memberPolicies = computed(() => target.value?.kind === 'assistant' || isSkill.value)
const showQuota = computed(() => target.value?.kind === 'model' && isConversationModel(target.value.item))
const assignmentBlockers = computed(() => props.via === 'admin' && props.open ? platform.organizationResourceIssues(props.resourceId) : [])
const canDistributeEditors = computed(() => platform.canDistributeEditors(props.resourceId, props.via))
const canDistribute = computed(() => props.via === 'admin' ? platform.canDistributeResource(props.resourceId) : canDistributeEditors.value)
const delegatedMemberIds = computed(() => props.via === 'admin' && target.value?.kind === 'workbench' && !canDistribute.value
  && organization.canEditCapabilityMembers(props.resourceId) ? platform.users.filter(organization.canManageMember).map(user => user.id) : undefined)
const canManageSharing = computed(() => canDistribute.value || !!delegatedMemberIds.value)
const canShareWithEveryone = computed(() => !delegatedMemberIds.value && !!target.value
  && ['model', 'workbench', 'connector', 'extension'].includes(target.value.kind))
const savedGrants = computed<ResourceGrant[]>(() => delegatedMemberIds.value
  ? delegatedMemberIds.value.filter(id => organization.directCapabilityIds(id).includes(props.resourceId))
    .map(id => ({ subject: 'member', id, permission: 'use' }))
  : platform.resourceAssignments(props.resourceId))
const pairedAssistant = computed(() => {
  if (!delegatedMemberIds.value || target.value?.kind !== 'workbench') return
  const id = target.value.item.pairedAssistantId
  if (id && organization.canEditCapabilityMembers(id)) return platform.assistants.find(item => item.id === id)
})
const pairedMemberCount = computed(() => {
  const paired = pairedAssistant.value
  if (!paired || !target.value) return 0
  const current = new Set([...platform.capabilityMemberIds(props.resourceId, target.value.direct),
    ...platform.capabilityMemberIds(paired.id, paired.allowedUserIds)])
  return draft.value.filter(grant => !current.has(grant.id)).length
})
const includePair = ref(true)
const showGrantSummary = computed(() => props.via === 'admin' && props.open && !memberPolicies.value && !delegatedMemberIds.value)
const skillImpact = computed(() => isSkill.value && props.open && canManageSharing.value && dirty.value
  ? platform.skillGrantImpact(props.resourceId, draft.value) : [])
const lastChange = computed(() => platform.organizationChanges.find(item => item.targetId === props.resourceId && /权限|授权/.test(item.action)))
const canSave = computed(() => canManageSharing.value && !readOnlyModel.value && dirty.value && !showPicker.value)
const activeUsers = computed(() => platform.users.filter(user => user.status !== 'disabled'))
const dismissedMembers = computed(() => {
  const item = target.value
  if (item?.kind === 'assistant') return platform.users.filter(user => item.item.dismissedMemberIds?.includes(user.id))
  if (item?.kind === 'skill') return platform.users.filter(user => user.removedSkillIds?.includes(item.item.id))
  return []
})
const owner = computed(() => {
  const item = target.value
  const id = item?.kind === 'assistant' ? platform.assistantOwner(item.item)
    : item?.kind === 'skill' ? platform.skillOwner(item.item) : undefined
  return platform.users.find(user => user.id === id)
})
function permissionText(permissions: ManagedResourcePermission[], mixed = false) {
  if (mixed) return '各自授权'
  const level = managedPermissionLevel(permissions)
  return level ? managedPermissionLabels[level] : '无授权'
}
const permissionKey = managedPermissionLevel
const membersById = computed(() => new Map(platform.users.map(user => [user.id, user])))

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

const grantRows = computed(() => {
  const saved = new Map(savedGrants.value.map(grant => [grantKey(grant), grant]))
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
      member: subject.subject === 'member' ? membersById.value.get(subject.id) : undefined,
      current, grant,
      wasActive: !!original || !!before.permissions.length,
      active: !!grant || !!current.permissions.length,
      changed: !!original !== !!grant || original?.quota !== grant?.quota || original?.period !== grant?.period
        || permissionKey(before.base ?? before.permissions) !== permissionKey(current.base ?? current.permissions)
        || JSON.stringify(originalMembers) !== JSON.stringify(currentMembers),
      locked,
      canDelete: !locked && (!!grant || current.permissions.length > 0),
    }
  })
})
const changeCount = computed(() => grantRows.value.filter(row => row.changed).length)
const workbenchGroupImpact = computed(() => {
  const current = target.value
  if (current?.kind !== 'workbench' || !dirty.value || delegatedMemberIds.value) return []
  const changedGroups = new Set(grantRows.value.filter(row => row.subject === 'group' && row.changed).map(row => row.id))
  if (!changedGroups.size) return []
  const affected = new Set(platform.organizationGroups.filter(group => changedGroups.has(group.id)).flatMap(group => group.memberIds))
  const before = new Set(platform.effectiveAssignmentMembers(props.resourceId, savedGrants.value).map(user => user.id))
  const after = new Set(platform.effectiveAssignmentMembers(props.resourceId, draft.value).map(user => user.id))
  const members = [...affected]
  return [{ id: props.resourceId, name: current.item.name,
    added: members.filter(id => !before.has(id) && after.has(id)),
    removed: members.filter(id => before.has(id) && !after.has(id)),
    retained: members.filter(id => before.has(id) && after.has(id)),
  }]
})
const currentRows = computed(() => grantRows.value.filter(row => row.active))
const matchesSearch = (value: string) => value.toLocaleLowerCase().includes(searchTerm.value)

function memberMatchesSearch(member: User | undefined) {
  return !!member && (matchesSearch(member.name) || matchesSearch(formatGrantMemberDetail(member)))
}

const visibleRows = computed(() => searchTerm.value
  ? currentRows.value.filter(row => row.member ? memberMatchesSearch(row.member) : matchesSearch(row.name))
  : currentRows.value)
const visibleDismissedMembers = computed(() => {
  const directMemberIds = new Set(currentRows.value.filter(row => row.subject === 'member').map(row => row.id))
  return dismissedMembers.value.filter(member => !directMemberIds.has(member.id)
    && (!searchTerm.value || memberMatchesSearch(member)))
})
const deletableRows = computed(() => currentRows.value.filter(row => row.canDelete))
const visibleDeletableRows = computed(() => visibleRows.value.filter(row => row.canDelete))
const selectedRows = computed(() => visibleDeletableRows.value.filter(row => selectedGrantKeys.value.includes(row.key)))
const selectAllGrants = computed(() => Boolean(visibleDeletableRows.value.length) && selectedRows.value.length === visibleDeletableRows.value.length)
const partialGrantSelection = computed(() => selectedRows.value.length > 0 && !selectAllGrants.value)
const pickerExisting = computed(() => new Map(currentRows.value.map(row => [
  row.key, permissionText(row.current.permissions, row.current.mixed),
])))
const scopedUsers = computed(() => activeUsers.value.filter(user => !delegatedMemberIds.value || delegatedMemberIds.value.includes(user.id)))
const legacyRoles = computed(() => [...new Map(scopedUsers.value.flatMap(user => platform.legacyCapabilityRoles(props.resourceId, user.id)).map(role => [role.id, role])).values()])
const effectiveUsers = computed(() => scopedUsers.value.filter(user => !dismissedMembers.value.some(member => member.id === user.id)))
const effectiveGrants = computed(() => delegatedMemberIds.value
  ? [...draft.value, ...platform.resourceAssignments(props.resourceId).filter(grant => grant.subject !== 'member')]
  : draft.value)
const effectiveCount = computed(() => effectiveUsers.value.filter(user => owner.value?.id === user.id
  || (target.value?.kind !== 'tool' && target.value?.item.defaultAccess)
  || editorIds.value.includes(user.id) || platform.legacyCapabilityRoles(props.resourceId, user.id).length
  || effectiveGrants.value.some(grant => platform.assignmentMatches(grant, user.id))).length)

function restoreDismissed(memberId: string) {
  if (dirty.value) return
  const restored = target.value?.kind === 'skill' ? platform.restoreDismissedSkill(props.resourceId, memberId, props.via)
    : platform.restoreDismissedAssistant(props.resourceId, memberId, props.via)
  if (restored) ElMessage.success('已恢复该成员的授权')
  else ElMessage.warning('该成员当前没有可恢复的授权，请重新分配')
}

function toggleSearch() {
  searchOpen.value = !searchOpen.value
  if (searchOpen.value) void nextTick(() => searchInput.value?.focus())
  else search.value = ''
}

watch(searchTerm, () => {
  selectedGrantKeys.value = selectedRows.value.map(row => row.key)
})

watch(() => [props.open, props.resourceId, platform.currentUser.id], () => {
  searchOpen.value = false
  search.value = ''
  if (!props.open) return
  draft.value = savedGrants.value.map(grant => ({ ...grant }))
  snapshot.value = JSON.stringify(draft.value)
  revision.value = JSON.stringify(savedGrants.value)
  selectedGrantKeys.value = []
  showPicker.value = false
  editingScope.value = undefined
  includePair.value = true
}, { immediate: true })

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
    const saved = savedGrants.value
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
  if (!editingScope.value && assignmentBlockers.value.length) {
    ElMessage.warning(assignmentBlockers.value.join('；'))
    return
  }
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

async function cancel() {
  if (await confirmDiscard()) emit('update:open', false)
}

function selectAll(checked: boolean) {
  selectedGrantKeys.value = checked ? visibleDeletableRows.value.map(row => row.key) : []
}

async function deleteGrants(rows: { key: string; name: string }[]) {
  if (!rows.length || !canManageSharing.value) return
  const resourceId = props.resourceId
  try {
    await ElMessageBox.confirm(
      rows.length === 1 ? `撤回「${rows[0]!.name}」的授权？保存权限后生效。` : `撤回选中的 ${rows.length} 项授权？保存权限后生效。`,
      '撤回授权', { type: 'warning', confirmButtonText: '撤回', cancelButtonText: '取消' },
    )
  } catch { return }
  if (!props.open || props.resourceId !== resourceId || !canManageSharing.value) return
  const requested = new Set(rows.map(row => row.key))
  const keys = new Set(deletableRows.value.filter(row => requested.has(row.key)).map(row => row.key))
  draft.value = draft.value.filter(grant => !keys.has(grantKey(grant)))
  selectedGrantKeys.value = selectedGrantKeys.value.filter(key => !keys.has(key))
}

function save() {
  if (!canSave.value) return
  if (revision.value !== JSON.stringify(savedGrants.value)) {
    ElMessage.error('授权已更新，请重新打开后检查。')
    return
  }
  const grants = draft.value.map(grant => ({ ...grant, quota: grant.quota ?? undefined, period: grant.quota ? grant.period ?? 'month' : undefined }))
  const saved = delegatedMemberIds.value
    ? organization.setCapabilityMembers(props.resourceId, grants.map(grant => grant.id), includePair.value && !!pairedMemberCount.value)
    : platform.saveResourceAssignments(props.resourceId, grants, props.via, { expectedGrants: revision.value })
  if (!saved) {
    ElMessage.error(assignmentBlockers.value.join('；') || (showQuota.value ? '请检查授权对象和 Token 限额后重试。' : '请检查授权对象和当前权限后重试。'))
    return
  }
  snapshot.value = JSON.stringify(draft.value)
  ElMessage.success('权限已保存并生效')
  emit('saved')
  emit('update:open', false)
}
</script>

<template>
  <ElDrawer :model-value="open" :title="`${readOnlyModel ? '查看权限' : '授权'} · ${target?.item.name ?? ''}`"
    size="min(660px, 100vw)" direction="rtl" class="managed-authorization-drawer"
    append-to-body destroy-on-close :before-close="beforeClose" :close-on-click-modal="false" :close-on-press-escape="!showPicker"
    @update:model-value="emit('update:open', $event)">
    <el-empty v-if="!canManageSharing" description="当前账号已无权管理此资源授权" :image-size="66" />
    <div v-else-if="readOnlyModel" class="resource-permission-current">
      <div class="resource-permission-toolbar"><h2>当前授权</h2></div>
      <AdminResourceGrantSummary v-if="showGrantSummary" :resource-id="resourceId" />
      <p class="resource-authorize-hint">{{ personalModel ? '个人接入模型仅接入人可用。' : '使用范围按接入的业务模块管理。' }}</p>
    </div>
    <div v-else class="resource-permission-current">
      <el-alert v-if="assignmentBlockers.length" :title="assignmentBlockers.join('；')" description="处理上述问题后可新增授权，已有授权仍可撤回。"
        type="warning" :closable="false" show-icon />
      <div class="resource-permission-toolbar">
        <div>
          <h2>当前授权</h2>
          <span class="muted">{{ currentRows.length }} 项授权 · {{ effectiveCount }} 人可使用</span>
        </div>
        <div class="permission-toolbar-actions">
          <el-button :icon="Search" :aria-expanded="searchOpen" :aria-controls="searchId" @click="toggleSearch">搜索</el-button>
          <el-button :disabled="!selectedRows.length" @click="deleteGrants(selectedRows)">批量撤回</el-button>
          <el-button type="primary" :disabled="!!assignmentBlockers.length" @click="showPicker = true">新增授权</el-button>
        </div>
      </div>
      <div v-show="searchOpen" :id="searchId" class="permission-search">
        <el-input ref="searchInput" v-model="search" :prefix-icon="Search" aria-label="搜索授权记录"
          placeholder="搜索部门、用户名或姓名" clearable />
      </div>
      <p v-if="delegatedMemberIds" class="resource-authorize-hint permission-legacy-note">可为管理范围内的成员添加或撤回个人授权。</p>
      <p v-if="legacyRoles.length" class="resource-authorize-hint permission-legacy-note">同时保留历史角色授权 {{ legacyRoles.map(role => role.name).join('、') }}。</p>
      <p v-if="extensionUsesDefaults && dirty" class="resource-authorize-hint permission-legacy-note">保存后按当前授权开放，原有默认或临时开通规则结束。</p>
      <p v-if="lastChange && !memberPolicies && !delegatedMemberIds" class="resource-authorize-hint permission-legacy-note">最近修改 {{ lastChange.actor }} · {{ new Date(lastChange.at).toLocaleString() }}</p>
      <div class="resource-permission-table" tabindex="0" aria-label="当前授权列表">
        <table>
          <thead><tr>
            <th scope="col" class="permission-checkbox">
              <input type="checkbox" aria-label="全选可撤回的授权" :checked="selectAllGrants"
                :indeterminate.prop="partialGrantSelection" :disabled="!visibleDeletableRows.length"
                @change="selectAll(($event.target as HTMLInputElement).checked)" />
            </th>
            <th scope="col">授权对象</th><th scope="col">权限等级</th><th scope="col">操作</th>
          </tr></thead>
          <tbody>
            <tr v-for="row in visibleRows" :key="row.key" :class="{ 'is-selected': selectedGrantKeys.includes(row.key) }">
              <td class="permission-checkbox">
                <input v-model="selectedGrantKeys" type="checkbox" :value="row.key" :disabled="!row.canDelete"
                  :aria-label="`选择 ${row.name}的授权`" />
              </td>
              <td>
                <div class="permission-object-title">
                  <strong>{{ row.subject === 'everyone' && !canShareWithEveryone ? '历史全员授权' : row.name }}</strong>
                  <span v-if="row.changed" class="permission-row-status">
                    {{ row.wasActive ? '待调整' : '待新增' }}
                  </span>
                  <span v-if="row.subject === 'member' && dismissedMembers.some(member => member.id === row.id)" class="permission-row-status">已移除</span>
                </div>
                <small class="permission-object-detail">{{ row.member ? formatGrantMemberDetail(row.member) : row.detail }}</small>
              </td>
              <td>
                <ResourceGrantPermissionSelect v-if="memberPolicies && !row.locked && row.subject !== 'everyone'
                  && (isSkill || isMemberGrantScope(row.subject) || row.current.permissions.some(permission => permission !== 'use'))"
                  :model-value="row.current.mixed ? [] : row.current.permissions"
                  :label="`${row.name}的当前权限`" :use-only="!isSkill" :mixed="row.current.mixed"
                  :allow-individual="isMemberGrantScope(row.subject)" @individual="openMemberScope(row.grant, true)"
                  @update:model-value="updatePermissions(row, $event)" />
                <span v-else>{{ permissionText(row.current.permissions, row.current.mixed) }}</span>
                <div v-if="showQuota && row.grant" class="resource-authorize-quota">
                  <ElInputNumber v-model="row.grant.quota" :min="1" :max="1000000000" :step="1" step-strictly
                    :controls="false" size="small" placeholder="不限额" :aria-label="`${row.name}的 Token 限额`" />
                  <el-select v-if="row.grant.quota" :model-value="row.grant.period ?? 'month'" :aria-label="`${row.name}的限额周期`"
                    size="small" @update:model-value="row.grant.period = $event">
                    <el-option label="每月" value="month" /><el-option label="每日" value="day" />
                  </el-select>
                </div>
              </td>
              <td>
                <div class="permission-row-actions">
                  <el-button v-if="memberPolicies && row.grant && isMemberGrantScope(row.grant.subject) && !row.locked" link type="primary"
                    :aria-label="`调整 ${row.name}的成员权限`" @click="openMemberScope(row.grant)">调整成员</el-button>
                  <el-button v-if="row.canDelete" link type="danger"
                    :aria-label="`撤回 ${row.name}的授权`" @click="deleteGrants([row])">撤回</el-button>
                  <small v-else>由归属人办理</small>
                  <el-button v-if="row.subject === 'member' && dismissedMembers.some(member => member.id === row.id)" link type="primary"
                    :disabled="dirty" @click="restoreDismissed(row.id)">恢复授权</el-button>
                </div>
              </td>
            </tr>
            <tr v-for="member in visibleDismissedMembers" :key="`dismissed:${member.id}`">
              <td />
              <td><strong>{{ member.name }}</strong><small class="permission-object-detail">{{ formatGrantMemberDetail(member) }}</small></td>
              <td>已移除</td>
              <td><el-button link type="primary" :disabled="dirty" @click="restoreDismissed(member.id)">恢复授权</el-button></td>
            </tr>
            <tr v-if="!visibleRows.length && !visibleDismissedMembers.length">
              <td colspan="4" class="resource-permission-empty">{{ searchTerm ? '没有符合条件的授权记录' : '暂无授权' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <el-checkbox v-if="pairedAssistant && pairedMemberCount" v-model="includePair" class="permission-paired">
        同时分配「{{ pairedAssistant.name }}」 · {{ pairedMemberCount }} 人
      </el-checkbox>
      <AdminResourceGrantSummary v-if="showGrantSummary" :resource-id="resourceId" class="permission-grant-summary" />
      <details v-if="workbenchGroupImpact.length" class="permission-impact">
        <summary>分组授权影响</summary>
        <AdminGroupAccessImpact :items="workbenchGroupImpact" />
      </details>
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
      <el-button v-if="readOnlyModel || !canManageSharing" @click="cancel">关闭</el-button>
      <div v-else class="resource-authorize-footer">
        <span class="muted">{{ changeCount ? `${changeCount} 项变更待保存` : dirty ? '有待保存变更' : '当前授权已生效' }}</span>
        <div class="organization-dialog-actions">
          <el-button @click="cancel">取消</el-button>
          <el-button type="primary" :disabled="!canSave" @click="save">保存权限</el-button>
        </div>
      </div>
    </template>
  </ElDrawer>
  <ResourceGrantPicker v-if="open && showPicker && canManageSharing && !readOnlyModel" :existing="pickerExisting"
    :use-only="!isSkill" :exclude-id="owner?.id" :editing-scope="editingScope"
    :member-policies="memberPolicies" :allow-everyone="canShareWithEveryone" :member-ids="delegatedMemberIds"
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
.permission-search { flex: none; margin-bottom: 12px; }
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
.resource-authorize-hint { margin: 10px 0; color: var(--text-secondary); font-size: 13px; line-height: 1.6; }
.resource-authorize-footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
.resource-authorize-footer .organization-dialog-actions { margin-inline-start: auto; }
.permission-grant-summary { flex: none; margin-top: 12px; }
.permission-paired { flex: none; }
.resource-authorize-quota { display: grid; gap: 4px; margin-top: 5px; }
.resource-authorize-quota > * { width: 100%; min-width: 0; }
</style>
