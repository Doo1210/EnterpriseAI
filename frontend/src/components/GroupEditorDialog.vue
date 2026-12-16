<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { ElMessage, ElSwitch } from 'element-plus'
import type { GroupDecision } from '@/groupGrants'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import GroupActionDialog from './GroupActionDialog.vue'
import GroupMemberPicker from './GroupMemberPicker.vue'

const props = defineProps<{ groupId: string }>()
const emit = defineEmits<{ close: [] }>()
const organization = useOrganizationAdminStore()
const group = computed(() => organization.userGroups.find(item => item.id === props.groupId))
const missing = computed(() => !!props.groupId && !group.value)
const initial = group.value && { ...group.value }
const original = new Set(initial?.memberIds)
const selected = ref(new Set(original))
const draft = reactive({
  name: initial?.name ?? '', description: initial?.description ?? '', enabled: initial?.enabled ?? true,
})
const duplicate = computed(() => organization.userGroups.some(item => item.id !== props.groupId
  && item.name.toLowerCase() === draft.name.trim().toLowerCase()))
const memberChanges = computed(() => [...original].filter(id => !selected.value.has(id)).length
  + [...selected.value].filter(id => !original.has(id)).length)
const unchanged = computed(() => initial && initial.name === draft.name.trim()
  && initial.description === draft.description.trim() && initial.enabled === draft.enabled && !memberChanges.value)
const canSave = computed(() => !missing.value && !!draft.name.trim() && !duplicate.value && !unchanged.value)
const confirming = ref(false)
const saved = ref(false)
const { confirmDiscard } = useUnsavedChanges(computed(() => !saved.value && memberChanges.value >= 2), ['detail'])

async function close() {
  // 编辑已有分组时，由详情路由的离开守卫确认。
  if (props.groupId || await confirmDiscard()) emit('close')
}

function save(decision?: GroupDecision) {
  confirming.value = false
  if (!canSave.value) return
  const current = group.value
  if (current && (current.name !== initial?.name || current.description !== initial.description
    || current.enabled !== initial.enabled || current.memberIds.length !== original.size
    || current.memberIds.some(id => !original.has(id)))) {
    return ElMessage.warning('分组已变更，请重新打开后核对')
  }
  if (current?.enabled && !draft.enabled && !decision) {
    confirming.value = true
    return
  }
  if (!organization.saveGroup({ ...draft, memberIds: [...selected.value] }, current?.id, decision)) {
    return ElMessage.warning('请核对分组名称、成员状态和操作权限')
  }
  saved.value = true
  ElMessage.success(current ? '分组已保存' : '分组已创建')
  emit('close')
}
</script>

<template>
  <el-dialog :model-value="true" :title="missing ? '用户分组不存在' : group ? '编辑分组' : '新建分组'"
    width="min(760px, calc(100vw - 24px))" class="organization-dialog group-editor-dialog"
    :before-close="close" align-center append-to-body :close-on-click-modal="false">
    <template v-if="!missing">
      <el-form id="group-editor-form" class="group-form" label-position="top" require-asterisk-position="right" @submit.prevent="save()">
        <el-form-item label="分组名称" required :error="duplicate ? '已有同名分组，请修改名称' : ''">
          <el-input v-model="draft.name" aria-label="分组名称" maxlength="60" placeholder="例如，设备检验员组" />
        </el-form-item>
        <el-form-item label="分组状态" class="group-status">
          <ElSwitch v-model="draft.enabled" aria-label="分组状态" />
          <el-tag :type="draft.enabled ? 'success' : 'info'" round :disable-transitions="true">{{ draft.enabled ? '已启用' : '已停用' }}</el-tag>
        </el-form-item>
        <el-form-item label="分组说明" class="group-description">
          <el-input v-model="draft.description" type="textarea" :rows="2" aria-label="分组说明" maxlength="240" placeholder="选填，描述分组用途" />
        </el-form-item>
      </el-form>
      <GroupMemberPicker v-model="selected" :original="original" />
    </template>
    <template #footer>
      <div class="organization-dialog-actions">
        <el-button @click="close">{{ missing ? '关闭' : '取消' }}</el-button>
        <el-button v-if="!missing" type="primary" native-type="submit" form="group-editor-form" :disabled="!canSave">保存分组</el-button>
      </div>
    </template>
  </el-dialog>
  <GroupActionDialog v-if="confirming && group" :group="group" action="disable" @close="confirming = false" @confirm="save">
    确认停用时将一并保存分组资料和成员名单。停用后，新增授权时不能再从本组选人。
  </GroupActionDialog>
</template>

<style scoped>
:global(.group-editor-dialog .el-input__wrapper.is-focus .el-input__inner:focus-visible) { outline: none; }
.group-form { display: grid; grid-template-columns: minmax(0, 1fr) 130px; gap: 14px 18px; margin-bottom: 16px; }
.group-form .el-form-item { margin: 0; min-width: 0; }
.group-form :deep(.el-form-item__label) { margin-bottom: 6px; color: var(--text); font-weight: 600; line-height: 20px; }
.group-form :deep(.el-form-item__error) { position: static; margin-top: 2px; }
.group-form .el-tag { margin-left: 8px; }
.group-status .el-tag--success { color: #22613c; background: #e9f7ee; border-color: #cbebd6; }
.group-status .el-tag--info { color: var(--muted); }
.group-description { grid-column: 1 / -1; }
@media (max-width: 480px) {
  .group-form { grid-template-columns: minmax(0, 1fr) 106px; gap: 10px; margin-bottom: 12px; }
}
</style>
