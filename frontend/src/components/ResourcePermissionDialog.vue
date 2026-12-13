<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { isConversationModel, isPortalModel } from '@/modelConfiguration'
import { managedGrantLevels, type ResourceGrant } from '@/resourceGovernance'
import {
  applyMemberEdits, grantDirectory, indexGrants, memberValue,
  type MemberEdits, type MemberValue,
} from '@/grantMembers'
import { usePlatformStore } from '@/stores/platform'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import AdminGroupAccessImpact from './AdminGroupAccessImpact.vue'
import AdminResourceGrantSummary from './AdminResourceGrantSummary.vue'
import MemberPermissionDialog from './MemberPermissionDialog.vue'

const props = defineProps<{ resourceId: string; open: boolean; via: 'portal' | 'admin' }>()
const emit = defineEmits<{ 'update:open': [value: boolean]; saved: [] }>()
const platform = usePlatformStore()
const organization = useOrganizationAdminStore()

const base = ref<ResourceGrant[]>([])
const revision = ref('')
const edits = ref<MemberEdits>(new Map())
const dirty = computed(() => props.open && edits.value.size > 0)
const target = computed(() => platform.sharingTarget(props.resourceId))
const personalModel = computed(() => target.value?.kind === 'model' && target.value.item.scope !== 'organization')
const readOnlyModel = computed(() => target.value?.kind === 'model' && (personalModel.value || !isPortalModel(target.value.item)))
const extensionUsesDefaults = computed(() => target.value?.kind === 'extension' && target.value.item.grants === undefined)
const isSkill = computed(() => target.value?.kind === 'skill')
const levels = computed(() => managedGrantLevels(target.value?.kind))
const showQuota = computed(() => target.value?.kind === 'model' && isConversationModel(target.value.item))
const assignmentBlockers = computed(() => {
  if (!props.open) return []
  if (props.via === 'admin') return platform.organizationResourceIssues(props.resourceId)
  return target.value?.kind === 'connector' && target.value.item.status !== '正常' ? ['请先启用服务并通过连接测试，再新增授权。'] : []
})
const canDistributeEditors = computed(() => platform.canDistributeEditors(props.resourceId, props.via))
const canDistribute = computed(() => props.via === 'admin' ? platform.canDistributeResource(props.resourceId) : platform.canShareInPortal(props.resourceId))
const delegatedMemberIds = computed(() => props.via === 'admin' && target.value?.kind === 'workbench' && !canDistribute.value
  && organization.canEditCapabilityMembers(props.resourceId) ? platform.users.filter(organization.canManageMember).map(user => user.id) : undefined)
const upgradeRequired = computed(() => props.via === 'admin' && platform.needsAuthorizationUpgrade(props.resourceId))
const canManageSharing = computed(() => !upgradeRequired.value && (canDistribute.value || !!delegatedMemberIds.value))
const canShareWithEveryone = computed(() => !delegatedMemberIds.value && !!target.value
  && props.via === 'admin' && ['model', 'workbench', 'connector', 'extension'].includes(target.value.kind))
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
const showGrantSummary = computed(() => props.via === 'admin' && props.open && !delegatedMemberIds.value
  && target.value?.kind !== 'assistant' && !isSkill.value)
const skillImpact = computed(() => isSkill.value && props.open && canManageSharing.value && dirty.value
  ? platform.skillGrantImpact(props.resourceId, draft.value) : [])
const lastChange = computed(() => platform.organizationChanges.find(item => item.targetId === props.resourceId && /权限|授权/.test(item.action)))

const canSave = computed(() => canManageSharing.value && !readOnlyModel.value && dirty.value)
const dismissedMembers = computed(() => {
  const item = target.value
  if (item?.kind === 'assistant') return platform.users.filter(user => item.item.dismissedMemberIds?.includes(user.id))
  if (item?.kind === 'skill') return platform.users.filter(user => user.removedSkillIds?.includes(item.item.id))
  if (item?.kind === 'knowledge') return platform.users.filter(user => user.removedKnowledgeIds?.includes(item.item.id))
  return []
})
const owner = computed(() => {
  const item = target.value
  const id = item?.kind === 'assistant' ? platform.assistantOwner(item.item)
    : item?.kind === 'skill' ? platform.skillOwner(item.item)
    : item?.kind === 'knowledge' || item?.kind === 'connector' ? item.ownerId : undefined
  if (item && 'scope' in item.item && item.item.scope === 'organization') return
  return platform.users.find(user => user.id === id)
})

