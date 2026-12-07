<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElInputNumber, ElMessage, ElSwitch, ElTabPane, ElTabs } from 'element-plus'
import { ChevronDown, ChevronRight } from 'lucide-vue-next'
import { isConversationModel, isPortalModel } from '@/modelConfiguration'
import type { GrantSubject, ResourceGrant } from '@/resourceGovernance'
import { usePlatformStore } from '@/stores/platform'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import AdminResourceGrantSummary from './AdminResourceGrantSummary.vue'
import FilterTabs from './FilterTabs.vue'

const props = defineProps<{ resourceId: string; open: boolean; via: 'portal' | 'admin' }>()
const emit = defineEmits<{ 'update:open': [value: boolean]; saved: [] }>()
const platform = usePlatformStore()
const tab = ref<'organization' | 'groups'>('organization')
const view = ref<'current' | 'history'>('current')
const authorizationViews = [{ value: 'current', label: '当前授权' }, { value: 'history', label: '授权记录' }] as const
const showPicker = ref(false)
const showEditorPicker = ref(false)
const replacement = ref<ResourceGrant>()
const selectedReplacement = ref<ResourceGrant>()
const skillSelection = ref<ResourceGrant[]>([])
const skillPermission = ref<ResourceGrant['permission']>('use')
const skillPermissions = [{ value: 'use', label: '仅使用' }, { value: 'copy', label: '使用并复制' }] as const
const search = ref('')
const draft = ref<ResourceGrant[]>([])
const snapshot = ref('')
const revision = ref('')
const editors = ref<string[]>([])
const editorRevision = ref<string[]>([])
const syncSkillIds = ref<string[]>([])
const acknowledgeUnavailable = ref(false)
const retainedOpen = ref(false)
const retainedSkills = ref<ReturnType<typeof platform.assistantSharePreview>['retainedSkills']>([])
const reviewSkillId = ref('')
const reviewOpen = ref(false)
const editorsChanged = computed(() => JSON.stringify(editors.value) !== JSON.stringify(editorRevision.value))
const dirty = computed(() => props.open && (JSON.stringify(draft.value) !== snapshot.value || editorsChanged.value))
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
const canDistributeEditors = computed(() => platform.canDistributeEditors(props.resourceId, props.via))
const canManageSharing = computed(() => props.via === 'admin' ? platform.canDistributeResource(props.resourceId) : canDistributeEditors.value)
const isOrganization = computed(() => (target.value?.kind === 'assistant' || target.value?.kind === 'skill')
  && target.value.item.scope === 'organization')
const canShareWithEveryone = computed(() => !!target.value && !managedSharing.value)
const canAssignToSelf = computed(() => !!target.value && (props.via === 'admin' || !managedSharing.value))
const sharing = computed(() => isAssistant.value && props.open && canManageSharing.value && JSON.stringify(draft.value) !== snapshot.value
  ? platform.assistantSharePreview(props.resourceId, draft.value, props.via) : undefined)
const skillImpact = computed(() => isSkill.value && props.open && view.value === 'current' && canManageSharing.value && dirty.value
  ? platform.skillGrantImpact(props.resourceId, draft.value) : [])
const history = computed(() => platform.organizationChanges.filter(item => item.targetId === props.resourceId && /权限|授权/.test(item.action)))
const lastChange = computed(() => history.value[0])
const syncAll = computed(() => !!sharing.value?.skillPlans.length && sharing.value.skillPlans.every(plan => syncSkillIds.value.includes(plan.id)))
const activeUsers = computed(() => platform.users.filter(user => user.status !== 'disabled'))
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
const useRows = computed(() => {
  if (!managedSharing.value) return []
  const saved = platform.resourceAssignments(props.resourceId)
  const key = (grant: ResourceGrant) => `${grant.subject}:${grant.id}`
  const original = new Map(saved.map(grant => [key(grant), grant]))
  const pending = new Set(draft.value.map(key))
  return [...new Map([...saved, ...draft.value].map(grant => [key(grant), grant])).values()].map(grant => ({
    ...grant, ...platform.resourceAssignmentSubject(grant),
    key: key(grant), removed: !pending.has(key(grant)), added: !original.has(key(grant)),
    changed: original.has(key(grant)) && original.get(key(grant))?.permission !== grant.permission,
  }))
})
const editorRows = computed(() => [...new Set([...editorRevision.value, ...editors.value])].map(id => ({
  id, ...platform.resourceAssignmentSubject({ subject: 'member', id, permission: 'use' }),
  removed: !editors.value.includes(id), added: !editorRevision.value.includes(id),
})))
const allOpen = computed(() => selected('everyone', '*'))
const legacyRoles = computed(() => [...new Map(activeUsers.value.flatMap(user => platform.legacyCapabilityRoles(props.resourceId, user.id)).map(role => [role.id, role])).values()])
const effectiveCount = computed(() => sharing.value?.members.length ?? activeUsers.value.filter(user => owner.value?.id === user.id || target.value?.item.defaultAccess
  || platform.legacyCapabilityRoles(props.resourceId, user.id).length || draft.value.some(grant => {
  if (grant.subject === 'everyone') return true
  if (grant.subject === 'department') return platform.departmentContains(grant.id, user.departmentId)
  if (grant.subject === 'member') return grant.id === user.id
  return platform.organizationGroups.some(group => group.id === grant.id && group.enabled && group.memberIds.includes(user.id))
})).length)

