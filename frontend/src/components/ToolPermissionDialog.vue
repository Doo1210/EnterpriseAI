<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import type { GrantSubject, ResourceGrant } from '@/resourceGovernance'
import { usePlatformStore } from '@/stores/platform'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import AssetDialog from './AssetDialog.vue'
import AdminResourceGrantSummary from './AdminResourceGrantSummary.vue'

const props = defineProps<{ resourceId: string }>()
const open = defineModel<boolean>('open', { required: true })
const platform = usePlatformStore()
const tool = computed(() => platform.resources.find(item => item.id === props.resourceId && item.type === '工具'))
const draft = ref<ResourceGrant[]>([])
const baseline = ref<ResourceGrant[]>([])
const search = ref('')
const key = ({ subject, id }: ResourceGrant) => `${subject}:${id}`
const selected = computed(() => new Set(draft.value.map(key)))
const dirty = computed(() => open.value && (selected.value.size !== baseline.value.length || baseline.value.some(grant => !selected.value.has(key(grant)))))
const { beforeClose, confirmDiscard } = useUnsavedChanges(dirty)
const types: Record<GrantSubject, string> = { everyone: '已有授权', department: '部门', group: '用户分组', member: '个人' }
const options = computed(() => {
  const active: ResourceGrant[] = [
    ...platform.organizationDepartments.map(({ id }) => ({ id, subject: 'department', permission: 'use' }) as const),
    ...platform.organizationGroups.filter(item => item.enabled).map(({ id }) => ({ id, subject: 'group', permission: 'use' }) as const),
    ...platform.users.filter(item => item.status !== 'disabled').map(({ id }) => ({ id, subject: 'member', permission: 'use' }) as const),
  ]
  const merged = new Map([...baseline.value, ...active].map(grant => [key(grant), grant]))
  const term = search.value.trim().toLowerCase()
  return [...merged.values()].map(grant => ({ grant, ...platform.resourceAssignmentSubject(grant), type: types[grant.subject] }))
    .filter(option => `${option.name} ${option.type} ${option.detail}`.toLowerCase().includes(term))
})
const legacyRoleNames = computed(() => [...new Set(platform.users.flatMap(user =>
  platform.legacyCapabilityRoles(props.resourceId, user.id).map(role => role.name)))])

watch([open, () => props.resourceId], ([active]) => {
  if (!active) return
  baseline.value = platform.resourceAssignments(props.resourceId).map(grant => ({ ...grant }))
  draft.value = [...baseline.value]
  search.value = ''
}, { immediate: true })

function select(grant: ResourceGrant, checked: boolean) {
  if (checked && !selected.value.has(key(grant))) draft.value.push(grant)
  if (!checked) draft.value = draft.value.filter(item => key(item) !== key(grant))
}

async function cancel() {
  if (await confirmDiscard()) open.value = false
}

function save() {
  if (!tool.value || !platform.saveResourceAssignments(tool.value.id, draft.value, 'admin', { expectedGrants: JSON.stringify(baseline.value) })) {
    ElMessage.error('工具授权已更新或当前账号无权保存，请重新打开后检查。')
    return
  }
  open.value = false
  ElMessage.success('权限已保存并生效')
}
</script>

<template>
  <AssetDialog v-model="open" type="工具" title="分配权限" :context="tool?.name" :before-close="beforeClose" compact>
    <AdminResourceGrantSummary v-if="open && tool" :resource-id="resourceId" />
    <fieldset v-if="tool" class="tool-permission-options">
      <legend>授予工具使用权</legend>
      <el-input v-model="search" clearable aria-label="搜索授权对象" placeholder="搜索部门、用户分组或个人" />
      <div class="tool-permission-list">
        <label v-for="option in options" :key="key(option.grant)" class="tool-permission-row">
          <input type="checkbox" :checked="selected.has(key(option.grant))" @change="select(option.grant, ($event.target as HTMLInputElement).checked)" />
          <span>{{ option.name }}</span><small>{{ option.type }}</small>
        </label>
        <p v-if="!options.length" class="muted">暂无匹配的授权对象</p>
      </div>
    </fieldset>
    <p v-if="legacyRoleNames.length" class="muted tool-permission-note">历史角色授权仍由对应角色管理（{{ legacyRoleNames.join('、') }}）。</p>
    <template #footer>
      <el-button @click="cancel">取消</el-button>
      <el-button type="primary" :disabled="!tool || !dirty" @click="save">保存权限</el-button>
    </template>
  </AssetDialog>
</template>

<style scoped>
.tool-permission-options { display: grid; gap: 8px; min-width: 0; margin: 0; padding: 0; border: 0; }
.tool-permission-options legend { margin-bottom: 8px; padding: 0; font-weight: 650; }
.tool-permission-list { display: grid; gap: 5px; max-height: 248px; overflow: auto; padding: 1px; }
.tool-permission-row { display: flex; align-items: center; gap: 9px; min-height: 40px; padding: 6px 9px; border: 1px solid var(--line); border-radius: var(--radius-surface); cursor: pointer; }
.tool-permission-row input { flex: none; margin: 0; accent-color: var(--accent); }
.tool-permission-row span { min-width: 0; overflow-wrap: anywhere; }
.tool-permission-row small { flex: none; margin-inline-start: auto; color: var(--text-secondary); }
.tool-permission-note { margin: 0; font-size: 12px; }
@media (pointer: coarse) { .tool-permission-row { min-height: 44px; } }
</style>
