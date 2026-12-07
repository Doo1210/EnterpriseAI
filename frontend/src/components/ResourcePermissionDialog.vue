<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElInputNumber, ElMessage, ElSwitch, ElTabPane, ElTabs } from 'element-plus'
import { ChevronDown, ChevronRight } from 'lucide-vue-next'
import { isConversationModel } from '@/modelConfiguration'
import type { GrantSubject, ResourceGrant } from '@/resourceGovernance'
import { usePlatformStore } from '@/stores/platform'
import { useUnsavedChanges } from '@/useUnsavedChanges'

const props = defineProps<{ resourceId: string; open: boolean; via: 'portal' | 'admin' }>()
const emit = defineEmits<{ 'update:open': [value: boolean]; saved: [] }>()
const platform = usePlatformStore()
const tab = ref<'organization' | 'groups'>('organization')
const search = ref('')
const draft = ref<ResourceGrant[]>([])
const snapshot = ref('')
const revision = ref('')
const syncSkillIds = ref<string[]>([])
const acknowledgeUnavailable = ref(false)
const retainedOpen = ref(false)
const retainedSkills = ref<ReturnType<typeof platform.assistantSharePreview>['retainedSkills']>([])
const reviewSkillId = ref('')
const reviewOpen = ref(false)
const dirty = computed(() => props.open && JSON.stringify(draft.value) !== snapshot.value)
const { beforeClose, confirmDiscard } = useUnsavedChanges(dirty)
const collapsed = ref<string[]>([])
const target = computed(() => platform.sharingTarget(props.resourceId))
const isAssistant = computed(() => target.value?.kind === 'assistant')
const canShareWithEveryone = computed(() => !!target.value && !isAssistant.value)
const canAssignToSelf = computed(() => !!target.value && (props.via === 'admin' || !isAssistant.value))
const sharing = computed(() => isAssistant.value ? platform.assistantSharePreview(props.resourceId, draft.value, props.via) : undefined)
const lastChange = computed(() => platform.organizationChanges.find(item => item.targetId === props.resourceId && /权限|授权/.test(item.action)))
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
  syncSkillIds.value = []
  acknowledgeUnavailable.value = false
  tab.value = 'organization'
  search.value = ''
  collapsed.value = []
}, { immediate: true })
watch(() => sharing.value?.signature, () => { acknowledgeUnavailable.value = false })
watch(() => props.resourceId, () => { retainedOpen.value = false; reviewOpen.value = false })

function selected(subject: GrantSubject, id: string) {
  return draft.value.some(grant => grant.subject === subject && grant.id === id)
}

function select(subject: GrantSubject, id: string, checked: boolean) {
  if (checked && !selected(subject, id)) draft.value.push({ subject, id, permission: 'use' })
  if (!checked) draft.value = draft.value.filter(grant => grant.subject !== subject || grant.id !== id)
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
  const grants = draft.value.map(grant => ({ ...grant, quota: grant.quota ?? undefined, period: grant.quota ? grant.period ?? 'month' : undefined }))
  const result = sharing.value ? platform.saveAssistantSharing(props.resourceId, grants, props.via, {
    syncSkillIds: syncSkillIds.value, allowUnavailable: acknowledgeUnavailable.value,
    expectedGrants: revision.value, expectedPreview: sharing.value.signature,
  }) : undefined
  if (result ? !result.ok : !platform.saveResourceAssignments(props.resourceId, grants, props.via)) {
    ElMessage.error(target.value?.kind === 'connector' && target.value.item.status !== '正常'
      ? '通过连接测试后可以新增授权。' : result?.error ?? '请检查授权对象和 Token 限额后重试。')
    return
  }
  snapshot.value = JSON.stringify(draft.value)
  retainedSkills.value = result?.retainedSkills ?? []
  retainedOpen.value = retainedSkills.value.length > 0
  ElMessage.success('权限已保存并生效')
  emit('saved')
  emit('update:open', false)
}
</script>

<template>
  <el-dialog :model-value="open" :title="`分配权限 · ${target?.item.name ?? ''}`" width="min(640px, calc(100vw - 24px))"
    class="organization-dialog" align-center append-to-body destroy-on-close
    :before-close="beforeClose" :close-on-click-modal="false" @update:model-value="emit('update:open', $event)">
    <div class="resource-authorize">
      <p v-if="owner" class="muted">归属人 {{ owner.name }} · {{ owner.department }}</p>
      <p v-if="lastChange" class="resource-authorize-hint">最近修改：{{ lastChange.actor }} · {{ new Date(lastChange.at).toLocaleString() }}</p>
      <p v-if="target?.kind === 'skill'" class="resource-authorize-hint">使用权可绑定技能；复制权包含使用权，并允许创建独立副本。撤权不影响已生成的副本。</p>
      <p v-if="legacyRoles.length" class="resource-authorize-hint">保留历史角色授权：{{ legacyRoles.map(role => role.name).join('、') }}。需在后台调整对应来源；移除下方授权不会覆盖这些权限。</p>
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
      <h3>授权对象 {{ draft.length }} 项 <small class="muted">覆盖 {{ effectiveCount }} 位启用成员</small></h3>
      <ul v-if="draft.length" class="resource-authorize-grants">
        <li v-for="grant in draft" :key="grant.subject + grant.id">
          <div class="resource-authorize-subject">
            <strong>{{ isAssistant && grant.subject === 'everyone' ? '历史全员授权' : platform.resourceAssignmentSubject(grant).name }}</strong>
            <small class="muted">{{ platform.resourceAssignmentSubject(grant).detail }}</small>
            <small v-if="grant.sourceAssistantIds?.length" class="muted">共享助理同步 · 授权独立保留</small>
          </div>
          <el-select v-if="target?.kind === 'skill'" v-model="grant.permission" aria-label="技能权限" size="small" class="resource-authorize-level">
            <el-option label="使用权" value="use" /><el-option label="复制权" value="copy" />
          </el-select>
          <span v-else class="muted">使用权</span>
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
      <section v-if="sharing" class="assistant-sharing-preview" aria-label="共享依赖检查">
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
      <div class="resource-authorize-footer">
        <span class="muted">保存后立即生效</span>
        <div class="organization-dialog-actions">
          <el-button @click="cancel">取消</el-button>
          <el-button type="primary" :disabled="!!sharing && ((sharing.skillPlans.length > 0 && !syncAll) || (sharing.needsAcknowledgement && !acknowledgeUnavailable))" @click="save">保存权限</el-button>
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