watch(() => [props.open, props.resourceId], () => {
  if (!props.open) return
  draft.value = platform.resourceAssignments(props.resourceId).map(grant => ({ ...grant }))
  snapshot.value = JSON.stringify(draft.value)
  revision.value = JSON.stringify(platform.resourceAssignments(props.resourceId))
  editorRevision.value = [...platform.resourceEditorIds(props.resourceId)]
  editors.value = [...editorRevision.value]
  syncSkillIds.value = []
  acknowledgeUnavailable.value = false
  view.value = 'current'
  closePicker()
  showEditorPicker.value = false
}, { immediate: true })
watch(() => sharing.value?.signature, () => { acknowledgeUnavailable.value = false })
watch(() => props.resourceId, () => { retainedOpen.value = false; reviewOpen.value = false })

function selected(subject: GrantSubject, id: string) {
  if (replacement.value) return selectedReplacement.value?.subject === subject && selectedReplacement.value.id === id
  return draft.value.some(grant => grant.subject === subject && grant.id === id)
    || skillSelection.value.some(grant => grant.subject === subject && grant.id === id)
}

function select(subject: GrantSubject, id: string, checked: boolean) {
  if (replacement.value) {
    if (checked && !unavailableTarget(subject, id)) selectedReplacement.value = { subject, id, permission: 'use' }
    else if (!checked && selected(subject, id)) selectedReplacement.value = undefined
    return
  }
  if (isSkill.value && showPicker.value) {
    if (checked && !selected(subject, id) && !unavailableTarget(subject, id)) skillSelection.value.push({ subject, id, permission: 'use' })
    if (!checked) skillSelection.value = skillSelection.value.filter(grant => grant.subject !== subject || grant.id !== id)
    return
  }
  if (checked && !selected(subject, id)) draft.value.push({ subject, id, permission: 'use' })
  if (!checked) draft.value = draft.value.filter(grant => grant.subject !== subject || grant.id !== id)
}

function closePicker() {
  showPicker.value = false
  replacement.value = undefined
  selectedReplacement.value = undefined
  skillSelection.value = []
  skillPermission.value = 'use'
  tab.value = 'organization'
  search.value = ''
  collapsed.value = []
}

function openPicker(grant?: ResourceGrant) {
  closePicker()
  replacement.value = grant
  if (isSkill.value && grant) {
    selectedReplacement.value = grant
    skillPermission.value = grant.permission
  }
  showPicker.value = true
  showEditorPicker.value = false
}

function confirmReplacement() {
  const previous = replacement.value
  const next = selectedReplacement.value
  if (!previous || !next) return
  const sameSubject = previous.subject === next.subject && previous.id === next.id
  const updated = { ...(sameSubject ? previous : next), permission: isSkill.value ? skillPermission.value : next.permission }
  draft.value = draft.value.map(grant => grant.subject === previous.subject && grant.id === previous.id ? updated : grant)
  closePicker()
}

function finishSelection() {
  if (isSkill.value) draft.value.push(...skillSelection.value.map(grant => ({ ...grant, permission: skillPermission.value })))
  closePicker()
}

