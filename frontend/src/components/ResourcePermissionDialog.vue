<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { isConversationModel, isPortalModel } from '@/modelConfiguration'
import { managedGrantLevels, type ResourceGrant } from '@/resourceGovernance'
import {
  applyMemberEdits, grantDirectory, indexGrants, memberValue,
  type MemberEdits, type MemberValue,
} from '@/grantMembers'
import { usePlatformStore, type ResourceAssignmentSource } from '@/stores/platform'
import AdminCapabilityCardActions from './AdminCapabilityCardActions.vue'
import AdminGroupAccessImpact from './AdminGroupAccessImpact.vue'
import AdminResourceGrantSummary from './AdminResourceGrantSummary.vue'
import MemberPermissionDialog from './MemberPermissionDialog.vue'

const props = defineProps<{ resourceId: string; open: boolean; via: ResourceAssignmentSource; allowUpgrade?: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean]; saved: [] }>()
const platform = usePlatformStore()
const via = computed(() => props.via === 'admin-mcp' ? 'admin' : props.via)

const base = ref<ResourceGrant[]>([])
const baseEditors = ref<string[]>([])
const revision = ref('')
const edits = ref<MemberEdits>(new Map())
const dirty = computed(() => props.open && edits.value.size > 0)
const target = computed(() => platform.sharingTarget(props.resourceId))
const personalModel = computed(() => target.value?.kind === 'model' && target.value.item.scope !== 'organization')
const readOnlyModel = computed(() => target.value?.kind === 'model' && (personalModel.value || !isPortalModel(target.value.item)))
const extensionUsesDefaults = computed(() => target.value?.kind === 'extension' && target.value.item.type === '能力扩展' && target.value.item.grants === undefined)
const isSkill = computed(() => target.value?.kind === 'skill')
const levels = computed(() => managedGrantLevels(target.value?.kind))
const showQuota = computed(() => target.value?.kind === 'model' && isConversationModel(target.value.item))
const assignmentBlockers = computed(() => {
  if (!props.open) return []
  if (via.value === 'admin') return platform.organizationResourceIssues(props.resourceId)
  return target.value?.kind === 'connector' && target.value.item.status !== '正常' ? ['请先启用服务并通过连接测试，再新增授权。'] : []
})
const canDistributeEditors = computed(() => platform.canDistributeEditors(props.resourceId, via.value))
const canDistribute = computed(() => props.via === 'admin-mcp' ? platform.canManageMcpServiceGrants(props.resourceId)
  : props.via === 'admin' ? platform.canDistributeResource(props.resourceId) : platform.canShareInPortal(props.resourceId))
const upgradeRequired = computed(() => props.via === 'admin' && platform.needsAuthorizationUpgrade(props.resourceId))
// 扩展工具跳转至所属扩展时，先只读展示名单，升级确认后才开放编辑。
const upgrade = computed(() => {
  if (!props.open || !props.allowUpgrade || !upgradeRequired.value || !canDistribute.value) return
  const bundle = platform.sourceBundleFor(props.resourceId)
  if (bundle) return { bundle, ...platform.bundleAuthorization(props.resourceId, bundle) }
})
const canManageSharing = computed(() => !upgradeRequired.value && canDistribute.value)
const canShareWithEveryone = computed(() => !!target.value
  && via.value === 'admin' && ['model', 'workbench', 'connector', 'extension'].includes(target.value.kind)
  && !(target.value.kind === 'connector' && target.value.ownerId))
const savedGrants = computed(() => platform.resourceAssignments(props.resourceId))
// 企业助理、技能的历史编辑授权也按成员处理。未选中的成员保留原权限。
const editorChange = computed(() => {
  if (via.value !== 'admin' || !canDistributeEditors.value || !(isSkill.value || target.value?.kind === 'assistant')) return
  return {
    expectedMemberIds: baseEditors.value,
    memberIds: baseEditors.value.filter(id => !edits.value.has(id)),
  }
})
const skillImpact = computed(() => isSkill.value && props.open && canManageSharing.value && dirty.value
  ? platform.skillGrantImpact(props.resourceId, draft.value, editorChange.value?.memberIds) : [])