const directory = computed(() => {
  const allowed = delegatedMemberIds.value && new Set(delegatedMemberIds.value)
  return grantDirectory(platform.organizationDepartments, allowed ? platform.users.filter(user => allowed.has(user.id)) : platform.users,
    allowed ? [] : platform.organizationGroups)
})
const membership = computed(() => JSON.stringify([
  directory.value.people.map(({ user }) => [user.id, user.status, user.departmentId]),
  platform.organizationDepartments.map(dept => [dept.id, dept.parentId]),
  directory.value.groups.map(group => [group.id, group.enabled, group.memberIds]),
]))
const membershipAtEdit = ref('')
watch(dirty, changed => {
  if (changed) membershipAtEdit.value = membership.value
}, { flush: 'sync' })
const sources = computed(() => indexGrants(base.value, directory.value))
const draft = computed(() => applyMemberEdits(base.value, directory.value, sources.value, edits.value))
const originalRows = computed(() => {
  const dismissed = new Set(dismissedMembers.value.map(member => member.id))
  const editors = new Set(platform.resourceEditorIds(props.resourceId))
  const item = target.value
  const defaultAccess = item?.kind !== 'tool' && item?.item.defaultAccess
  const inherited = delegatedMemberIds.value
    ? indexGrants(platform.resourceAssignments(props.resourceId).filter(grant => grant.subject !== 'member'), directory.value)
    : undefined
  const names = new Map(base.value.map(grant => [grant, platform.resourceAssignmentSubject(grant).name]))
  return directory.value.people.flatMap(person => {
    const { id } = person
    if (id === owner.value?.id) return []
    const grants = sources.value.get(id)
    const roles = platform.legacyCapabilityRoles(props.resourceId, id)
    const retained = editors.has(id) ? '编辑职责' : roles.length ? '历史角色'
      : defaultAccess ? '默认开放' : inherited?.has(id) ? '组织授权' : ''
    if (!grants && !retained && !dismissed.has(id)) return []
    const value: MemberValue = grants ? memberValue(id, grants) : { permission: 'use' }
    const locked = !grants || (value.permission === 'edit' && !canDistributeEditors.value)
    const details = grants?.map(grant => grant.subject === 'member' ? '个人授权' : names.get(grant)) ?? []
    const modelRemoved = item?.kind === 'model' && person.user.removedModelIds?.includes(props.resourceId)
    return [{ ...person, value, retained, locked, dismissed: dismissed.has(id) || !!modelRemoved,
      origin: [...details, ...roles.map(role => role.name), retained].filter(Boolean).join('、') }]
  })
})
const workbenchGroupImpact = computed(() => {
  const current = target.value
  if (current?.kind !== 'workbench' || !dirty.value || delegatedMemberIds.value) return []
  const groups = (items: ResourceGrant[]) => new Map(items.filter(g => g.subject === 'group').map(g => [g.id, JSON.stringify(g)]))
  const original = groups(base.value)
  const updated = groups(draft.value)
  const changedGroups = new Set([...original.keys(), ...updated.keys()].filter(id => original.get(id) !== updated.get(id)))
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

function restoreDismissed(memberId: string) {
  if (dirty.value) return
  const restored = target.value?.kind === 'skill' ? platform.restoreDismissedSkill(props.resourceId, memberId, props.via)
    : target.value?.kind === 'knowledge' ? platform.restoreDismissedKnowledgeLibrary(props.resourceId, memberId, props.via)
      : platform.restoreDismissedAssistant(props.resourceId, memberId, props.via)
  if (restored) ElMessage.success('已恢复该成员的授权')
  else ElMessage.warning('该成员当前没有可恢复的授权，请重新分配')
}
watch(() => [props.open, props.resourceId, platform.currentUser.id], () => {
  if (!props.open) return
  includePair.value = true
  edits.value.clear()
  revision.value = JSON.stringify(savedGrants.value)
  base.value = JSON.parse(revision.value)
}, { immediate: true })

async function save() {
  if (!canSave.value) return
  const affected = originalRows.value.filter(row => edits.value.get(row.id) === null)
  if (affected.length) {
    const id = props.resourceId
    const names = affected.map(row => row.name)
    const label = names.slice(0, 3).join('、') + (names.length > 3 ? '等 ' + names.length + ' 人' : '')
    const retained = affected.filter(row => row.retained).map(row => row.name + '的' + row.retained)
    const note = retained.length ? '仍保留' + retained.slice(0, 3).join('、') + (retained.length > 3 ? '等其他授权。' : '。') : ''
    try {
      await ElMessageBox.confirm('确认撤回' + label + '的授权并保存全部变更？' + note, '撤回授权', {
        type: 'warning', confirmButtonText: '确认撤回并保存', cancelButtonText: '继续编辑',
      })
    } catch { return }
    if (!canSave.value || props.resourceId !== id) return
  }
  if (membershipAtEdit.value !== membership.value) {
    ElMessage.error('组织或分组成员已变更，请重新打开后核对名单。')
    return
  }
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
  edits.value.clear()
  ElMessage.success('权限已保存并生效')
  emit('saved')
  emit('update:open', false)
}
</script>

<template>
  <MemberPermissionDialog v-if="open" :key="resourceId + ':' + platform.currentUser.id" :open="open" v-model:edits="edits"
    :title="readOnlyModel ? '查看权限' : '管理授权'" :object-name="target?.item.name"
    :directory="directory" :owner-id="owner?.id" :original-rows="originalRows" :levels="levels"
    :members-only="!!delegatedMemberIds" :allow-everyone="canShareWithEveryone"
    :read-only="readOnlyModel || !canManageSharing" :block-add="!!assignmentBlockers.length"
    :show-quota="showQuota" :allow-restore="target?.kind !== 'model'"
    :editor-keys="['detail', 'type', 'tab', 'authorization', 'memberResourceId']"
    @update:open="emit('update:open', $event)" @restore="restoreDismissed" @save="save">
    <template #readonly>
      <el-empty v-if="!canManageSharing" :description="upgradeRequired ? '请先升级授权版本，再管理授权范围' : '当前账号已无权管理此资源授权'" :image-size="66" />
      <div v-else class="grant-overview">
        <AdminResourceGrantSummary v-if="showGrantSummary" :resource-id="resourceId" />
        <p>{{ personalModel ? '个人接入模型仅接入人可用。' : '使用范围按接入的业务模块管理。' }}</p>
      </div>
    </template>
    <template #notes>
      <p v-if="assignmentBlockers.length" class="grant-note warning">{{ assignmentBlockers.join('；') }} 已有授权仍可撤回。</p>
      <p v-if="delegatedMemberIds" class="grant-note">可为管理范围内的成员添加或撤回个人授权。</p>
      <p v-if="extensionUsesDefaults && dirty" class="grant-note">保存后按当前授权开放，原有默认或临时开通规则结束。</p>
    </template>
    <template #details>
      <el-checkbox v-if="pairedAssistant && pairedMemberCount" v-model="includePair" class="permission-paired">
        同时分配「{{ pairedAssistant.name }}」 · {{ pairedMemberCount }} 人
      </el-checkbox>
      <div v-if="showGrantSummary || workbenchGroupImpact.length || skillImpact.length" class="grant-details">
        <details v-if="showGrantSummary">
          <summary>查看授权来源</summary>
          <AdminResourceGrantSummary :resource-id="resourceId" />
          <p v-if="lastChange">最近修改 {{ lastChange.actor }} · {{ new Date(lastChange.at).toLocaleString() }}</p>
        </details>
        <details v-if="workbenchGroupImpact.length">
          <summary>分组授权影响</summary>
          <AdminGroupAccessImpact :items="workbenchGroupImpact" />
        </details>
        <details v-if="skillImpact.length">
          <summary>成员权限影响 · {{ skillImpact.length }} 人</summary>
          <ul>
            <li v-for="member in skillImpact" :key="member.id">
              <strong>{{ member.name }}</strong>　{{ member.before }} → {{ member.after }}
            </li>
          </ul>
        </details>
      </div>
    </template>
  </MemberPermissionDialog>
</template>

<style scoped>
.grant-overview { overflow: auto; }
.grant-note { margin: 0 0 8px; font-size: 13px; color: var(--muted); }
.grant-note.warning { color: #976012; }
.grant-details { display: flex; gap: 10px; flex: none; max-height: min(22dvh, 165px); overflow: auto; font-size: 12px; color: var(--muted); align-items: start; }
.grant-details details { flex: 1; }
.grant-details summary { line-height: 32px; cursor: pointer; }
.grant-details ul { list-style: none; line-height: 1.8; margin: 0 0 8px; padding: 0; }
</style>