function restoreUseGrant(subject: GrantSubject, id: string) {
  const saved = platform.resourceAssignments(props.resourceId)
  const original = saved.find(grant => grant.subject === subject && grant.id === id)
  if (original && !draft.value.some(grant => grant.subject === subject && grant.id === id)) {
    const key = (grant: ResourceGrant) => `${grant.subject}:${grant.id}`
    const grants = new Map([...draft.value, { ...original }].map(grant => [key(grant), grant]))
    const order = new Set([...saved.map(key), ...grants.keys()])
    draft.value = [...order].flatMap(item => grants.get(item) ?? [])
  }
  closePicker()
}

function unavailableTarget(subject: GrantSubject, id: string) {
  if (!managedSharing.value) return false
  if (isSkill.value && replacement.value?.subject === subject && replacement.value.id === id) return false
  const grants = replacement.value || isSkill.value ? draft.value : platform.resourceAssignments(props.resourceId)
  return grants.some(grant => grant.subject === subject && grant.id === id)
    || (props.via === 'portal' && subject === 'member' && id === platform.currentUser.id)
}

function toggleDepartment(id: string) {
  collapsed.value = collapsed.value.includes(id) ? collapsed.value.filter(value => value !== id) : [...collapsed.value, id]
}

async function cancel() {
  if (await confirmDiscard()) emit('update:open', false)
}

function refreshRetainedSkills() {
  retainedSkills.value = retainedSkills.value.flatMap(skill => {
    const grants = platform.resourceAssignments(skill.id).filter(grant => skill.grants.some(previous => previous.subject === grant.subject && previous.id === grant.id))
    return grants.length ? [{ ...skill, grants }] : []
  })
}

function save() {
  if (isExtension.value && !canManageSharing.value) return
  if (managedSharing.value && (!canManageSharing.value || !dirty.value || showPicker.value || showEditorPicker.value)) return
  const grants = draft.value.map(grant => ({ ...grant, quota: grant.quota ?? undefined, period: grant.quota ? grant.period ?? 'month' : undefined }))
  const options = {
    syncSkillIds: syncSkillIds.value, allowUnavailable: acknowledgeUnavailable.value,
    expectedGrants: revision.value, expectedPreview: sharing.value?.signature,
    editors: editorsChanged.value ? { memberIds: editors.value, expectedMemberIds: editorRevision.value } : undefined,
  }
  const result = isAssistant.value ? platform.saveAssistantSharing(props.resourceId, grants, props.via, options) : undefined
  if (result ? !result.ok : !platform.saveResourceAssignments(props.resourceId, grants, props.via, options)) {
    ElMessage.error(target.value?.kind === 'connector' && target.value.item.status !== '正常'
      ? '通过连接测试后可以新增授权。' : result?.error ?? (revision.value !== JSON.stringify(platform.resourceAssignments(props.resourceId))
        ? '授权已更新，请重新打开后检查。' : '请检查授权对象和 Token 限额后重试。'))
    return
  }
  snapshot.value = JSON.stringify(draft.value)
  editorRevision.value = [...editors.value]
  retainedSkills.value = result?.retainedSkills ?? []
  retainedOpen.value = retainedSkills.value.length > 0
  ElMessage.success('权限已保存并生效')
  emit('saved')
  emit('update:open', false)
}
</script>