const canSave = computed(() => canManageSharing.value && !readOnlyModel.value && dirty.value)
const allowRestore = computed(() => {
  const item = target.value
  if (item?.kind === 'connector') return item.item.type === 'MCP' && item.item.status === '正常' && !assignmentBlockers.value.length
  return item?.kind !== 'model'
})
const dismissedMembers = computed(() => {
  const item = target.value
  if (item?.kind === 'assistant') return platform.users.filter(user => item.item.dismissedMemberIds?.includes(user.id))
  if (item?.kind === 'skill') return platform.users.filter(user => user.removedSkillIds?.includes(item.item.id))
  if (item?.kind === 'knowledge') return platform.users.filter(user => user.removedKnowledgeIds?.includes(item.item.id))
  if (item?.kind === 'connector' && item.item.type === 'MCP') return platform.users.filter(user => user.removedMcpIds?.includes(item.item.id))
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

const directory = computed(() => grantDirectory(platform.organizationDepartments, platform.users, platform.organizationGroups))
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
  const editors = new Set(baseEditors.value)
  const item = target.value
  const editorSource = (item?.kind === 'assistant' || item?.kind === 'skill') && item.item.scope === 'organization'
    ? '历史授权' : '编辑职责'
  const defaultAccess = item?.kind !== 'tool' && item?.item.defaultAccess
  return directory.value.people.flatMap(person => {
    const { id } = person
    if (id === owner.value?.id) return []
    const grants = sources.value.get(id)
    const roles = platform.legacyCapabilityRoles(props.resourceId, id)
    const managedEditor = editors.has(id) && !!editorChange.value
    const retained = editors.has(id) && !managedEditor ? editorSource : roles.length ? '历史角色'
      : defaultAccess ? '默认开放' : ''
    if (!grants && !managedEditor && !retained && !dismissed.has(id)) return []
    const value: MemberValue = managedEditor ? { permission: isSkill.value ? 'copy' : 'use' }
      : grants ? memberValue(id, grants) : { permission: 'use' }
    const locked = (!grants && !managedEditor) || (value.permission === 'edit' && !canDistributeEditors.value)
    const modelRemoved = item?.kind === 'model' && person.user.removedModelIds?.includes(props.resourceId)
    return [{ ...person, value, retained, locked, dismissed: dismissed.has(id) || !!modelRemoved }]
  })
})
const workbenchGroupImpact = computed(() => {
  const current = target.value
  if (current?.kind !== 'workbench' || !dirty.value) return []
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
  const restored = target.value?.kind === 'skill' ? platform.restoreDismissedSkill(props.resourceId, memberId, via.value)
    : target.value?.kind === 'knowledge' ? platform.restoreDismissedKnowledgeLibrary(props.resourceId, memberId, via.value)
      : target.value?.kind === 'connector' ? platform.restoreDismissedMcp(props.resourceId, memberId, props.via)
        : platform.restoreDismissedAssistant(props.resourceId, memberId, via.value)
  if (restored) ElMessage.success('已恢复该成员的授权')
  else ElMessage.warning('该成员当前没有可恢复的授权，请重新分配')
}
watch(() => [props.open, props.resourceId, platform.currentUser.id], () => {
  if (!props.open) return
  edits.value.clear()
  revision.value = JSON.stringify(savedGrants.value)
  base.value = JSON.parse(revision.value)
  baseEditors.value = [...platform.resourceEditorIds(props.resourceId)]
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
        type: 'warning', confirmButtonType: 'danger', confirmButtonText: '确认撤回并保存', cancelButtonText: '继续编辑',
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
  const saved = platform.saveResourceAssignments(props.resourceId, grants, props.via, {
    expectedGrants: revision.value, editors: editorChange.value,
  })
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
    :allow-everyone="canShareWithEveryone"
    :read-only="readOnlyModel || !canManageSharing" :block-add="!!assignmentBlockers.length"
    :show-quota="showQuota" :allow-restore="allowRestore"
    :editor-keys="['detail', 'type', 'tab', 'authorization', 'memberResourceId']"
    @update:open="emit('update:open', $event)" @restore="restoreDismissed" @save="save">
    <template v-if="!upgrade" #readonly>
      <el-empty v-if="!canManageSharing" :description="upgradeRequired ? '请先升级授权版本，再管理授权范围' : '当前账号已无权管理此资源授权'" :image-size="66" />
      <div v-else class="grant-overview">
        <AdminResourceGrantSummary v-if="via === 'admin'" :resource-id="resourceId" />
        <p>{{ personalModel ? '个人接入模型仅接入人可用。' : '使用范围按接入的业务模块管理。' }}</p>
      </div>
    </template>
    <template #notes>
      <div v-if="upgrade && target" class="grant-upgrade">
        <span>当前授权版本为 v{{ upgrade.authorizedVersion }}。升级至 v{{ upgrade.bundle.version }} 后可修改授权名单。</span>
        <AdminCapabilityCardActions :id="resourceId" :name="target.item.name" :bundle="upgrade.bundle"
          :pending-member-ids="upgrade.pendingMemberIds" hide-source />
      </div>
      <p v-else-if="assignmentBlockers.length" class="grant-note warning">{{ assignmentBlockers.join('；') }} 已有授权仍可撤回。</p>
      <p v-if="extensionUsesDefaults && dirty" class="grant-note">保存后按当前授权开放，原有默认或临时开通规则结束。</p>
    </template>
    <template #details>
      <div v-if="workbenchGroupImpact.length || skillImpact.length" class="grant-details">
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
.grant-upgrade {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-bottom: 12px; padding: 10px 12px;
  border-radius: 8px; background: var(--surface-muted); font-size: 13px; line-height: 1.6;
}
.grant-upgrade > span { flex: 1 1 260px; }
.grant-upgrade :deep(.assistant-card-action) { flex: none; }
.grant-note { margin: 0 0 8px; font-size: 13px; color: var(--muted); }
.grant-note.warning { color: #976012; }
.grant-details { display: flex; flex-wrap: wrap; gap: 10px; flex: none; max-height: min(22dvh, 165px); overflow: auto; font-size: 12px; color: var(--muted); align-items: start; }
.grant-details details { flex: 1; }
.grant-details summary { line-height: 32px; cursor: pointer; }
.grant-details ul { list-style: none; line-height: 1.8; margin: 0 0 8px; padding: 0; }
</style>