<template>
  <el-dialog :model-value="open" :title="`${readOnlyModel ? '查看权限' : managedSharing ? '权限分配' : '分配权限'} · ${target?.item.name ?? ''}`"
    :width="managedSharing ? 'min(720px, calc(100vw - 24px))' : 'min(640px, calc(100vw - 24px))'"
    class="organization-dialog" :class="{ 'managed-authorization-dialog': managedSharing }" align-center append-to-body destroy-on-close
    :before-close="beforeClose" :close-on-click-modal="false" @update:model-value="emit('update:open', $event)">
    <el-empty v-if="(managedSharing || isExtension) && !canManageSharing" description="当前账号已无权管理此资源授权" :image-size="66" />
    <FilterTabs v-else-if="managedSharing" v-model="view" :label="isSkill ? '技能授权视图' : '助理授权视图'" :options="authorizationViews" />
    <template v-if="readOnlyModel">
      <AdminResourceGrantSummary v-if="showGrantSummary" :resource-id="resourceId" />
      <p class="resource-authorize-hint">{{ personalModel ? '个人接入模型仅接入人可用。' : '使用范围按接入的业务模块管理。' }}</p>
    </template>
    <div v-else-if="managedSharing && canManageSharing && view === 'history'" class="resource-permission-history" aria-label="授权记录">
      <ul v-if="history.length" class="sharing-dependency-list">
        <li v-for="item in history" :key="item.id">
          <strong>{{ item.action }}</strong>
          <span>{{ item.actor }} · <time :datetime="item.at">{{ new Date(item.at).toLocaleString() }}</time></span>
          <span>变更前：{{ item.before || '无' }}</span>
          <span>变更后：{{ item.after || '无' }}</span>
        </li>
      </ul>
      <el-empty v-else description="暂无授权变更记录" :image-size="64" />
    </div>
    <div v-else-if="!managedSharing || canManageSharing" class="resource-authorize" :class="{ 'resource-permission-current': managedSharing }">
      <template v-if="managedSharing">
        <div class="resource-permission-toolbar">
          <span class="muted">{{ draft.length }} 项{{ isSkill ? '使用或复制授权' : '使用授权' }} · 覆盖 {{ effectiveCount }} 位启用成员</span>
          <div class="organization-dialog-actions">
            <el-button v-if="canDistributeEditors" @click="closePicker(); showEditorPicker = !showEditorPicker">调整编辑成员</el-button>
            <el-button type="primary" @click="openPicker()">新增授权</el-button>
          </div>
        </div>
        <div v-if="!showPicker && !showEditorPicker" class="resource-permission-table" tabindex="0" aria-label="当前授权列表">
          <table>
            <thead><tr><th scope="col">授权对象</th><th scope="col">权限</th><th scope="col">操作</th></tr></thead>
            <tbody>
              <tr v-for="row in useRows" :key="row.key" :class="{ withdrawn: row.removed }">
                <td>
                  <strong>{{ row.subject === 'everyone' ? '历史全员授权' : row.name }}</strong><small>{{ row.detail }}</small>
                  <small v-if="row.sourceAssistantIds?.length">共享助理同步 · 授权独立保留</small>
                </td>
                <td>
                  {{ isSkill ? row.permission === 'copy' ? '使用并复制' : '仅使用' : '使用权' }}
                  <small v-if="row.removed || row.added || row.changed">{{ row.removed ? '待撤回' : row.added ? '待新增' : '待调整' }}</small>
                </td>
                <td>
                  <el-button v-if="row.removed" link type="primary" @click="restoreUseGrant(row.subject, row.id)">恢复</el-button>
                  <template v-else>
                    <el-button v-if="row.subject !== 'everyone'" link type="primary" :aria-label="`调整 ${row.name}的${isSkill ? '技能授权' : '使用权'}`" @click="openPicker(row)">调整</el-button>
                    <el-button link type="danger" :aria-label="`撤回 ${row.name}的${isSkill ? '技能授权' : '使用权'}`" @click="closePicker(); select(row.subject, row.id, false)">{{ row.added ? '移除' : '撤回' }}</el-button>
                  </template>
                </td>
              </tr>
              <tr v-for="row in editorRows" :key="`editor:${row.id}`" :class="{ withdrawn: row.removed }">
                <td><strong>{{ row.name }}</strong><small>{{ row.detail }}</small></td>
                <td>编辑权<small v-if="row.removed || row.added">{{ row.removed ? '待撤回' : '待新增' }}</small></td>
                <td v-if="canDistributeEditors">
                  <el-button v-if="row.removed" link type="primary" @click="editors.push(row.id)">恢复</el-button>
                  <template v-else>
                    <el-button link type="primary" @click="closePicker(); showEditorPicker = true">调整</el-button>
                    <el-button link type="danger" :aria-label="`撤回 ${row.name}的编辑权`" @click="editors = editors.filter(id => id !== row.id)">{{ row.added ? '移除' : '撤回' }}</el-button>
                  </template>
                </td>
                <td v-else><small>由归属人办理</small></td>
              </tr>
              <tr v-if="!useRows.length && !editorRows.length"><td colspan="3">暂无授权记录</td></tr>
            </tbody>
          </table>
        </div>
      </template>
      <AdminResourceGrantSummary v-if="showGrantSummary && (!managedSharing || (!showPicker && !showEditorPicker))" :resource-id="resourceId" />
      <p v-if="isOrganization && !showGrantSummary" class="muted">资源归属：企业组织</p>
      <p v-else-if="!showGrantSummary && owner" class="muted">归属人 {{ owner.name }} · {{ owner.department }}</p>
      <section v-if="managedSharing ? canDistributeEditors && showEditorPicker : canDistributeEditors || editors.length" class="resource-editor-members">
        <h3>编辑权</h3>
        <el-select v-if="canDistributeEditors" v-model="editors" multiple filterable aria-label="编辑成员" placeholder="选择编辑成员">
          <el-option v-for="user in platform.users.filter(user => user.status !== 'disabled' || editors.includes(user.id))"
            :key="user.id" :value="user.id" :label="user.name + ' · ' + user.department" />
        </el-select>
        <p v-else class="muted">{{ editors.map(id => platform.users.find(user => user.id === id)?.name ?? id).join('、') }}</p>
        <p v-if="canDistributeEditors" class="resource-authorize-hint">{{ isAssistant ? '编辑权允许维护助理原件。发起对话按使用权校验。' : '编辑权允许维护技能原件。使用和复制分别按对应权限校验。' }}</p>
        <el-button v-if="managedSharing" @click="showEditorPicker = false">完成选择</el-button>
      </section>
      <p v-if="lastChange && !managedSharing" class="resource-authorize-hint">最近修改：{{ lastChange.actor }} · {{ new Date(lastChange.at).toLocaleString() }}</p>
      <p v-if="extensionUsesDefaults" class="resource-authorize-hint">保存后按下方授权对象开放，原有默认或临时开通规则结束。</p>
      <p v-if="isSkill && !showPicker && !showEditorPicker" class="resource-authorize-hint">使用权可绑定技能。复制权允许创建独立副本，撤回授权后已有副本继续保留。</p>
      <p v-if="legacyRoles.length" class="resource-authorize-hint">保留历史角色授权：{{ legacyRoles.map(role => role.name).join('、') }}。需在后台调整对应来源；移除下方授权不会覆盖这些权限。</p>
      <div v-if="!managedSharing || showPicker" class="resource-permission-picker">
        <h3 v-if="managedSharing">{{ replacement ? `调整 ${platform.resourceAssignmentSubject(replacement).name} 的授权` : '选择授权对象' }}</h3>
        <FilterTabs v-if="isSkill" v-model="skillPermission" label="技能权限" :options="skillPermissions" />
        <p v-if="isSkill" class="resource-authorize-hint">复制权包含使用权，可在工作门户创建独立技能副本。</p>
        <div v-if="canShareWithEveryone || (canAssignToSelf && !replacement)" class="resource-authorize-shortcuts">
          <el-switch v-if="canShareWithEveryone" :model-value="allOpen" aria-label="向全员开放" active-text="向全员开放"
            @change="select('everyone', '*', Boolean($event))" />
          <el-button v-if="canAssignToSelf" :disabled="selected('member', platform.currentUser.id)"
            @click="select('member', platform.currentUser.id, true)">分配给我自己</el-button>
        </div>
        <el-tabs v-model="tab" @tab-change="search = ''">
          <el-tab-pane :label="managedSharing ? '组织树' : '按组织架构'" name="organization" />
          <el-tab-pane :label="managedSharing ? '用户分组' : '按用户分组'" name="groups" />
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
              <el-checkbox :disabled="unavailableTarget('department', department.id)" :model-value="selected('department', department.id)" @change="select('department', department.id, Boolean($event))">
                <strong>{{ department.name }}</strong> <span class="muted">整个部门</span>
              </el-checkbox>
              <div v-if="normalized || !collapsed.includes(department.id)" class="resource-authorize-users">
                <el-checkbox v-for="user in activeUsers.filter(user => user.departmentId === department.id && (match(department.name) || match(user.name + ' ' + user.loginName)))"
                  :key="user.id" :disabled="unavailableTarget('member', user.id)" :model-value="selected('member', user.id)" @change="select('member', user.id, Boolean($event))">{{ user.name }}</el-checkbox>
              </div>
            </div>
            <el-checkbox v-for="user in activeUsers.filter(user => !user.departmentId && match(user.name))" :key="user.id" :disabled="unavailableTarget('member', user.id)"
              :model-value="selected('member', user.id)" @change="select('member', user.id, Boolean($event))">{{ user.name }}</el-checkbox>
            <p v-if="!departments.length && normalized" class="muted">没有匹配的部门或成员</p>
          </template>
          <template v-else>
            <div v-for="group in groups" :key="group.id" class="resource-authorize-group">
              <el-checkbox :disabled="unavailableTarget('group', group.id) || (managedSharing && !group.enabled && !selected('group', group.id))" :model-value="selected('group', group.id)" @change="select('group', group.id, Boolean($event))">{{ group.name }}</el-checkbox>
              <span class="muted">{{ group.memberIds.length }} 人 · {{ group.enabled ? '已启用' : '已停用' }}</span>
            </div>
            <p v-if="!groups.length" class="muted">暂无匹配的用户分组</p>
          </template>
        </div>
        <div v-if="managedSharing" class="organization-dialog-actions permission-picker-actions">
          <template v-if="replacement">
            <el-button @click="closePicker">取消调整</el-button>
            <el-button type="primary" :disabled="!selectedReplacement" @click="confirmReplacement">确认调整</el-button>
          </template>
          <template v-else>
            <span v-if="isSkill && skillSelection.length" class="muted">已选 {{ skillSelection.length }} 个对象</span>
            <el-button v-if="isSkill" @click="closePicker">取消选择</el-button>
            <el-button :disabled="isSkill && !skillSelection.length" @click="finishSelection">完成选择</el-button>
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
              <small v-if="grant.sourceAssistantIds?.length" class="muted">共享助理同步 · 授权独立保留</small>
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
      <section v-if="skillImpact.length && !showPicker && !showEditorPicker" class="assistant-sharing-preview" aria-label="技能权限变更影响">
        <h3>保存后成员权限变化</h3>
        <ul class="sharing-dependency-list skill-impact-list">
          <li v-for="member in skillImpact" :key="member.id">
            <strong>{{ member.name }}</strong><span>{{ member.before }} → {{ member.after }}</span>
          </li>
        </ul>
      </section>
      <section v-if="sharing && !showPicker && !showEditorPicker" class="assistant-sharing-preview" aria-label="共享依赖检查">
        <h3>共享依赖检查 <small class="muted">按已保存的助理配置检查</small></h3>
        <template v-if="sharing.skillPlans.length">
          <el-checkbox :model-value="syncAll" @change="syncSkillIds = $event ? sharing.skillPlans.map(plan => plan.id) : []">同步授予以下技能的独立使用权</el-checkbox>
          <ul class="sharing-dependency-list"><li v-for="plan in sharing.skillPlans" :key="plan.id">
            <strong>{{ plan.name }}</strong><span>{{ plan.additions.map(platform.resourceAssignmentSubject).map(subject => subject.name).join('、') }}</span>
          </li></ul>
          <p class="resource-authorize-hint">只同步使用权，保留已有复制权和其他授权。技能独立进入接收者的资源库；撤回助理时不会自动撤回技能。</p>
        </template>
        <ul v-if="sharing.members.length" class="sharing-dependency-list"><li v-for="member in sharing.members" :key="member.id">
          <strong>{{ member.name }}</strong><span :class="{ 'sharing-warning': member.modelUnavailable }">{{ member.model }}</span>
          <span v-for="binding in member.missing" :key="binding.id" class="sharing-warning">{{ binding.name ?? binding.type ?? '资源' }}：{{ binding.reason }}{{ binding.type === '技能' ? ' 请由技能归属人或管理员补权。' : '' }}</span>
        </li></ul>
        <p v-else class="resource-authorize-hint">当前范围没有启用成员。部门和分组授权会随成员关系生效。</p>
        <el-checkbox v-if="sharing.needsAcknowledgement" v-model="acknowledgeUnavailable" class="sharing-acknowledgement">已了解缺失条件；模型需补齐或改选，可选能力本轮跳过</el-checkbox>
        <p v-if="sharing.removedMembers.length" class="resource-authorize-hint">将失去助理使用权：{{ sharing.removedMembers.join('、') }}。历史会话保留只读；其他有效来源继续生效。</p>
        <p v-if="sharing.retainedSkills.length" class="resource-authorize-hint sharing-warning">收回助理后，{{ sharing.retainedSkills.map(item => item.name).join('、') }} 的独立授权仍保留，保存后可继续检查。</p>
      </section>
    </div>
    <template #footer>
      <el-button v-if="readOnlyModel || ((managedSharing || isExtension) && !canManageSharing) || (managedSharing && view === 'history')" @click="cancel">关闭</el-button>
      <div v-else class="resource-authorize-footer">
        <span class="muted">保存后立即生效</span>
        <div class="organization-dialog-actions">
          <el-button @click="cancel">取消</el-button>
          <el-button type="primary" :disabled="(managedSharing && (!dirty || showPicker || showEditorPicker)) || (!!sharing && ((sharing.skillPlans.length > 0 && !syncAll) || (sharing.needsAcknowledgement && !acknowledgeUnavailable)))" @click="save">保存权限</el-button>
        </div>
      </div>
    </template>
  </el-dialog>
  <el-dialog v-model="retainedOpen" :title="retainedSkills.length ? '助理权限已保存 · 技能授权仍保留' : '授权检查完成'" width="min(560px, calc(100vw - 24px))" append-to-body align-center>
    <p v-if="retainedSkills.length">同步产生的技能使用权独立保存。需要一并收回时，请检查对应技能的授权来源。</p>
    <p v-else>所列技能授权已处理；成员是否仍可使用，以其他有效授权来源为准。</p>
    <ul class="sharing-dependency-list"><li v-for="skill in retainedSkills" :key="skill.id"><strong>{{ skill.name }}</strong>
      <span>{{ skill.grants.map(platform.resourceAssignmentSubject).map(subject => subject.name).join('、') }}</span>
      <el-button v-if="skill.canManage" size="small" @click="reviewSkillId = skill.id; reviewOpen = true">检查技能权限</el-button>
      <span v-else class="muted">请联系技能归属人或管理员检查</span>
    </li></ul>
    <template #footer><el-button type="primary" @click="retainedOpen = false">知道了</el-button></template>
  </el-dialog>
  <ResourcePermissionDialog v-if="reviewSkillId" v-model:open="reviewOpen" :resource-id="reviewSkillId" :via="via" @saved="refreshRetainedSkills" />
</template>

<style scoped>
:global(.managed-authorization-dialog .el-dialog__body) { display: flex; flex-direction: column; gap: 10px; overflow: hidden; }
.resource-permission-current, .resource-permission-history { min-height: 0; overflow: auto; overscroll-behavior: contain; padding-inline: 2px; }
.resource-permission-toolbar {
  position: sticky; top: 0; z-index: 2; display: flex; flex-wrap: wrap; align-items: center;
  justify-content: space-between; gap: 8px; padding-block: 4px 10px; background: var(--surface);
}
.resource-permission-table { max-height: min(270px, 38dvh); overflow: auto; overscroll-behavior: contain; border: 1px solid var(--line); border-radius: 8px; margin-bottom: 10px; }
.resource-permission-table table { width: 100%; border-spacing: 0; font-size: 13px; }
.resource-permission-table th { position: sticky; top: 0; background: var(--surface-muted); color: var(--muted); font-size: 12px; }
.resource-permission-table :is(th, td) { padding: 8px; text-align: start; }
.resource-permission-table td { border-top: 1px solid var(--line); }
.resource-permission-table :is(th, td):last-child { text-align: end; }
.resource-permission-table td .el-button + .el-button { margin-left: 8px; }
.resource-permission-table td small { display: block; color: var(--muted); }
.resource-permission-table tr.withdrawn { background: var(--el-color-warning-light-9); }
.permission-picker-actions { align-items: center; margin-top: 8px; }
.skill-impact-list { max-height: 176px; overflow: auto; }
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
.resource-authorize-level { width: 92px; }
.assistant-sharing-preview { margin-top: 18px; padding-top: 4px; border-top: 1px solid var(--line); }
.sharing-dependency-list { display: grid; gap: 8px; list-style: none; margin: 12px 0; padding: 0; }
.sharing-dependency-list li { display: grid; justify-items: start; gap: 4px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 8px; font-size: 13px; line-height: 1.6; overflow-wrap: anywhere; }
.sharing-dependency-list span { color: var(--text-secondary); }
.sharing-warning, .sharing-dependency-list .sharing-warning { color: var(--el-color-warning-dark-2); }
.sharing-acknowledgement, .assistant-sharing-preview :deep(.el-checkbox) { height: auto; min-height: 32px; white-space: normal; }
.assistant-sharing-preview :deep(.el-checkbox__label) { white-space: normal; line-height: 1.5; }
</style>
